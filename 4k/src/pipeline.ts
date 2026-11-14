import { buildPrompt, outputSpec, upscaleCall, verifyTextCall, type Model, type OutputSpec, type TextIssue } from './providers';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Plan {
  cols: number;
  rows: number;
  tiles: Rect[];
  spec: OutputSpec;
  /** 원본 px → 모델 출력 px 예상 배율 */
  scale: number;
  outWidth: number;
  outHeight: number;
}

const OVERLAP = 0.14;
const GRIDS: [number, number][] = [
  [1, 1], [1, 2], [2, 1], [2, 2], [2, 3], [3, 2], [3, 3], [3, 4], [4, 3], [4, 4],
];

function tileSize(total: number, n: number): number {
  return total / (n - (n - 1) * OVERLAP);
}

function gridPlan(model: Model, w: number, h: number, cols: number, rows: number, target: number): Plan {
  const tw = tileSize(w, cols);
  const th = tileSize(h, rows);
  const spec = outputSpec(model, tw / th);
  // 타일을 spec.aspect 캔버스 안에 넣으므로 배율은 더 빡빡한 축이 정한다.
  const scale = Math.min(spec.width / tw, spec.height / th);
  const tiles: Rect[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      tiles.push({
        x: cols === 1 ? 0 : (c * (w - tw)) / (cols - 1),
        y: rows === 1 ? 0 : (r * (h - th)) / (rows - 1),
        w: tw,
        h: th,
      });
    }
  }
  const k = target / Math.max(w, h);
  return { cols, rows, tiles, spec, scale, outWidth: Math.round(w * k), outHeight: Math.round(h * k) };
}

/** 목표 긴 변을 실제 생성 픽셀로 채울 수 있는 가장 작은 타일 격자를 고른다. */
export function makePlan(model: Model, w: number, h: number, target: number): Plan {
  const need = target / Math.max(w, h);
  let fallback: Plan | null = null;
  for (let i = 0; i < GRIDS.length; ) {
    const count = GRIDS[i][0] * GRIDS[i][1];
    let best: Plan | null = null;
    for (; i < GRIDS.length && GRIDS[i][0] * GRIDS[i][1] === count; i++) {
      const p = gridPlan(model, w, h, GRIDS[i][0], GRIDS[i][1], target);
      if (!best || p.scale > best.scale) best = p;
    }
    if (best!.scale >= need * 0.97) return best!;
    fallback = best;
  }
  return fallback!;
}

function canvas(w: number, h: number): [OffscreenCanvas, OffscreenCanvasRenderingContext2D] {
  const c = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  const ctx = c.getContext('2d', { willReadFrequently: false })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [c, ctx];
}

interface Prepared {
  blob: Blob;
  /** 입력 캔버스 안에서 타일이 차지하는 영역(0..1) */
  frac: Rect;
}

/**
 * 타일을 모델이 요구하는 비율의 캔버스 중앙에 놓는다. 남는 여백은 원본의 실제 이웃 픽셀로 채우고,
 * 원본 바깥은 거울 반사로 채운다. 빈 여백을 주면 모델이 테두리를 그리거나 구도를 바꾼다.
 */
async function prepareTile(src: ImageBitmap, t: Rect, aspect: number): Promise<Prepared> {
  let cw = t.w;
  let ch = t.h;
  if (cw / ch < aspect) cw = ch * aspect;
  else ch = cw / aspect;
  const k = Math.min(Math.max(1, 1024 / Math.max(cw, ch)), 4);
  const [c, ctx] = canvas(cw * k, ch * k);
  const ox = ((cw - t.w) / 2 - t.x) * k;
  const oy = ((ch - t.h) / 2 - t.y) * k;
  const W = src.width * k;
  const H = src.height * k;
  for (const my of [-1, 0, 1]) {
    for (const mx of [-1, 0, 1]) {
      const sx = mx === 0 ? 1 : -1;
      const sy = my === 0 ? 1 : -1;
      const tx = mx === 0 ? ox : mx < 0 ? ox : ox + 2 * W;
      const ty = my === 0 ? oy : my < 0 ? oy : oy + 2 * H;
      ctx.setTransform(sx, 0, 0, sy, tx, ty);
      ctx.drawImage(src, 0, 0, W, H);
    }
  }
  const blob = await c.convertToBlob({ type: 'image/png' });
  return {
    blob,
    frac: { x: (cw - t.w) / 2 / cw, y: (ch - t.h) / 2 / ch, w: t.w / cw, h: t.h / ch },
  };
}

