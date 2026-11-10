#!/usr/bin/env python3
"""
Image Localizer (hybrid): AI finds + erases the text, real fonts put the translation back.

  pod   : Qwen3-VL-8B  (text detection / OCR / draft translation)   127.0.0.1:8189
          ComfyUI + Qwen-Image-Edit-2511 (text removal)              127.0.0.1:8188
  mac   : this app — review/edit translations, render with Korean fonts, download

  Tunnel: ssh -N -L 8188:127.0.0.1:8188 -L 8189:127.0.0.1:8189 -i ~/.ssh/id_rsa -p <port> root@<pod-ip>
  Run   : python3 localize_app.py   ->  http://127.0.0.1:7861
  CLI   : curl --data-binary @in.png "http://127.0.0.1:7861/localize?lang=ko" -o out.png   (auto, no review)

No-trace design: nothing is written to disk on either side and no request logs are printed.
Sessions live in this process's memory only, expire after 30 min, and can be dropped from the UI.
On the pod the input travels inside the prompt (LoadImageB64InMemory), the output comes back over
the websocket (SaveImageWebsocket), and the ComfyUI history entry is deleted after each job.
"""
import base64
import io
import json
import os
import random
import secrets
import threading
import time
import urllib.parse
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
from websockets.sync.client import connect

COMFY = os.environ.get("COMFY_URL", "http://127.0.0.1:8188")
VLM = os.environ.get("VLM_URL", "http://127.0.0.1:8189")
HOST, PORT = "127.0.0.1", int(os.environ.get("PORT", "7861"))
FONT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts")
MAX_UPLOAD = 30 * 1024 * 1024
SESSION_TTL = 30 * 60

LANGS = {
    "ko": "Korean", "en": "English", "ja": "Japanese",
    "zh-Hans": "Simplified Chinese", "zh-Hant": "Traditional Chinese",
    "th": "Thai", "vi": "Vietnamese", "id": "Indonesian",
    "es": "Spanish", "fr": "French", "de": "German", "pt": "Portuguese",
}
FONTS = {
    "BlackHanSans": ("BlackHanSans-Regular.ttf", "블랙한산스 (굵은 제목)"),
    "GothicA1-Black": ("GothicA1-Black.ttf", "고딕 A1 Black"),
    "GothicA1-Bold": ("GothicA1-Bold.ttf", "고딕 A1 Bold"),
    "DoHyeon": ("DoHyeon-Regular.ttf", "도현 (각진 제목)"),
    "Jua": ("Jua-Regular.ttf", "주아 (둥근 귀여운)"),
    "Gaegu": ("Gaegu-Bold.ttf", "개구 (손글씨)"),
    "NanumPen": ("NanumPenScript-Regular.ttf", "나눔펜 (펜글씨)"),
    "NanumMyeongjo": ("NanumMyeongjo-ExtraBold.ttf", "나눔명조 ExtraBold"),
    "SongMyung": ("SongMyung-Regular.ttf", "송명 (붓 명조)"),
    "NotoSansKR": ("NotoSansKR.ttf", "Noto Sans KR"),
}

REMOVE_PROMPT = (  # only used by the optional 'qwen' erase engine
    "Remove the following text from the image completely: {texts}. "
    "Fill those areas with the surrounding background, patterns and textures so it looks as if the "
    "text was never there. Keep every other element exactly the same: products, illustrations, "
    "logos, shapes, colors and composition."
)

# lettering style reported by the VLM -> default Korean font
STYLE_FONT = {
    "heavy_gothic": "BlackHanSans", "gothic": "GothicA1-Black", "rounded": "Jua",
    "handwritten": "Gaegu", "brush": "SongMyung", "serif": "NanumMyeongjo", "decorative": "DoHyeon",
}

SESSIONS: dict = {}
SESSIONS_LOCK = threading.Lock()


# ---------------------------------------------------------------- pod calls
def http_json(url: str, body: dict | None = None, timeout: int = 60) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode(errors="replace")[:800]) from None
    return json.loads(raw) if raw.strip() else {}


