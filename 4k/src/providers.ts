export type Provider = 'openai' | 'gemini';

export interface Model {
  id: string;
  provider: Provider;
  label: string;
  note: string;
}

export const MODELS: Model[] = [
  { id: 'gpt-image-2.6-sunburst', provider: 'openai', label: 'GPT Image 2.6 Sunburst', note: '원본 정렬·글자 보존 최고 · 타일당 약 60초' },
  { id: 'gemini-nano-banana-2.1', provider: 'gemini', label: 'Nano Banana 2.1', note: '타일당 해상도 최대(4K) · 약 40초' },
  { id: 'gemini-3-pro-image', provider: 'gemini', label: 'Nano Banana Pro', note: '부드러운 질감 · 약 35초' },
  { id: 'gpt-image-2.6-flare', provider: 'openai', label: 'GPT Image 2.6 Flare', note: '가장 빠름(약 25초) · 작은 글자 오류 가능' },
];

export const VERIFY_MODEL = 'gemini-pro-latest';

const BASE_PROMPT =
  'Upscale this image to ultra-high resolution. This is a faithful restoration, not a redesign: keep the exact same composition, layout, ' +
  'colors, characters, faces, and every piece of text. Reproduce all text (including Korean Hangul) character-for-character with crisp, clean edges; ' +
  'never change, add, remove, translate or re-typeset any text. Remove compression artifacts, blur and jagged edges; render lines, textures and ' +
  'gradients with fine, sharp, natural detail. Do not crop, shift, zoom, or add borders. Output must align pixel-for-pixel with the input.';

const TILE_PROMPT =
  ' This is a cropped section of a larger image: shapes and text cut off at the edges must stay cut off exactly as they are. Do not complete or reframe them.';

export function buildPrompt(isTile: boolean, extra: string): string {
  return BASE_PROMPT + (isTile ? TILE_PROMPT : '') + (extra.trim() ? ` Additional instruction: ${extra.trim()}` : '');
}

const OPENAI_MAX_EDGE = 3840;
const OPENAI_MAX_PIXELS = 8_294_400;
const GEMINI_RATIOS: [number, number][] = [
  [1, 1], [2, 3], [3, 2], [3, 4], [4, 3], [4, 5], [5, 4], [9, 16], [16, 9], [21, 9], [1, 4], [4, 1], [1, 8], [8, 1],
];
const GEMINI_4K_PIXELS = 16_700_000;

export interface OutputSpec {
  /** 모델에 넣을 입력 캔버스의 가로/세로 비율 */
  aspect: number;
  /** 예상 출력 크기. Gemini 는 근사값이며 실제 크기는 응답 이미지에서 읽는다. */
  width: number;
  height: number;
  openaiSize?: string;
  geminiRatio?: string;
}

export function outputSpec(model: Model, aspect: number): OutputSpec {
  if (model.provider === 'openai') {
    const a = Math.min(3, Math.max(1 / 3, aspect));
    let best = { w: 1024, h: 1024, score: -1 };
    for (let h = OPENAI_MAX_EDGE; h >= 512; h -= 16) {
      const w = Math.round((h * a) / 16) * 16;
      if (w > OPENAI_MAX_EDGE || w < 16 || w * h > OPENAI_MAX_PIXELS) continue;
      if (w * h > best.score) best = { w, h, score: w * h };
    }
    return { aspect: best.w / best.h, width: best.w, height: best.h, openaiSize: `${best.w}x${best.h}` };
  }
  let ratio = GEMINI_RATIOS[0];
  for (const r of GEMINI_RATIOS) {
    if (Math.abs(Math.log(r[0] / r[1] / aspect)) < Math.abs(Math.log(ratio[0] / ratio[1] / aspect))) ratio = r;
  }
  const a = ratio[0] / ratio[1];
  const height = Math.sqrt(GEMINI_4K_PIXELS / a);
  return { aspect: a, width: Math.round(height * a), height: Math.round(height), geminiRatio: `${ratio[0]}:${ratio[1]}` };
}