/**
 * 생성 모델은 타일마다 색·밝기가 조금씩 달라진다. 저주파(큰 면적의 색)는 원본에서 가져오고
 * 고주파(디테일)만 모델 출력에서 취해 타일 이음새와 색 변화를 없앤다.
 */
function colorLock(tile: OffscreenCanvas, tctx: OffscreenCanvasRenderingContext2D, src: ImageBitmap, t: Rect) {
  const lw = Math.max(8, Math.round(t.w / 12));
  const lh = Math.max(8, Math.round(t.h / 12));
  const [mid, mctx] = canvas(t.w, t.h);
  const [lowO, loctx] = canvas(lw, lh);
  const [lowR, lrctx] = canvas(lw, lh);
  mctx.drawImage(src, t.x, t.y, t.w, t.h, 0, 0, mid.width, mid.height);
  loctx.drawImage(mid, 0, 0, lw, lh);
  mctx.drawImage(tile, 0, 0, mid.width, mid.height);
  lrctx.drawImage(mid, 0, 0, lw, lh);

  const W = tile.width;
  const BAND = 256;
  const [, bctx] = canvas(W, BAND);
  for (let y = 0; y < tile.height; y += BAND) {
    const bh = Math.min(BAND, tile.height - y);
    bctx.drawImage(lowO, 0, -y, W, tile.height);
    const o = bctx.getImageData(0, 0, W, bh).data;
    bctx.drawImage(lowR, 0, -y, W, tile.height);
    const r = bctx.getImageData(0, 0, W, bh).data;
    const img = tctx.getImageData(0, y, W, bh);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] += o[i] - r[i];
      d[i + 1] += o[i + 1] - r[i + 1];
      d[i + 2] += o[i + 2] - r[i + 2];
    }
    tctx.putImageData(img, 0, y);
  }
}

function gray(img: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, w: number, h: number): Float32Array {
  const [, ctx] = canvas(w, h);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  return g;
}

function fitLine(xs: number[], ds: number[]): [number, number] {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const md = ds.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxd = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxd += (xs[i] - mx) * (ds[i] - md);
  }
  const a = n >= 4 && sxx > 0 ? sxd / sxx : 0;
  return [a, md - a * mx];
}

/**
 * 생성 모델은 출력을 몇 픽셀 밀거나 살짝 확대한다. 블록 매칭으로 원본 대비 이동·배율을 추정해
 * 타일을 원본 위치로 되돌린다. 이게 없으면 타일 경계에서 선이 어긋난다.
 * 반환값: 타일 정규 좌표 u → 출력 정규 좌표 (1+a)·u + b (축별).
 */