def png_b64(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


def removal_workflow(img_b64: str, prompt: str, seed: int, quality: bool) -> dict:
    steps, cfg, model_src = (40, 4.0, ["1", 0]) if quality else (4, 1.0, ["4", 0])
    return {
        "1": {"class_type": "UNETLoader", "inputs": {
            "unet_name": "qwen_image_edit_2511_fp8mixed.safetensors", "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {
            "clip_name": "qwen_2.5_vl_7b_fp8_scaled.safetensors", "type": "qwen_image", "device": "default"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "qwen_image_vae.safetensors"}},
        "4": {"class_type": "LoraLoaderModelOnly", "inputs": {
            "model": ["1", 0], "strength_model": 1.0,
            "lora_name": "Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors"}},
        "5": {"class_type": "ModelSamplingAuraFlow", "inputs": {"model": model_src, "shift": 3.1}},
        "6": {"class_type": "CFGNorm", "inputs": {"model": ["5", 0], "strength": 1.0}},
        "10": {"class_type": "LoadImageB64InMemory", "inputs": {"data": img_b64}},
        "11": {"class_type": "ImageScaleToTotalPixels", "inputs": {
            "image": ["10", 0], "upscale_method": "lanczos", "megapixels": 1.0, "resolution_steps": 16}},
        "12": {"class_type": "VAEEncode", "inputs": {"pixels": ["11", 0], "vae": ["3", 0]}},
        "20": {"class_type": "TextEncodeQwenImageEditPlus", "inputs": {
            "clip": ["2", 0], "prompt": prompt, "vae": ["3", 0], "image1": ["11", 0]}},
        "21": {"class_type": "TextEncodeQwenImageEditPlus", "inputs": {
            "clip": ["2", 0], "prompt": "", "vae": ["3", 0], "image1": ["11", 0]}},
        "22": {"class_type": "FluxKontextMultiReferenceLatentMethod", "inputs": {
            "conditioning": ["20", 0], "reference_latents_method": "index_timestep_zero"}},
        "23": {"class_type": "FluxKontextMultiReferenceLatentMethod", "inputs": {
            "conditioning": ["21", 0], "reference_latents_method": "index_timestep_zero"}},
        "30": {"class_type": "KSampler", "inputs": {
            "model": ["6", 0], "seed": seed, "steps": steps, "cfg": cfg,
            "sampler_name": "euler", "scheduler": "simple",
            "positive": ["22", 0], "negative": ["23", 0], "latent_image": ["12", 0], "denoise": 1.0}},
        "31": {"class_type": "VAEDecode", "inputs": {"samples": ["30", 0], "vae": ["3", 0]}},
        "99": {"class_type": "SaveImageWebsocket", "inputs": {"images": ["31", 0]}},
    }


def comfy_run(workflow: dict, out_node: str = "99") -> bytes:
    client_id = uuid.uuid4().hex
    ws_url = COMFY.replace("http", "ws", 1) + "/ws?clientId=" + client_id
    result, prompt_id = None, None
    with connect(ws_url, max_size=None, open_timeout=15) as ws:
        resp = http_json(COMFY + "/prompt", {"prompt": workflow, "client_id": client_id})
        prompt_id = resp["prompt_id"]
        current = None
        try:
            while True:
                msg = ws.recv(timeout=1800)
                if isinstance(msg, bytes):
                    if current == out_node:
                        result = msg[8:]  # 4B event type + 4B format, then PNG
                    continue
                m = json.loads(msg)
                data = m.get("data", {})
                if data.get("prompt_id") not in (None, prompt_id):
                    continue
                if m["type"] == "executing":
                    current = data.get("node")
                    if current is None:
                        break
                elif m["type"] == "execution_success":
                    break
                elif m["type"] in ("execution_error", "execution_interrupted"):
                    raise RuntimeError(data.get("exception_message") or m["type"])
        finally:
            try:
                http_json(COMFY + "/history", {"delete": [prompt_id]})
            except Exception:
                pass
    if not result:
        raise RuntimeError("no image came back from ComfyUI")
    return result


# ---------------------------------------------------------------- style estimation
def estimate_style(img: np.ndarray, box: list) -> dict:
    H, W = img.shape[:2]
    x1, y1, x2, y2 = [int(round(v)) for v in box]
    x1, y1, x2, y2 = max(0, x1), max(0, y1), min(W, x2), min(H, y2)
    if x2 - x1 < 3 or y2 - y1 < 3:
        return {"fill": "#000000", "stroke": "#ffffff", "stroke_width": 0}
    r = max(2, (y2 - y1) // 10)
    ring = np.concatenate([
        img[max(0, y1 - r):y1, x1:x2].reshape(-1, 3), img[y2:min(H, y2 + r), x1:x2].reshape(-1, 3),
        img[y1:y2, max(0, x1 - r):x1].reshape(-1, 3), img[y1:y2, x2:min(W, x2 + r)].reshape(-1, 3)])
    region = img[y1:y2, x1:x2].astype(np.int32)
    bg = np.median(ring, axis=0) if len(ring) else np.median(region.reshape(-1, 3), axis=0)
    dist = np.sqrt(((region - bg) ** 2).sum(-1))
    text = dist > 60
    if text.sum() < 10:
        text = dist > np.percentile(dist, 70)
    # glyph pixels touching background = outline candidates; the rest = fill
    pad = np.pad(text, 1, constant_values=False)
    interior = text & pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
    for _ in range(max(1, (y2 - y1) // 40)):
        p = np.pad(interior, 1, constant_values=False)
        interior = interior & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    edge = text & ~interior
    fill = np.median(region[interior], axis=0) if interior.sum() > 5 else np.median(region[text], axis=0)
    hexc = lambda c: "#%02x%02x%02x" % tuple(int(v) for v in c)
    out = {"fill": hexc(fill), "stroke": "#ffffff", "stroke_width": 0}
    if edge.sum() > 5:
        st = np.median(region[edge], axis=0)
        if np.sqrt(((st - fill) ** 2).sum()) > 70:
            out["stroke"] = hexc(st)
            out["stroke_width"] = max(1, round((y2 - y1) / max(1, out_lines_guess(text)) * 0.06))
    return out


def out_lines_guess(mask: np.ndarray) -> int:
    rows = mask.any(1).astype(int)
    return max(1, int(((np.diff(rows) == 1).sum()) + rows[0]))


# ---------------------------------------------------------------- rendering
def font_path(key: str) -> str:
    return os.path.join(FONT_DIR, FONTS.get(key, FONTS["GothicA1-Black"])[0])


def text_layer(lines: list, font, sw: int, it: dict) -> Image.Image:
    spacing = float(it.get("line_spacing") or 1.12)
    asc, desc = font.getmetrics()
    lh = int((asc + desc) * spacing)
    widths = [font.getbbox(l or " ", stroke_width=sw)[2] for l in lines]
    sw2 = int(it.get("stroke2_width") or 0)
    m = sw + sw2 + 4
    w = max(widths) + 2 * m
    h = lh * (len(lines) - 1) + asc + desc + 2 * m
    layer = Image.new("RGBA", (max(1, w), max(1, h)), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i, (l, lw) in enumerate(zip(lines, widths)):
        x = m + (max(widths) - lw) // 2
        y = m + i * lh
        if sw2 > 0:
            d.text((x, y), l, font=font, fill=it.get("stroke2", "#000000"),
                   stroke_width=sw + sw2, stroke_fill=it.get("stroke2", "#000000"))
        d.text((x, y), l, font=font, fill=it.get("fill", "#000000"),
               stroke_width=sw, stroke_fill=it.get("stroke", "#ffffff"))
    return layer.crop(layer.getbbox() or (0, 0, 1, 1))


def place_text(canvas: Image.Image, it: dict):
    lines = (it.get("translation") or "").split("\n")
    if not "".join(lines).strip():
        return
    x1, y1, x2, y2 = it["box"]
    bw, bh = max(4, x2 - x1), max(4, y2 - y1)
    angle = float(it.get("rotation") or 0)
    stretch = bool(it.get("stretch"))
    fpath = font_path(it.get("font"))
    sw = int(it.get("stroke_width") or 0)

    def build(size):
        layer = text_layer(lines, ImageFont.truetype(fpath, size), sw, it)
        if stretch:
            layer = layer.resize((int(bw * 0.98), int(bh * 0.98)) if not angle else
                                 (layer.width, layer.height), Image.LANCZOS)
        rot = layer.rotate(angle, expand=True, resample=Image.BICUBIC) if angle else layer
        return rot

    size = int(it.get("size") or 0)
    if size <= 0:  # largest size whose rotated footprint fits the box
        lo, hi = 4, int(bh * 1.6) + 4
        while lo < hi:
            mid = (lo + hi + 1) // 2
            r = build(mid)
            if r.width <= bw * 1.02 and r.height <= bh * 1.08:
                lo = mid
            else:
                hi = mid - 1
        size = lo
        it["size_used"] = size
    rot = build(size)
    cx, cy = (x1 + x2) / 2 + float(it.get("dx") or 0), (y1 + y2) / 2 + float(it.get("dy") or 0)
    canvas.alpha_composite(rot, (int(cx - rot.width / 2), int(cy - rot.height / 2)))


def glyph_mask(arr: np.ndarray, items: list) -> Image.Image:
    """Pixels that belong to the glyphs (fill + outline + shadow), slightly dilated."""
    H, W = arr.shape[:2]
    mask = np.zeros((H, W), dtype=np.uint8)
    for it in items:
        if not (it.get("erase", True) and it.get("include", True)):
            continue
        x1, y1, x2, y2 = [int(round(v)) for v in it["box"]]
        bh = max(4, y2 - y1)
        p = int(max(3, bh * 0.10)) + int(it.get("pad") or 0)
        X1, Y1, X2, Y2 = max(0, x1 - p), max(0, y1 - p), min(W, x2 + p), min(H, y2 + p)
        if X2 - X1 < 3 or Y2 - Y1 < 3:
            continue
        r = max(2, p)
        ring = np.concatenate([
            arr[max(0, Y1 - r):Y1, X1:X2].reshape(-1, 3), arr[Y2:min(H, Y2 + r), X1:X2].reshape(-1, 3),
            arr[Y1:Y2, max(0, X1 - r):X1].reshape(-1, 3), arr[Y1:Y2, X2:min(W, X2 + r)].reshape(-1, 3)])
        region = arr[Y1:Y2, X1:X2].astype(np.int32)
        if len(ring) < 8 or it.get("mask_mode", "box") == "box":
            m = np.ones(region.shape[:2], bool)
        else:
            # distance to the nearest of a few background colours sampled around the block
            ring = ring.astype(np.int32)
            q = ring // 16  # quantize, keep the 24 most common background colours
            keys, inv, cnt = np.unique(q[:, 0] * 256 + q[:, 1] * 16 + q[:, 2], return_inverse=True, return_counts=True)
            top = np.argsort(-cnt)[:24]
            bgs = np.array([ring[inv.ravel() == k].mean(0) for k in top])
            d = np.min(np.sqrt(((region[:, :, None, :] - bgs[None, None, :, :]) ** 2).sum(-1)), axis=2)
            m = d > 38
            if m.mean() > 0.85 or m.sum() < 8:  # background too busy -> erase the whole box
                m = np.ones(region.shape[:2], bool)
        mask[Y1:Y2, X1:X2] |= m.astype(np.uint8) * 255
    im = Image.fromarray(mask, "L")
    grow = max(3, int(min(H, W) * 0.006))
    return im.filter(ImageFilter.MaxFilter(grow * 2 + 1))


def erase(sess: dict, items: list, mask: Image.Image) -> Image.Image:
    if sess.get("engine") == "qwen":
        return sess["removed"]
    key = hash(mask.tobytes())
    cache = sess.setdefault("lama", {})
    if key not in cache:
        res = http_json(VLM + "/inpaint", {"image": png_b64(sess["orig"]), "mask": png_b64(mask)}, timeout=300)
        if "error" in res:
            raise RuntimeError(res["error"])
        cache.clear()
        cache[key] = Image.open(io.BytesIO(base64.b64decode(res["image"]))).convert("RGB")
    return cache[key]


def compose(sess: dict, items: list) -> Image.Image:
    orig = sess["orig"]
    mask = glyph_mask(np.asarray(orig), items)
    clean = erase(sess, items, mask)
    base = Image.composite(clean, orig, mask.filter(ImageFilter.GaussianBlur(1.5))).convert("RGBA")
    for it in items:
        if it.get("include", True):
            place_text(base, it)
    return base.convert("RGB")


# ---------------------------------------------------------------- pipeline
def analyze(image_bytes: bytes, lang: str, extra: str, engine: str, think: bool = False) -> dict:
    orig = ImageOps.exif_transpose(Image.open(io.BytesIO(image_bytes))).convert("RGB")
    W, H = orig.size
    b64 = png_b64(orig)  # re-encoded: no EXIF/metadata leaves the Mac
    lang_name = LANGS.get(lang, lang)

    t0 = time.time()
    raw = http_json(VLM + "/analyze", {"image": b64, "lang": lang_name, "extra": extra, "think": think}, timeout=3600)
    if "error" in raw:
        raise RuntimeError(raw["error"])
    arr = np.asarray(orig)
    items = []
    for i, r in enumerate(raw.get("items", [])):
        try:
            bx = [float(v) for v in r["bbox_2d"]]
        except Exception:
            continue
        box = [int(bx[0] / 1000 * W), int(bx[1] / 1000 * H), int(bx[2] / 1000 * W), int(bx[3] / 1000 * H)]
        it = {
            "id": i, "box": box, "text": r.get("text", ""), "translation": r.get("translation", ""),
            "candidates": r.get("candidates", {}), "recommended": r.get("recommended"), "note": r.get("note", ""),
            "role": r.get("role", ""), "style": r.get("style", ""), "gloss": r.get("gloss", ""), "first_read": r.get("first_read", ""),
            "rotation": float(r.get("rotation") or 0),
            "include": not (r.get("is_logo") or r.get("role") == "logo"),
            "erase": True, "font": STYLE_FONT.get(r.get("style"), "GothicA1-Black"), "size": 0, "stretch": False,
            "stroke2": "#ffffff", "stroke2_width": 0,
        }
        it.update(estimate_style(arr, box))
        items.append(it)
    titles = [t for t in items if t["role"] == "title" and t["include"]] or \
        ([max(items, key=lambda t: (t["box"][3] - t["box"][1]) * (t["box"][2] - t["box"][0]))] if items else [])
    for big in titles:
        if big["style"] in ("", "heavy_gothic", "gothic", "decorative"):
            big["font"] = "BlackHanSans"
        # package-title look: colour fill, white inner outline, dark outer outline
        f = [int(big["fill"][i:i + 2], 16) for i in (1, 3, 5)]
        bh = big["box"][3] - big["box"][1]
        big.update(stroke="#ffffff", stroke_width=max(2, round(bh * 0.04)),
                   stroke2="#%02x%02x%02x" % tuple(int(c * 0.45) for c in f), stroke2_width=max(2, round(bh * 0.035)))
    t_vlm = time.time() - t0

    t0 = time.time()
    sess = {"orig": orig, "engine": engine, "t": time.time()}
    if engine == "qwen":  # optional generative removal (slow; can repaint surroundings)
        texts = ", ".join(json.dumps(t["text"].replace("\n", " "), ensure_ascii=False) for t in items if t["include"])
        out = comfy_run(removal_workflow(b64, REMOVE_PROMPT.format(texts=texts or "all text"),
                                         random.randint(0, 2**63), True))
        sess["removed"] = Image.open(io.BytesIO(out)).convert("RGB").resize(orig.size, Image.LANCZOS)
    else:
        erase(sess, items, glyph_mask(arr, items))  # warm the LaMa cache
    t_rm = time.time() - t0

    sid = secrets.token_urlsafe(16)
    with SESSIONS_LOCK:
        SESSIONS[sid] = sess
    return {"sid": sid, "w": W, "h": H, "items": items,
            "timing": {"analyze_s": round(t_vlm, 1), "erase_s": round(t_rm, 1)}}


def get_session(sid: str) -> dict:
    now = time.time()
    with SESSIONS_LOCK:
        for k in [k for k, v in SESSIONS.items() if now - v["t"] > SESSION_TTL]:
            del SESSIONS[k]
        s = SESSIONS.get(sid)
        if not s:
            raise KeyError("session expired — analyze the image again")
        s["t"] = now
        return s


def to_png(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


# ---------------------------------------------------------------- http
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):  # no request logging
        pass

    def _send(self, code, body, ctype, extra=None):
        if isinstance(body, (dict, list)):
            body, ctype = json.dumps(body, ensure_ascii=False).encode(), "application/json"
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _body(self) -> bytes:
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= MAX_UPLOAD:
            raise ValueError("empty or too large body (max 30MB)")
        return self.rfile.read(n)

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            page = PAGE.replace("__LANGS__", json.dumps(LANGS, ensure_ascii=False)) \
                       .replace("__FONTS__", json.dumps({k: v[1] for k, v in FONTS.items()}, ensure_ascii=False))
            return self._send(200, page, "text/html; charset=utf-8")
        if self.path.startswith("/fonts/"):
            name = os.path.basename(self.path)
            if name in {v[0] for v in FONTS.values()}:
                with open(os.path.join(FONT_DIR, name), "rb") as f:
                    return self._send(200, f.read(), "font/ttf")
        if self.path == "/health":
            st = {}
            for name, url in (("comfyui", COMFY + "/system_stats"), ("vlm", VLM + "/")):
                try:
                    urllib.request.urlopen(url, timeout=5).read()
                    st[name] = "ok"
                except Exception as e:
                    st[name] = f"unreachable: {e}"
            return self._send(200 if all(v == "ok" for v in st.values()) else 503, st, "")
        self._send(404, "not found", "text/plain")

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        q = {k: v[-1] for k, v in urllib.parse.parse_qs(u.query).items()}
        try:
            if u.path == "/api/analyze":
                res = analyze(self._body(), q.get("lang", "ko"), q.get("extra", ""), q.get("engine", "lama"), q.get("think") == "1")
                return self._send(200, res, "")
            if u.path == "/api/render":
                req = json.loads(self._body())
                img = compose(get_session(req["sid"]), req["items"])
                return self._send(200, to_png(img), "image/png")
            if u.path == "/api/drop":
                req = json.loads(self._body())
                with SESSIONS_LOCK:
                    SESSIONS.pop(req.get("sid"), None)
                return self._send(200, {"ok": True}, "")
            if u.path == "/localize":  # one-shot, no review
                res = analyze(self._body(), q.get("lang", "ko"), q.get("extra", ""), q.get("engine", "lama"), q.get("think") == "1")
                with SESSIONS_LOCK:
                    sess = SESSIONS.pop(res["sid"])
                return self._send(200, to_png(compose(sess, res["items"])), "image/png",
                                  {"Content-Disposition": f'attachment; filename="localized_{q.get("lang", "ko")}.png"'})
        except KeyError as e:
            return self._send(410, str(e), "text/plain; charset=utf-8")
        except Exception as e:
            return self._send(500, f"{type(e).__name__}: {e}", "text/plain; charset=utf-8")
        self._send(404, "not found", "text/plain")


PAGE = r"""<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Image Localizer</title>
<style>
:root{--bg:#f6f6f4;--fg:#1d1d1b;--mut:#6b6b66;--card:#fff;--line:#e2e2dc;--acc:#2f6f4f;--sel:#e8590c}
@media (prefers-color-scheme:dark){:root{--bg:#161615;--fg:#ececea;--mut:#9a9a94;--card:#20201e;--line:#34342f;--acc:#6fbf94}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 -apple-system,system-ui,sans-serif}
main{max-width:1280px;margin:0 auto;padding:20px 16px}h1{font-size:20px;margin:0 0 2px}p.s{color:var(--mut);margin:0 0 16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:14px}
label{font-size:12px;color:var(--mut)}select,textarea,input{padding:6px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg);font:inherit}
.top{display:grid;grid-template-columns:2fr 1fr 1.3fr 1fr 3fr auto;gap:10px;align-items:end}.top>div{display:flex;flex-direction:column;gap:3px}
@media(max-width:800px){.top{grid-template-columns:1fr}}
#drop{border:2px dashed var(--line);border-radius:8px;padding:9px;text-align:center;color:var(--mut);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
button,a.btn{padding:8px 16px;border:0;border-radius:8px;background:var(--acc);color:#fff;font:inherit;cursor:pointer;text-decoration:none;display:inline-block}
button.sec{background:transparent;color:var(--fg);border:1px solid var(--line)}button:disabled{opacity:.5;cursor:wait}
.views{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:900px){.views{grid-template-columns:1fr}}
.stage{position:relative;user-select:none}.stage img{width:100%;display:block;border-radius:6px;border:1px solid var(--line)}
.bx{position:absolute;border:2px solid var(--acc);background:rgba(47,111,79,.08);cursor:move}.bx.off{border-style:dashed;opacity:.5}
.bx.sel{border-color:var(--sel)}.bx b{position:absolute;top:-18px;left:-2px;background:var(--acc);color:#fff;font-size:11px;padding:0 5px;border-radius:3px}
.bx.sel b{background:var(--sel)}.bx i{position:absolute;right:-6px;bottom:-6px;width:12px;height:12px;background:var(--sel);cursor:nwse-resize;border-radius:2px}
table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:left;font-weight:500;color:var(--mut);font-size:12px;padding:4px}
td{padding:4px;border-top:1px solid var(--line);vertical-align:top}tr.sel td{background:rgba(232,89,12,.07)}
td textarea{width:100%;min-height:44px;resize:vertical}td.o{color:var(--mut);white-space:pre-wrap;max-width:180px}td.o small{display:block;font-size:11px}
input[type=color]{width:34px;height:28px;padding:1px}input.n{width:58px}.cap{color:var(--mut);font-size:12px;margin:0 0 6px}
#msg{color:var(--mut);margin-top:8px;white-space:pre-wrap}.hint{font-size:12px;color:var(--mut)}
</style></head><body><main>
<h1>Image Localizer</h1><p class="s">AI가 글자를 찾아 지우고, 번역은 실제 폰트로 정확하게 다시 씁니다 · 모든 데이터는 메모리에서만 처리</p>
<div class="card"><div class="top">
<div><label>이미지</label><div id="drop">끌어다 놓거나 클릭<input id="file" type="file" accept="image/*" hidden></div></div>
<div><label>대상 언어</label><select id="lang"></select></div>
<div><label>번역 모델</label><select id="think"><option value="1">최고 품질 (32B Thinking, 10분+)</option><option value="0">표준 (32B Instruct, ~2분)</option></select></div>
<div><label>글자 지우기</label><select id="engine"><option value="lama">LaMa 인페인팅 (권장)</option></select></div>
<div><label>용어집 / 추가 지시 (선택)</label><input id="extra" placeholder='예: たけのこの里 = 죽순의 마을'></div>
<div><button id="go" disabled>분석</button></div></div><div id="msg"></div></div>

<div id="work" hidden>
<div class="views card"><div><p class="cap">원본 · 박스 드래그로 이동, 오른쪽 아래 모서리로 크기 조절</p><div class="stage" id="stage"><img id="orig"></div></div>
<div><p class="cap">결과 미리보기 <span id="rmsg"></span></p><div class="stage"><img id="out"></div>
<p style="margin-top:10px"><a class="btn" id="dl">PNG 다운로드</a> <button class="sec" id="drop2">세션 삭제</button></p></div></div>
<div class="card" style="overflow-x:auto"><table><thead><tr><th>#</th><th>사용</th><th>원문</th><th style="min-width:260px">번역 — 후보 선택 또는 직접 수정 (줄바꿈 유지)</th><th>폰트</th><th>크기<br><span class="hint">0=자동</span></th>
<th>글자색</th><th>외곽선</th><th>바깥 외곽선</th><th>회전°</th><th>늘림</th><th>지움 확장<br><span class="hint">px</span></th><th>지움 방식</th></tr></thead><tbody id="rows"></tbody></table></div>
</div>
</main><script>
const LANGS=__LANGS__, FONTS=__FONTS__;const $=id=>document.getElementById(id);
for(const[k,v] of Object.entries(LANGS))$('lang').add(new Option(v,k));
let file=null,S=null,items=[],sel=-1,outURL=null,timer=null,busy=false;
const pick=f=>{if(!f)return;file=f;$('drop').textContent=f.name;$('go').disabled=false;};
$('drop').onclick=()=>$('file').click();$('file').onchange=e=>pick(e.target.files[0]);
document.addEventListener('dragover',e=>e.preventDefault());document.addEventListener('drop',e=>{e.preventDefault();pick(e.dataTransfer.files[0])});
$('go').onclick=async()=>{$('go').disabled=true;const t0=Date.now();
 const tick=setInterval(()=>$('msg').textContent='분석·글자 제거 중… '+((Date.now()-t0)/1000|0)+'s  (판독 → 확대 재판독 → 번역 → 검수. 최고 품질 모드는 10분 이상)',500);
 try{if(S)fetch('/api/drop',{method:'POST',body:JSON.stringify({sid:S.sid})});
  const q=new URLSearchParams({lang:$('lang').value,extra:$('extra').value,engine:$('engine').value,think:$('think').value});
  const r=await fetch('/api/analyze?'+q,{method:'POST',body:file});if(!r.ok)throw new Error(await r.text());
  S=await r.json();items=S.items;$('orig').src=URL.createObjectURL(file);$('work').hidden=false;
  $('msg').textContent=`완료 · 텍스트 ${items.length}개 · 분석 ${S.timing.analyze_s}s, 글자 제거 ${S.timing.erase_s}s — 번역을 확인·수정하세요 (첫 렌더는 지우기 결과를 받아오느라 몇 초 걸립니다)`;
  table();boxes();render();}catch(e){$('msg').textContent='오류: '+e.message}finally{clearInterval(tick);$('go').disabled=false}};
const fontSel=v=>'<select data-k="font">'+Object.entries(FONTS).map(([k,n])=>`<option value="${k}"${k==v?' selected':''}>${n}</option>`).join('')+'</select>';
const esc=s=>(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;');
const CL={literal:'직역',natural:'자연스럽게',marketing:'마케팅 카피'};
const cands=(t,i)=>{const c=t.candidates||{};const ks=Object.keys(c);if(!ks.length)return'';
 return '<select data-c="'+i+'" style="width:100%;margin-bottom:4px">'+ks.map(k=>`<option value="${k}"${k==t.recommended?' selected':''}>${CL[k]||k}${k==t.recommended?' ★':''}: ${esc(c[k]).replace(/\n/g,' / ')}</option>`).join('')+'<option value="">직접 입력</option></select>';};
function table(){$('rows').innerHTML=items.map((t,i)=>`<tr data-i="${i}" class="${i==sel?'sel':''}"><td>${i+1}</td>
<td><input type="checkbox" data-k="include"${t.include?' checked':''}></td><td class="o">${esc(t.text)}<small>${t.role||''}${t.style?' · '+t.style:''}${t.first_read&&t.first_read!=t.text?' · 1차 판독: '+esc(t.first_read):''}</small></td>
<td>${cands(t,i)}<textarea data-k="translation">${esc(t.translation)}</textarea>${t.note?`<div class="hint">💬 ${esc(t.note)}</div>`:''}${t.gloss?`<details class="hint"><summary>어휘 풀이</summary>${esc(t.gloss)}</details>`:''}</td><td>${fontSel(t.font)}</td>
<td><input class="n" type="number" data-k="size" value="${t.size||0}" min="0"><div class="hint">${t.size_used?('자동 '+t.size_used):''}</div></td>
<td><input type="color" data-k="fill" value="${t.fill}"></td>
<td><input type="color" data-k="stroke" value="${t.stroke}"> <input class="n" type="number" data-k="stroke_width" value="${t.stroke_width}" min="0"></td>
<td><input type="color" data-k="stroke2" value="${t.stroke2}"> <input class="n" type="number" data-k="stroke2_width" value="${t.stroke2_width}" min="0"></td>
<td><input class="n" type="number" data-k="rotation" value="${t.rotation}" step="1"></td>
<td><input type="checkbox" data-k="stretch"${t.stretch?' checked':''}></td>
<td><input class="n" type="number" data-k="pad" value="${t.pad||0}"></td>
<td><select data-k="mask_mode"><option value="box"${t.mask_mode!='glyph'?' selected':''}>박스 전체</option><option value="glyph"${t.mask_mode=='glyph'?' selected':''}>글자만</option></select></td></tr>`).join('');}
$('rows').addEventListener('change',e=>{const c=e.target.dataset.c;if(c===undefined)return;const t=items[+c];
 const v=e.target.value;if(!v)return;t.translation=t.candidates[v];t.recommended=v;e.target.closest('td').querySelector('textarea').value=t.translation;schedule();});
$('rows').addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;const i=+e.target.closest('tr').dataset.i;
 const t=items[i];t[k]=e.target.type=='checkbox'?e.target.checked:(e.target.type=='number'?+e.target.value:e.target.value);
 if(k=='include')boxes();schedule();});
$('rows').addEventListener('focusin',e=>{const tr=e.target.closest('tr');if(tr){sel=+tr.dataset.i;mark();}});
function mark(){document.querySelectorAll('#rows tr').forEach(tr=>tr.classList.toggle('sel',+tr.dataset.i==sel));
 document.querySelectorAll('.bx').forEach(b=>b.classList.toggle('sel',+b.dataset.i==sel));}
function boxes(){const st=$('stage');st.querySelectorAll('.bx').forEach(b=>b.remove());
 items.forEach((t,i)=>{const b=document.createElement('div');b.className='bx'+(t.include?'':' off')+(i==sel?' sel':'');b.dataset.i=i;
  b.innerHTML=`<b>${i+1}</b><i></i>`;place(b,t);st.appendChild(b);drag(b,i);});}
function place(b,t){const[x1,y1,x2,y2]=t.box;b.style.left=x1/S.w*100+'%';b.style.top=y1/S.h*100+'%';
 b.style.width=(x2-x1)/S.w*100+'%';b.style.height=(y2-y1)/S.h*100+'%';}
function drag(b,i){b.addEventListener('pointerdown',e=>{e.preventDefault();sel=i;mark();const t=items[i],rs=e.target.tagName=='I';
 const sc=S.w/$('stage').clientWidth,sx=e.clientX,sy=e.clientY,ob=[...t.box];b.setPointerCapture(e.pointerId);
 const mv=ev=>{const dx=(ev.clientX-sx)*sc,dy=(ev.clientY-sy)*sc;
  t.box=rs?[ob[0],ob[1],Math.max(ob[0]+6,ob[2]+dx),Math.max(ob[1]+6,ob[3]+dy)]:[ob[0]+dx,ob[1]+dy,ob[2]+dx,ob[3]+dy];
  t.box=t.box.map(Math.round);place(b,t);};
 const up=()=>{b.removeEventListener('pointermove',mv);b.removeEventListener('pointerup',up);schedule();};
 b.addEventListener('pointermove',mv);b.addEventListener('pointerup',up);});}
function schedule(){clearTimeout(timer);timer=setTimeout(render,350);}
async function render(){if(busy){schedule();return}busy=true;$('rmsg').textContent='· 렌더링 중…';
 try{const r=await fetch('/api/render',{method:'POST',body:JSON.stringify({sid:S.sid,items})});if(!r.ok)throw new Error(await r.text());
  const b=await r.blob();if(outURL)URL.revokeObjectURL(outURL);outURL=URL.createObjectURL(b);$('out').src=outURL;$('dl').href=outURL;
  $('dl').download=file.name.replace(/\.[^.]+$/,'')+'_'+$('lang').value+'.png';$('rmsg').textContent='';}
 catch(e){$('rmsg').textContent='· 오류: '+e.message}finally{busy=false}}
$('drop2').onclick=async()=>{if(S)await fetch('/api/drop',{method:'POST',body:JSON.stringify({sid:S.sid})});
 S=null;items=[];$('work').hidden=true;$('msg').textContent='세션을 삭제했습니다.';if(outURL)URL.revokeObjectURL(outURL);};
</script></body></html>"""


if __name__ == "__main__":
    print(f"Image Localizer: http://{HOST}:{PORT}  (ComfyUI {COMFY}, VLM {VLM})")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