let accessCode = '';
export function setAccessCode(code: string) {
  accessCode = code;
}

export async function checkAccess(code: string): Promise<boolean> {
  const res = await fetch('/api/session', { headers: { 'x-access-code': code } });
  return res.ok;
}

async function api(path: string, body: BodyInit, contentType?: string, signal?: AbortSignal): Promise<any> {
  const headers: Record<string, string> = { 'x-access-code': accessCode };
  if (contentType) headers['content-type'] = contentType;
  const res = await fetch(path, { method: 'POST', headers, body, signal });
  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`서버 응답 오류 (${res.status})`);
  }
  if (!res.ok || data.error) throw new Error(data.error?.message ?? `요청 실패 (${res.status})`);
  return data;
}

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const url: string = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return url.slice(url.indexOf(',') + 1);
}

export async function upscaleCall(model: Model, spec: OutputSpec, input: Blob, prompt: string, signal: AbortSignal): Promise<Blob> {
  if (model.provider === 'openai') {
    const form = new FormData();
    form.set('model', model.id);
    form.set('prompt', prompt);
    form.set('size', spec.openaiSize!);
    form.set('quality', 'high');
    form.set('image', input, 'input.png');
    const data = await api('/api/openai/edits', form, undefined, signal);
    return base64ToBlob(data.data[0].b64_json, 'image/png');
  }
  const body = {
    contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: 'image/png', data: await blobToBase64(input) } }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: spec.geminiRatio, imageSize: '4K' } },
  };
  const data = await api(`/api/gemini/${model.id}`, JSON.stringify(body), 'application/json', signal);
  const part = data.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData);
  if (!part) throw new Error(`이미지가 반환되지 않았습니다 (${data.candidates?.[0]?.finishReason ?? 'unknown'})`);
  return base64ToBlob(part.inlineData.data, part.inlineData.mimeType);
}

export interface TextIssue {
  original: string;
  result: string;
}

export async function verifyTextCall(original: Blob, result: Blob): Promise<TextIssue[]> {
  const body = {
    contents: [
      {
        parts: [
          {
            text:
              'Image A is the original. Image B is an AI-upscaled copy of the same region. Your job is to find characters that B rendered differently from A. ' +
              'Compare the two images glyph by glyph, by SHAPE, not by meaning. Important: image A may itself contain typos, misspellings or nonsense words - ' +
              'transcribe both images literally, exactly as drawn, and never autocorrect either one into a real word (Korean Hangul included: check each jamo/stroke). ' +
              'Report an item only when the same glyph position is visibly a different character in B than in A (changed, missing, added or garbled). ' +
              'If a phrase looks identical in both images, it is not an issue even if it is misspelled. Ignore sharpness, color, and text cut off by the image border. ' +
              'If A is too blurry to read a glyph confidently, do not report it. ' +
              'Return a JSON array; each item has "original" (the phrase exactly as drawn in A) and "result" (the phrase exactly as drawn in B). Return [] when everything matches.',
          },
          { text: 'Image A:' },
          { inlineData: { mimeType: 'image/png', data: await blobToBase64(original) } },
          { text: 'Image B:' },
          { inlineData: { mimeType: 'image/png', data: await blobToBase64(result) } },
        ],
      },
    ],
    generationConfig: {
      // 검수는 재현 가능해야 한다. 원본의 오타를 '고쳐 읽는' 변덕을 줄인다.
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'ARRAY',
        items: { type: 'OBJECT', properties: { original: { type: 'STRING' }, result: { type: 'STRING' } }, required: ['original', 'result'] },
      },
    },
  };
  const data = await api(`/api/gemini/${VERIFY_MODEL}`, JSON.stringify(body), 'application/json');
  const text = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '[]';
  const issues = JSON.parse(text) as TextIssue[];
  return issues.filter((i) => i.original.trim() !== i.result.trim());
}