function estimateAlign(src: ImageBitmap, t: Rect, out: ImageBitmap, f: Rect) {
  const identity = { ax: 0, bx: 0, ay: 0, by: 0 };
  const w = Math.round(Math.min(768, t.w));
  const h = Math.round((w * t.h) / t.w);
  const bs = Math.floor(Math.min(w, h) / 9);
  const R = Math.max(4, Math.round(w * 0.012));
  if (bs < 12) return identity;
  const A = gray(src, t.x, t.y, t.w, t.h, w, h);
  const B = gray(out, f.x * out.width, f.y * out.height, f.w * out.width, f.h * out.height, w, h);
  const ssd = (x0: number, y0: number, dx: number, dy: number) => {
    let sum = 0;
    for (let y = 0; y < bs; y += 2) {
      const ia = (y0 + y) * w + x0;
      const ib = (y0 + y + dy) * w + x0 + dx;
      for (let x = 0; x < bs; x += 2) {
        const d = A[ia + x] - B[ib + x];
        sum += d * d;
      }
    }
    return sum;
  };
  const cxs: number[] = [];
  const cys: number[] = [];
  const dxs: number[] = [];
  const dys: number[] = [];
  const G = 6;
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      const x0 = Math.round(R + ((w - 2 * R - bs) * gx) / (G - 1));
      const y0 = Math.round(R + ((h - 2 * R - bs) * gy) / (G - 1));
      let mean = 0;
      let sq = 0;
      for (let y = 0; y < bs; y += 2) for (let x = 0; x < bs; x += 2) {
        const v = A[(y0 + y) * w + x0 + x];
        mean += v;
        sq += v * v;
      }
      const n = Math.ceil(bs / 2) ** 2;
      if (sq / n - (mean / n) ** 2 < 100) continue; // 무늬 없는 블록은 매칭이 불안정하다
      let best = Infinity;
      let bdx = 0;
      let bdy = 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const v = ssd(x0, y0, dx, dy);
        if (v < best) {
          best = v;
          bdx = dx;
          bdy = dy;
        }
      }
      if (Math.abs(bdx) === R || Math.abs(bdy) === R) continue;
      const sub = (m: number, c: number, p: number) => (m + p - 2 * c > 0 ? (0.5 * (m - p)) / (m + p - 2 * c) : 0);
      cxs.push(x0 + bs / 2);
      cys.push(y0 + bs / 2);
      dxs.push(bdx + sub(ssd(x0, y0, bdx - 1, bdy), best, ssd(x0, y0, bdx + 1, bdy)));
      dys.push(bdy + sub(ssd(x0, y0, bdx, bdy - 1), best, ssd(x0, y0, bdx, bdy + 1)));
    }
  }
  if (cxs.length < 3) return identity;
  let keep = cxs.map((_, i) => i);
  let fx: [number, number] = [0, 0];
  let fy: [number, number] = [0, 0];
  for (let pass = 0; pass < 2; pass++) {
    fx = fitLine(keep.map((i) => cxs[i]), keep.map((i) => dxs[i]));
    fy = fitLine(keep.map((i) => cys[i]), keep.map((i) => dys[i]));
    const inliers = keep.filter((i) => Math.abs(dxs[i] - fx[0] * cxs[i] - fx[1]) < 1.5 && Math.abs(dys[i] - fy[0] * cys[i] - fy[1]) < 1.5);
    if (inliers.length < 3) break;
    keep = inliers;
  }
  if (Math.abs(fx[0]) > 0.03 || Math.abs(fy[0]) > 0.03) return identity;
  return { ax: fx[0], bx: fx[1] / w, ay: fy[0], by: fy[1] / h };
}

/** 모델 출력에서 타일 영역을 꺼내 원본 위치에 맞춰 dw×dh 로 그린다. */
function drawAligned(ctx: OffscreenCanvasRenderingContext2D, src: ImageBitmap, t: Rect, out: ImageBitmap, f: Rect, dw: number, dh: number) {
  const fx = f.x * out.width;
  const fy = f.y * out.height;
  const fw = f.w * out.width;
  const fh = f.h * out.height;
  // 정렬된 샘플 영역이 출력 밖으로 나가면 그 부분이 비므로, 정렬 전 그림을 먼저 깔아 둔다.
  ctx.drawImage(out, fx, fy, fw, fh, 0, 0, dw, dh);
  const al = estimateAlign(src, t, out, f);
  ctx.drawImage(out, fx + al.bx * fw, fy + al.by * fh, (1 + al.ax) * fw, (1 + al.ay) * fh, 0, 0, dw, dh);
}

