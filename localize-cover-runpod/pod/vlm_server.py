#!/usr/bin/env python3
"""Pod-side analyzer for the cover localizer (local models only).

  POST /analyze  {image, lang, extra}  -> {items:[...]}   multi-pass with Qwen3-VL:
        1) read:      every text block, tight box, exact original text, role, lettering style
        2) re-read:   each block cropped + upscaled, read again (fixes look-alike kana) and rotation re-measured
        3) translate: word-by-word gloss first, then 3 candidates (literal / natural / marketing) with the
                      whole cover as context
        4) review:    a reviewer pass checks meaning errors and target-language connotation, fixes candidates
  POST /inpaint  {image, mask}         -> {image}           LaMa fill of masked pixels
  POST /detect   {image}               -> {items:[...]}   text regions only (box, text, direction); used to cut
                                                          a cover into text-only strips

Binds 127.0.0.1 only (use the SSH tunnel). No request logs, no files: images live only for the request.
"""
import base64, io, json, os, re, sys, threading, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def _hide_torchaudio():
    # the image's system torchaudio is ABI-incompatible with the venv torch, and nothing here needs audio
    import transformers.utils.import_utils as iu
    orig = iu._is_package_available

    def patched(name, *a, **k):
        if name == "torchaudio":
            return (False, "N/A")
        return orig(name, *a, **k)
    iu._is_package_available = patched
    if hasattr(iu.is_torchaudio_available, "cache_clear"):
        iu.is_torchaudio_available.cache_clear()


_hide_torchaudio()

import numpy as np
import torch
from PIL import Image, ImageOps

MODELS = {  # one resident at a time (VRAM); reloads come from the page cache
    "instruct": os.environ.get("VLM_DIR", "/root/models/Qwen3-VL-32B-Instruct"),
    "thinking": os.environ.get("VLM_THINK_DIR", "/root/models/Qwen3-VL-32B-Thinking"),
}
COMFY = "http://127.0.0.1:8188"
READ_LONG_SIDE = 2048  # small covers are upscaled so tiny captions are legible to the model
_lock = threading.Lock()
_model = _proc = _lama = None
_loaded = None

READ_PROMPT = """You are an expert at reading Japanese product packaging.
List EVERY piece of visible text on this cover: titles, logos, taglines, labels, small captions, text on
stickers, leaves, badges, ribbons and seals. Lines that form one visual block (same lettering style, stacked
together) are ONE item. Read every character exactly; look-alike kana (いき/とき, シ/ツ, ソ/ン) must be correct.

For each item return:
- "bbox_2d": [x1, y1, x2, y2] tight box around ALL glyphs of the block, normalized 0-1000
- "text": the exact original text (use \\n between lines)
- "lines": number of lines
- "rotation": baseline rotation in degrees, counter-clockwise positive (0 if horizontal)
- "role": one of "logo", "title", "subtitle", "tagline", "label", "badge", "body"
- "style": lettering style, one of "heavy_gothic", "gothic", "rounded", "handwritten", "brush", "serif", "decorative"
- "is_logo": true only for a brand wordmark that must not be translated (e.g. a romanized company logo)
Return ONLY a JSON array."""

DETECT_PROMPT = """You are locating printed text on the front of a Japanese video package.
Find EVERY text region: the main title (often large, vertical, decorative), catch copy, performer names, small
captions, badges, labels, logos, product codes, and text printed over the photo. Do not skip small or faint text.
One item = one line or one tightly stacked block with the same lettering. Never merge text that is far apart.

For each item return:
- "bbox_2d": [x1, y1, x2, y2] tight box around ALL glyphs of the item (include outlines/shadows), normalized 0-1000
- "text": the exact text (use \\n between lines / columns)
- "direction": "vertical" if the characters are stacked top-to-bottom, else "horizontal"
- "role": one of "logo", "title", "subtitle", "tagline", "label", "badge", "name", "body"
Return ONLY a JSON array."""

REREAD_PROMPT = """This is a zoomed crop of one text block from a Japanese package. The first reading was:
{first}
Read ONLY the main text block in the middle of the crop (ignore partially visible text at the edges)
again, character by character, very carefully (distinguish look-alikes such as
ら/ろ, こ/ご, い/り, と/ど, シ/ツ, ソ/ン, ー/一). Also measure the baseline rotation of the lettering in degrees
(counter-clockwise positive, 0 if horizontal).
Return ONLY JSON: {{"text": "<exact text, \\n between lines>", "rotation": <number>}}"""

