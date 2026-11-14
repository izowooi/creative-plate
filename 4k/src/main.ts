import './style.css';
import { MODELS, checkAccess, setAccessCode, type Model } from './providers';
import { makePlan, repairRegion, upscale, verifyRegions, verifyText, type RegionIssue } from './pipeline';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const TARGETS = [
  { px: 3840, label: '4K', sub: '3840px' },
  { px: 5760, label: '6K', sub: '5760px' },
  { px: 7680, label: '8K', sub: '7680px' },
];
const CODE_KEY = 'upscale4k.code';

let source: ImageBitmap | null = null;
let sourceName = 'image';
let sourceUrl = '';
let result: OffscreenCanvas | null = null;
let resultUrl = '';
let model: Model = MODELS[0];
let target = TARGETS[0].px;
let running: AbortController | null = null;

// ---------- 접근 코드 ----------
async function enter(code: string): Promise<boolean> {
  if (!code || !(await checkAccess(code))) return false;
  setAccessCode(code);
  try {
    localStorage.setItem(CODE_KEY, code);
  } catch {
    /* 사생활 보호 모드에서는 저장 없이 진행 */
  }
  $('gate').hidden = true;
  $('app').hidden = false;
  return true;
}

async function boot() {
  let saved = '';
  try {
    saved = localStorage.getItem(CODE_KEY) ?? '';
  } catch {
    /* noop */
  }
  if (await enter(saved)) return;
  $('gate').hidden = false;
  $<HTMLFormElement>('gate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = await enter($<HTMLInputElement>('gate-input').value.trim());
    $('gate-error').textContent = ok ? '' : '코드가 올바르지 않습니다.';
  });
}

// ---------- 옵션 ----------
function renderOptions() {
  $('targets').replaceChildren(
    ...TARGETS.map((t) => {
      const b = document.createElement('button');
      b.innerHTML = `<b>${t.label}</b><span>${t.sub}</span>`;
      b.className = t.px === target ? 'on' : '';
      b.onclick = () => {
        target = t.px;
        renderOptions();
      };
      return b;
    }),
  );
  $('models').replaceChildren(
    ...MODELS.map((m) => {
      const b = document.createElement('button');
      b.innerHTML = `<b>${m.label}</b><span>${m.note}</span>`;
      b.className = m.id === model.id ? 'on' : '';
      b.onclick = () => {
        model = m;
        renderOptions();
      };
      return b;
    }),
  );
  if (!source) {
    $('plan').textContent = '';
    return;
  }
  const plan = makePlan(model, source.width, source.height, target);
  const n = plan.tiles.length;
  $('plan').textContent =
    `${source.width}×${source.height} → ${plan.outWidth}×${plan.outHeight} ` +
    `(${(Math.max(plan.outWidth, plan.outHeight) / Math.max(source.width, source.height)).toFixed(1)}배) · ` +
    (n === 1 ? '단일 패스' : `${plan.cols}×${plan.rows} 타일 ${n}장을 생성해 합성`);
}

// ---------- 입력 ----------
async function loadFile(file: Blob, name: string) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    setStatus('이미지를 열 수 없습니다.', true);
    return;
  }
  source?.close();
  source = bitmap;
  sourceName = name.replace(/\.[^.]+$/, '') || 'image';
  URL.revokeObjectURL(sourceUrl);
  sourceUrl = URL.createObjectURL(file);
  clearResult();
  $('src-info').textContent = `${name} · ${bitmap.width}×${bitmap.height}`;
  $<HTMLButtonElement>('run').disabled = false;
  setStatus('');
  renderOptions();
  showViewer(true);
}

function clearResult() {
  result = null;
  URL.revokeObjectURL(resultUrl);
  resultUrl = '';
  $('result-panel').hidden = true;
  $('issues').replaceChildren();
  $('marks').replaceChildren();
}

function setStatus(text: string, isError = false) {
  $('status').textContent = text;
  $('status').classList.toggle('err', isError);
}

function setProgress(done: number, total: number) {
  $('progress').hidden = false;
  // 생성 호출은 중간 진행률이 없으므로 시작 직후에도 조금 채워 멈춘 것처럼 보이지 않게 한다.
  $('bar').style.width = `${Math.max(4, (done / total) * 100)}%`;
}