const SEAM_K = 8;

/** 겹침 띠 안에서 두 그림의 차이가 가장 작은 경로(DP)를 찾는다. 반환: 진행 방향 각 칸의 경계 위치. */
function minSeam(a: Uint8ClampedArray, b: Uint8ClampedArray, across: number, along: number, transposed: boolean): Int32Array {
  const cost = new Float32Array(across * along);
  for (let j = 0; j < along; j++) {
    for (let i = 0; i < across; i++) {
      const p = (transposed ? i * along + j : j * across + i) * 4;
      const d = Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]);
      // 띠 가장자리로 붙지 않도록 중앙을 약하게 선호한다.
      cost[j * across + i] = d * d + Math.abs(i - across / 2) * 0.5;
    }
  }
  const back = new Int8Array(across * along);
  for (let j = 1; j < along; j++) {
    for (let i = 0; i < across; i++) {
      let best = cost[(j - 1) * across + i];
      let step = 0;
      if (i > 0 && cost[(j - 1) * across + i - 1] < best) {
        best = cost[(j - 1) * across + i - 1];
        step = -1;
      }
      if (i < across - 1 && cost[(j - 1) * across + i + 1] < best) {
        best = cost[(j - 1) * across + i + 1];
        step = 1;
      }
      cost[j * across + i] += best;
      back[j * across + i] = step;
    }
  }
  const seam = new Int32Array(along);
  let i = 0;
  for (let x = 1; x < across; x++) if (cost[(along - 1) * across + x] < cost[(along - 1) * across + i]) i = x;
  for (let j = along - 1; j >= 0; j--) {
    seam[j] = i;
    i += back[j * across + i];
  }
  return seam;
}

/**
 * 넓은 그라데이션으로 섞으면 타일마다 다르게 그려진 디테일이 이중으로 비친다.
 * 대신 겹침 띠에서 차이가 가장 작은 경로로 잘라 좁게만 섞는다.
 */
function seamCut(
  tile: OffscreenCanvas,
  tctx: OffscreenCanvasRenderingContext2D,
  fctx: OffscreenCanvasRenderingContext2D,
  dx: number,
  dy: number,
  ovx: number,
  ovy: number,
) {
  if (ovx <= 0 && ovy <= 0) return;
  const dw = tile.width;
  const dh = tile.height;
  const mw = Math.ceil(dw / SEAM_K);
  const mh = Math.ceil(dh / SEAM_K);
  const [mask, mctx] = canvas(mw, mh);
  const img = mctx.createImageData(mw, mh);
  img.data.fill(255);
  const low = (source: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, w: number, h: number) => {
    const [, c] = canvas(w, h);
    c.drawImage(source, sx, sy, sw, sh, 0, 0, w, h);
    return c.getImageData(0, 0, w, h).data;
  };
  if (ovx > 0) {
    const ow = Math.max(2, Math.round(ovx / SEAM_K));
    const seam = minSeam(low(fctx.canvas, dx, dy, ovx, dh, ow, mh), low(tile, 0, 0, ovx, dh, ow, mh), ow, mh, false);
    for (let y = 0; y < mh; y++) for (let x = 0; x < seam[y]; x++) img.data[(y * mw + x) * 4 + 3] = 0;
  }
  if (ovy > 0) {
    const oh = Math.max(2, Math.round(ovy / SEAM_K));
    const seam = minSeam(low(fctx.canvas, dx, dy, dw, ovy, mw, oh), low(tile, 0, 0, dw, ovy, mw, oh), oh, mw, true);
    for (let x = 0; x < mw; x++) for (let y = 0; y < seam[x]; y++) img.data[(y * mw + x) * 4 + 3] = 0;
  }
  mctx.putImageData(img, 0, 0);
  tctx.globalCompositeOperation = 'destination-in';
  tctx.drawImage(mask, 0, 0, dw, dh);
  tctx.globalCompositeOperation = 'source-over';
}