TRANSLATE_PROMPT = """You are a senior Japanese-to-{lang} packaging localizer and copywriter preparing the {lang}
edition of this cover. Here are the text blocks found on it (id, role, original):
{blocks}

For every id first write "gloss": a word-by-word breakdown of the original with the precise meaning of each
word in {lang} (e.g. compound nouns, idioms, product-name components). Then write three {lang} candidates:
- "literal": faithful translation of the meaning
- "natural": what a native {lang} speaker would naturally say
- "marketing": the copy you would actually print on a {lang} package (concise, appealing, fits the space,
   similar length and line count to the original)
Rules: translate meaning, never transliterate, except proper nouns or brand names without a natural equivalent.
Japanese proper nouns and brand names written in kanji are rendered by their JAPANESE pronunciation in the
established {lang} spelling (e.g. 東京 -> 도쿄, 豊田 -> 도요타), never by the Korean hanja reading. Use only {lang} script plus symbols/digits. Keep brackets/symbols
such as ＜ ＞ 「 」 ! and the original line structure (\\n). Product names should sound like a real product.
{extra}
Return ONLY a JSON array of objects: {{"id": <id>, "gloss": "...", "literal": "...", "natural": "...", "marketing": "...",
"recommended": "literal"|"natural"|"marketing", "note": "<one short sentence in {lang} about nuance or alternatives>"}}"""


REVIEW_PROMPT = """You are the native {lang} reviewer signing off the {lang} edition of this package.
Draft localization (JSON):
{draft}

Check every candidate against the original and the image:
1. Meaning errors (wrong word sense, e.g. a part of a compound mistranslated, a mis-read character).
2. Unnatural or wrong connotation in {lang} (e.g. a word that sounds negative, old-fashioned or awkward on a
   snack package), wrong particles, spacing, or spelling.
3. Does the marketing candidate read like real copy on a {lang} product and fit the original's length?
Fix any problem directly in the candidates and pick the best one as "recommended".
{extra}
Return ONLY the corrected JSON array with the same fields (id, gloss, literal, natural, marketing, recommended,
note). "note" = one short {lang} sentence explaining the final choice or what you fixed."""


def load(kind: str = "instruct"):
    global _model, _proc, _loaded
    if _loaded != kind:
        import gc
        from transformers import AutoProcessor, Qwen3VLForConditionalGeneration
        _model = _proc = _loaded = None  # stays None if the load below fails
        gc.collect()
        torch.cuda.empty_cache()
        _proc = AutoProcessor.from_pretrained(MODELS[kind])
        _model = Qwen3VLForConditionalGeneration.from_pretrained(
            MODELS[kind], dtype=torch.bfloat16, device_map="cuda").eval()
        _loaded = kind
    return _model, _proc