// ---------- 실행 ----------
async function run() {
  if (!source) return;
  if (running) {
    running.abort();
    return;
  }
  running = new AbortController();
  clearResult();
  showViewer();
  const runBtn = $<HTMLButtonElement>('run');
  runBtn.textContent = '취소';
  const started = performance.now();
  const timer = setInterval(() => {
    const s = Math.round((performance.now() - started) / 1000);
    $('status').textContent = $('status').textContent!.replace(/ · \d+초$/, '') + ` · ${s}초`;
  }, 1000);
  try {
    result = await upscale(source, {
      model,
      target,
      colorLock: $<HTMLInputElement>('color-lock').checked,
      extraPrompt: $<HTMLTextAreaElement>('extra').value,
      signal: running.signal,
      onProgress: (done, total) => {
        setProgress(done, total);
        setStatus(total === 1 ? `${model.label} 생성 중` : `타일 ${done}/${total} 생성 중`);
      },
    });
    setStatus('결과 인코딩 중');
    $('label-result').textContent = `${model.label} · ${result.width}×${result.height}`;
    await publishResult();
    clearInterval(timer);
    const secs = Math.round((performance.now() - started) / 1000);
    setStatus(`완료 · ${result.width}×${result.height} · ${secs}초`);
    $('result-panel').hidden = false;
    if ($<HTMLInputElement>('auto-verify').checked) void runVerify();
  } catch (e) {
    setStatus(running.signal.aborted ? '취소했습니다.' : `실패: ${(e as Error).message}`, !running.signal.aborted);
  } finally {
    clearInterval(timer);
    running = null;
    runBtn.textContent = '업스케일 시작';
    $('progress').hidden = true;
  }
}

const REPAIR_ROUNDS = 2;

async function publishResult() {
  if (!result) return;
  const blob = await result.convertToBlob({ type: 'image/png' });
  URL.revokeObjectURL(resultUrl);
  resultUrl = URL.createObjectURL(blob);
  showViewer();
}

/** 글자 검수 후, 틀린 구역만 다시 생성해 교정하고 그 구역을 재검수한다. */
async function runVerify() {
  if (!source || !result) return;
  const checked = result;
  const src = source;
  const usedModel = model;
  const btn = $<HTMLButtonElement>('verify');
  btn.disabled = true;
  $('marks').replaceChildren();
  const box = $('issues');
  const signal = new AbortController().signal;
  try {
    let issues = await verifyText(src, checked, verifyRegions(src), (d, t) => (box.textContent = `글자 검수 중… ${d}/${t}`));
    for (let round = 1; issues.length && round <= REPAIR_ROUNDS; round++) {
      const regions = [...new Set(issues.map((i) => i.region))];
      box.textContent = `바뀐 글자 ${issues.length}건 발견 — 해당 구역 ${regions.length}곳 자동 교정 중… (${round}/${REPAIR_ROUNDS})`;
      // 겹치는 구역의 되돌리기가 서로를 덮지 않도록 한 구역씩 처리한다.
      for (const region of regions) {
        const before = issues.filter((i) => i.region === region);
        const undo = await repairRegion(src, checked, region, {
          model: usedModel,
          colorLock: $<HTMLInputElement>('color-lock').checked,
          extraPrompt: $<HTMLTextAreaElement>('extra').value,
          signal,
        });
        const after = await verifyText(src, checked, [region], () => {});
        if (checked !== result) return;
        if (after.length >= before.length) undo();
        else issues = issues.filter((i) => i.region !== region).concat(after);
      }
      await publishResult();
    }
    if (checked !== result) return;
    renderIssues(issues);
  } catch (e) {
    box.textContent = `검수 실패: ${(e as Error).message}`;
  } finally {
    btn.disabled = false;
  }
}

function renderIssues(issues: RegionIssue[]) {
  const box = $('issues');
  if (!issues.length) {
    box.innerHTML = '<span class="ok">✓ 글자 검수 통과 — 원본과 다른 글자를 찾지 못했습니다.</span>';
    return;
  }
  const seen = new Set<string>();
  issues = issues.filter((i) => !seen.has(`${i.original}→${i.result}`) && seen.add(`${i.original}→${i.result}`));
  const head = document.createElement('span');
  head.textContent = `⚠ 자동 교정 후에도 원본과 다른 글자 ${issues.length}건 — 눌러서 확인하고, 다른 모델로 다시 시도해 보세요.`;
  box.replaceChildren(
    head,
    ...issues.map((issue) => {
      const el = document.createElement('div');
      el.className = 'issue';
      const a = document.createElement('s');
      a.textContent = `원본: ${issue.original}`;
      const b = document.createElement('b');
      b.textContent = `결과: ${issue.result}`;
      el.append(a, b);
      el.onclick = () => focusRegion(issue);
      return el;
    }),
  );
}