function feather(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number, left: number, top: number, right = 0, bottom = 0) {
  ctx.globalCompositeOperation = 'destination-in';
  const ramp = (x0: number, y0: number, x1: number, y1: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };
  if (left > 0) ramp(0, 0, left, 0);
  if (top > 0) ramp(0, 0, 0, top);
  if (right > 0) ramp(w, 0, w - right, 0);
  if (bottom > 0) ramp(0, h, 0, h - bottom);
  ctx.globalCompositeOperation = 'source-over';
}

export interface RunOptions {
  model: Model;
  target: number;
  colorLock: boolean;
  extraPrompt: string;
  signal: AbortSignal;
  onProgress: (done: number, total: number) => void;
}

const CONCURRENCY = 4;
const RETRIES = 2;

export async function upscale(src: ImageBitmap, opt: RunOptions): Promise<OffscreenCanvas> {
  const plan = makePlan(opt.model, src.width, src.height, opt.target);
  const isTiled = plan.tiles.length > 1;
  const prompt = buildPrompt(isTiled, opt.extraPrompt);
  const outputs: ImageBitmap[] = new Array(plan.tiles.length);
  const fracs: Rect[] = new Array(plan.tiles.length);
  let done = 0;
  let next = 0;
  opt.onProgress(0, plan.tiles.length);

  async function worker() {
    while (next < plan.tiles.length) {
      const i = next++;
      const prepared = await prepareTile(src, plan.tiles[i], plan.spec.aspect);
      fracs[i] = prepared.frac;
      for (let attempt = 0; ; attempt++) {
        try {
          const blob = await upscaleCall(opt.model, plan.spec, prepared.blob, prompt, opt.signal);
          outputs[i] = await createImageBitmap(blob);
          break;
        } catch (e) {
          if (opt.signal.aborted || attempt >= RETRIES) throw e;
        }
      }
      opt.onProgress(++done, plan.tiles.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, plan.tiles.length) }, worker));

  // 실제 출력 해상도 기준의 작업 배율. 목표보다 크면 마지막에 축소한다(축소는 품질 손실이 없다).
  const t0 = plan.tiles[0];
  const work = Math.max((outputs[0].width * fracs[0].w) / t0.w, opt.target / Math.max(src.width, src.height));
  const [full, fctx] = canvas(src.width * work, src.height * work);
  const ovx = plan.cols > 1 ? t0.w * OVERLAP * work : 0;
  const ovy = plan.rows > 1 ? t0.h * OVERLAP * work : 0;

  plan.tiles.forEach((t, i) => {
    const out = outputs[i];
    const f = fracs[i];
    const dx = Math.round(t.x * work);
    const dy = Math.round(t.y * work);
    const dw = Math.round((t.x + t.w) * work) - dx;
    const dh = Math.round((t.y + t.h) * work) - dy;
    const [tile, tctx] = canvas(dw, dh);
    drawAligned(tctx, src, t, out, f, dw, dh);
    out.close();
    if (opt.colorLock) colorLock(tile, tctx, src, t);
    seamCut(tile, tctx, fctx, dx, dy, i % plan.cols > 0 ? Math.min(dw, Math.round(ovx)) : 0, i >= plan.cols ? Math.min(dh, Math.round(ovy)) : 0);
    fctx.drawImage(tile, dx, dy);
  });

  if (full.width === plan.outWidth && full.height === plan.outHeight) return full;
  const [final, ctx] = canvas(plan.outWidth, plan.outHeight);
  ctx.drawImage(full, 0, 0, plan.outWidth, plan.outHeight);
  return final;
}

export interface RegionIssue extends TextIssue {
  region: Rect;
}