def free_comfy_vram():
    try:
        req = urllib.request.Request(COMFY + "/free", data=json.dumps(
            {"unload_models": True, "free_memory": True}).encode(), headers={"Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=30).read()
    except Exception:
        pass


def ask(img: Image.Image, prompt: str, max_new_tokens: int = 4096, kind: str = "instruct") -> str:
    model, proc = load(kind)
    msgs = [{"role": "user", "content": [{"type": "image", "image": img}, {"type": "text", "text": prompt}]}]
    inputs = proc.apply_chat_template(msgs, tokenize=True, add_generation_prompt=True,
                                      return_dict=True, return_tensors="pt").to(model.device)
    with torch.inference_mode():
        if kind == "thinking":  # model card sampling settings for the thinking variant
            out = model.generate(**inputs, max_new_tokens=max_new_tokens, do_sample=True,
                                 temperature=0.6, top_p=0.95, top_k=20)
        else:
            out = model.generate(**inputs, max_new_tokens=max_new_tokens, do_sample=False, repetition_penalty=1.05)
    text = proc.batch_decode(out[:, inputs["input_ids"].shape[1]:], skip_special_tokens=True)[0]
    if "</think>" in text:  # keep only the answer after the reasoning
        text = text.split("</think>")[-1]
    elif kind == "thinking":
        raise ValueError("thinking budget exhausted before an answer (raise max_new_tokens)")
    del inputs, out
    torch.cuda.empty_cache()
    return text


def parse_json_array(text: str) -> list:
    """Last valid top-level JSON array in the text (reasoning text may contain stray brackets)."""
    text = re.sub(r"```(?:json)?", "", text)
    end = text.rfind("]")
    while end != -1:
        start = text.rfind("[", 0, end)
        while start != -1:
            try:
                val = json.loads(text[start:end + 1])
                if isinstance(val, list) and (not val or isinstance(val[0], dict)):
                    return val
            except ValueError:
                pass
            start = text.rfind("[", 0, start)
        end = text.rfind("]", 0, end)
    raise ValueError(f"no JSON array in model output ({len(text)} chars); tail: " + text[-400:])


def crop_block(img: Image.Image, box: list, target: int = 896) -> Image.Image:
    W, H = img.size
    x1, y1, x2, y2 = [float(v) / 1000 for v in box]
    mx, my = (x2 - x1) * 0.05 + 0.004, (y2 - y1) * 0.10 + 0.004
    c = img.crop((int(max(0, x1 - mx) * W), int(max(0, y1 - my) * H),
                  int(min(1, x2 + mx) * W), int(min(1, y2 + my) * H)))
    s = target / max(c.size)
    return c.resize((max(1, round(c.width * s)), max(1, round(c.height * s))), Image.LANCZOS) if s > 1 else c


def parse_json_obj(text: str) -> dict:
    m = re.search(r"\{.*\}", text, re.S)
    return json.loads(m.group(0)) if m else {}


def analyze(img: Image.Image, lang: str, extra: str, think: bool = False) -> list:
    long_side = max(img.size)
    if long_side < READ_LONG_SIDE:
        s = READ_LONG_SIDE / long_side
        img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    ex = ("Glossary / instructions from the user (must follow): " + extra) if extra else ""
    with _lock:
        free_comfy_vram()
        # 1) read
        items = parse_json_array(ask(img, READ_PROMPT))
        for i, it in enumerate(items):
            it["id"] = i
            it["first_read"] = it.get("text", "")
        # 2) zoomed re-read of every non-logo block
        for it in items:
            if it.get("is_logo") or not it.get("bbox_2d"):
                continue
            try:
                r = parse_json_obj(ask(crop_block(img, it["bbox_2d"]),
                                       REREAD_PROMPT.format(first=json.dumps(it.get("text", ""), ensure_ascii=False)),
                                       max_new_tokens=300))
                new, old = (r.get("text") or "").strip(), it.get("text", "")
                # accept only a plausible re-read of the same block (not one that swallowed its neighbours)
                if new and new.count("\n") <= old.count("\n") and 0.6 <= len(new) / max(1, len(old)) <= 1.4:
                    it["text"] = new
                if isinstance(r.get("rotation"), (int, float)):
                    it["rotation"] = r["rotation"]
            except Exception:
                pass
        blocks = "\n".join(json.dumps({"id": it["id"], "role": it.get("role"), "text": it.get("text", "")},
                                       ensure_ascii=False) for it in items if not it.get("is_logo"))
        tr = []
        if blocks:
            # 3) gloss + translate
            kind, budget = ("thinking", 16000) if think else ("instruct", 4096)
            tr = parse_json_array(ask(img, TRANSLATE_PROMPT.format(lang=lang, blocks=blocks, extra=ex),
                                      max_new_tokens=budget, kind=kind))
            # 4) review
            try:
                draft = json.dumps([dict(t, original=next((x.get("text") for x in items if x["id"] == t.get("id")), ""))
                                    for t in tr if isinstance(t, dict)], ensure_ascii=False, indent=1)
                reviewed = parse_json_array(ask(img, REVIEW_PROMPT.format(lang=lang, draft=draft, extra=ex),
                                                max_new_tokens=budget, kind=kind))
                if reviewed:
                    tr = reviewed
            except Exception:
                pass
    by_id = {t.get("id"): t for t in tr if isinstance(t, dict)}
    for it in items:
        t = by_id.get(it["id"], {})
        cands = {k: t[k] for k in ("literal", "natural", "marketing") if t.get(k)}
        it["candidates"] = cands
        rec = t.get("recommended") if t.get("recommended") in cands else ("marketing" if "marketing" in cands else None)
        it["recommended"] = rec
        it["translation"] = cands.get(rec, "") if rec else ""
        it["note"] = t.get("note", "")
        it["gloss"] = t.get("gloss", "")
    return items


def detect(img: Image.Image) -> list:
    long_side = max(img.size)
    if long_side < READ_LONG_SIDE:
        s = READ_LONG_SIDE / long_side
        img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    with _lock:
        return parse_json_array(ask(img, DETECT_PROMPT))


def inpaint(img: Image.Image, mask: Image.Image) -> Image.Image:
    """LaMa: fills masked pixels from their surroundings (does not invent new content)."""
    global _lama
    with _lock:
        if _lama is None:
            _lama = torch.jit.load("/root/models/big-lama.pt", map_location="cuda").eval()
        x = torch.from_numpy(np.asarray(img, dtype=np.float32) / 255.0).permute(2, 0, 1)[None]
        m = torch.from_numpy((np.asarray(mask.convert("L")) > 127).astype(np.float32))[None, None]
        H, W = x.shape[2:]
        ph, pw = (8 - H % 8) % 8, (8 - W % 8) % 8
        x = torch.nn.functional.pad(x, (0, pw, 0, ph), mode="reflect")
        m = torch.nn.functional.pad(m, (0, pw, 0, ph), mode="reflect")
        with torch.inference_mode():
            y = _lama(x.cuda(), m.cuda())[0, :, :H, :W]
        out = (y.clamp(0, 1).permute(1, 2, 0).cpu().numpy() * 255).round().astype("uint8")
        torch.cuda.empty_cache()
    return Image.fromarray(out)


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        self._send(200, {"ok": True, "models": {k: os.path.isdir(v) for k, v in MODELS.items()}, "loaded": _loaded})

    def do_POST(self):
        try:
            req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            img = ImageOps.exif_transpose(Image.open(io.BytesIO(base64.b64decode(req["image"])))).convert("RGB")
            if self.path == "/inpaint":
                mask = Image.open(io.BytesIO(base64.b64decode(req["mask"])))
                buf = io.BytesIO()
                inpaint(img, mask).save(buf, "PNG")
                return self._send(200, {"image": base64.b64encode(buf.getvalue()).decode()})
            if self.path == "/detect":
                return self._send(200, {"items": detect(img)})
            self._send(200, {"items": analyze(img, req.get("lang", "Korean"), req.get("extra", ""),
                                              bool(req.get("think")))})
        except Exception as e:
            self._send(500, {"error": f"{type(e).__name__}: {e}"})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8189
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