async function download(type: 'image/png' | 'image/jpeg') {
  if (!result) return;
  const blob = await result.convertToBlob({ type, quality: 0.95 });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${sourceName}_${Math.max(result.width, result.height)}px.${type === 'image/png' ? 'png' : 'jpg'}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

// ---------- 비교 뷰어 ----------
// 좌표계: stage 는 결과 해상도(없으면 원본 해상도) 픽셀 단위이고 view 로 화면에 배치한다.
const view = { scale: 1, x: 0, y: 0, split: 0.5 };
let stageW = 1;
let stageH = 1;

function showViewer(refit = false) {
  if (!source) return;
  const prevW = stageW;
  stageW = result?.width ?? source.width;
  stageH = result?.height ?? source.height;
  $<HTMLImageElement>('img-original').src = sourceUrl;
  const res = $<HTMLImageElement>('img-result');
  res.hidden = !resultUrl;
  if (resultUrl) res.src = resultUrl;
  for (const id of ['stage', 'zoombar']) $(id).hidden = false;
  $('empty').hidden = true;
  $('divider').hidden = $('labels').hidden = !resultUrl;
  const stage = $('stage');
  stage.style.width = `${stageW}px`;
  stage.style.height = `${stageH}px`;
  if (!refit && prevW !== 1) {
    // 결과가 들어와 stage 해상도가 바뀌어도 화면에 보이던 위치를 유지한다.
    view.scale *= prevW / stageW;
    applyView();
  } else {
    fit();
  }
}

function fit() {
  const r = $('viewer').getBoundingClientRect();
  view.scale = Math.min((r.width - 32) / stageW, (r.height - 32) / stageH);
  view.x = (r.width - stageW * view.scale) / 2;
  view.y = (r.height - stageH * view.scale) / 2;
  applyView();
}

function zoomAt(scale: number, cx: number, cy: number) {
  const s = Math.min(8, Math.max(0.02, scale));
  view.x = cx - ((cx - view.x) / view.scale) * s;
  view.y = cy - ((cy - view.y) / view.scale) * s;
  view.scale = s;
  applyView();
}

function applyView() {
  const r = $('viewer').getBoundingClientRect();
  $('stage').style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  const splitX = r.width * view.split;
  $('divider').style.left = `${splitX}px`;
  // 원본은 구분선 왼쪽에만 보인다.
  const cut = Math.min(stageW, Math.max(0, (splitX - view.x) / view.scale));
  $('img-original').style.clipPath = resultUrl ? `inset(0 ${stageW - cut}px 0 0)` : 'none';
  $('img-original').style.imageRendering = view.scale * (stageW / (source?.width ?? stageW)) > 3 ? 'pixelated' : 'auto';
  $('zoom-info').textContent = `${Math.round(view.scale * 100)}%`;
}

function focusRegion(issue: RegionIssue) {
  const g = issue.region;
  const r = $('viewer').getBoundingClientRect();
  view.scale = Math.min(r.width / (g.w * stageW), r.height / (g.h * stageH)) * 0.95;
  view.x = r.width / 2 - (g.x + g.w / 2) * stageW * view.scale;
  view.y = r.height / 2 - (g.y + g.h / 2) * stageH * view.scale;
  const mark = document.createElement('div');
  mark.className = 'mark';
  mark.style.cssText = `left:${g.x * 100}%;top:${g.y * 100}%;width:${g.w * 100}%;height:${g.h * 100}%`;
  $('marks').replaceChildren(mark);
  applyView();
}

function bindViewer() {
  const viewer = $('viewer');
  let drag: { kind: 'pan' | 'split'; x: number; y: number } | null = null;

  viewer.addEventListener('wheel', (e) => {
    if (!source) return;
    e.preventDefault();
    const r = viewer.getBoundingClientRect();
    zoomAt(view.scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  viewer.addEventListener('pointerdown', (e) => {
    if (!source || (e.target as HTMLElement).closest('.zoombar')) return;
    drag = { kind: (e.target as HTMLElement).closest('.divider') ? 'split' : 'pan', x: e.clientX, y: e.clientY };
    viewer.setPointerCapture(e.pointerId);
    viewer.classList.toggle('panning', drag.kind === 'pan');
  });
  viewer.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.kind === 'split') {
      const r = viewer.getBoundingClientRect();
      view.split = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    } else {
      view.x += e.clientX - drag.x;
      view.y += e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
    applyView();
  });
  const end = () => {
    drag = null;
    viewer.classList.remove('panning');
  };
  viewer.addEventListener('pointerup', end);
  viewer.addEventListener('pointercancel', end);

  $('zoombar').addEventListener('click', (e) => {
    const z = (e.target as HTMLElement).dataset.zoom;
    if (z === 'fit') fit();
    if (z === '1') {
      const r = viewer.getBoundingClientRect();
      zoomAt(1, r.width / 2, r.height / 2);
    }
  });
  new ResizeObserver(() => source && applyView()).observe(viewer);
}

// ---------- 이벤트 ----------
function bind() {
  const drop = $('drop');
  $<HTMLInputElement>('file').addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) void loadFile(f, f.name);
  });
  for (const ev of ['dragenter', 'dragover']) {
    document.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add('over');
    });
  }
  document.addEventListener('dragleave', () => drop.classList.remove('over'));
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    const f = (e as DragEvent).dataTransfer?.files?.[0];
    if (f) void loadFile(f, f.name);
  });
  document.addEventListener('paste', (e) => {
    const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
    if (f) void loadFile(f, f.name || 'pasted.png');
  });
  $('run').addEventListener('click', () => void run());
  $('verify').addEventListener('click', () => void runVerify());
  $('dl-png').addEventListener('click', () => void download('image/png'));
  $('dl-jpg').addEventListener('click', () => void download('image/jpeg'));
}

renderOptions();
bind();
bindViewer();
void boot();