/** 글자 검수 구역(0..1 좌표). 구역을 나눠야 작은 글자를 읽을 수 있다. */
export function verifyRegions(src: ImageBitmap): Rect[] {
  const cols = Math.max(1, Math.round(src.width / 500));
  const rows = Math.max(1, Math.round(src.height / 500));
  const w = tileSize(1, cols);
  const h = tileSize(1, rows);
  const regions: Rect[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      regions.push({ x: cols === 1 ? 0 : (c * (1 - w)) / (cols - 1), y: rows === 1 ? 0 : (r * (1 - h)) / (rows - 1), w, h });
    }
  }
  return regions;
}

/** 원본과 결과를 같은 구역으로 잘라 글자가 바뀐 곳을 찾는다. */
export async function verifyText(
  src: ImageBitmap,
  result: OffscreenCanvas,
  regions: Rect[],
  onProgress: (done: number, total: number) => void,
): Promise<RegionIssue[]> {
  let done = 0;
  onProgress(0, regions.length);
  const crop = async (img: ImageBitmap | OffscreenCanvas, g: Rect) => {
    const sw = g.w * img.width;
    const sh = g.h * img.height;
    const k = 1536 / Math.max(sw, sh);
    const [c, ctx] = canvas(sw * k, sh * k);
    ctx.drawImage(img, g.x * img.width, g.y * img.height, sw, sh, 0, 0, c.width, c.height);
    return c.convertToBlob({ type: 'image/png' });
  };
  const found = await Promise.all(
    regions.map(async (region) => {
      const [a, b] = await Promise.all([crop(src, region), crop(result, region)]);
      const issues = await verifyTextCall(a, b);
      onProgress(++done, regions.length);
      return issues.map((i) => ({ ...i, region }));
    }),
  );
  return found.flat();
}

/**
 * 글자가 틀린 구역만 다시 생성해 결과 위에 덧붙인다. 구역이 작을수록 글자당 픽셀이 많아져
 * 모델이 글자를 바꿔 쓸 확률이 낮아진다. 검수 모델이 읽은 문구를 프롬프트로 넘기지 않는다:
 * 검수가 원본을 잘못 읽었을 때 멀쩡한 글자를 바꾸게 만들기 때문이다.
 * 반환값은 덧붙이기 전 상태로 되돌리는 함수다.
 */
export async function repairRegion(
  src: ImageBitmap,
  result: OffscreenCanvas,
  region: Rect,
  opt: Pick<RunOptions, 'model' | 'colorLock' | 'extraPrompt' | 'signal'>,
): Promise<() => void> {
  const t: Rect = { x: region.x * src.width, y: region.y * src.height, w: region.w * src.width, h: region.h * src.height };
  const spec = outputSpec(opt.model, t.w / t.h);
  const prepared = await prepareTile(src, t, spec.aspect);
  const prompt = buildPrompt(true, opt.extraPrompt);
  const out = await createImageBitmap(await upscaleCall(opt.model, spec, prepared.blob, prompt, opt.signal));
  const f = prepared.frac;
  const dx = Math.round(region.x * result.width);
  const dy = Math.round(region.y * result.height);
  const dw = Math.round(region.w * result.width);
  const dh = Math.round(region.h * result.height);
  const [tile, tctx] = canvas(dw, dh);
  drawAligned(tctx, src, t, out, f, dw, dh);
  out.close();
  if (opt.colorLock) colorLock(tile, tctx, src, t);
  // 이미지 바깥 테두리는 덮어쓸 이웃이 없으므로 페더링하지 않는다.
  const m = Math.round(Math.min(dw, dh) * 0.05);
  feather(tctx, dw, dh, dx > 0 ? m : 0, dy > 0 ? m : 0, dx + dw < result.width ? m : 0, dy + dh < result.height ? m : 0);
  const rctx = result.getContext('2d') as OffscreenCanvasRenderingContext2D;
  const [before, bctx] = canvas(dw, dh);
  bctx.drawImage(result, dx, dy, dw, dh, 0, 0, dw, dh);
  rctx.drawImage(tile, dx, dy);
  return () => rctx.drawImage(before, dx, dy);
}
