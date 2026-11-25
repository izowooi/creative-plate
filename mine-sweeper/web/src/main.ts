import "./style.css";
import { STAGES, type Stage } from "../../engine/stages";
import { sfx, syncMusic } from "./audio";
import { CHAPTER, FIGURES, TIPS, figureById } from "./content";
import { openCoop } from "./coop";
import { button, h, toast } from "./dom";
import { mountFx } from "./fx";
import { GameView, localDriver, type Outcome } from "./game";
import { clearedCount, formatTime, isUnlocked, persist, recordClear, save, totalStars } from "./store";

const app = document.getElementById("app")!;
let leave: (() => void) | null = null;

/** 화면을 바꾼다. cleanup 은 이 화면을 떠날 때 한 번 불린다. */
export function show(screen: HTMLElement, cleanup: (() => void) | null = null): void {
  leave?.();
  leave = cleanup;
  app.replaceChildren(screen);
}

const tap = (fn: () => void) => () => {
  sfx.tap();
  syncMusic();
  fn();
};

function soundToggles(): HTMLElement {
  const sound = button(save.sound ? "🔔" : "🔕", "icon-btn", () => {
    save.sound = !save.sound;
    persist();
    sound.textContent = save.sound ? "🔔" : "🔕";
    sfx.tap();
  });
  const music = button("♪", save.music ? "icon-btn" : "icon-btn muted", () => {
    save.music = !save.music;
    persist();
    music.classList.toggle("muted", !save.music);
    syncMusic();
  });
  sound.setAttribute("aria-label", "효과음");
  music.setAttribute("aria-label", "배경 음악");
  return h("div", { class: "toggles" }, sound, music);
}

export function showTitle(): void {
  const screen = h(
    "section",
    { class: "screen title" },
    soundToggles(),
    h("div", { class: "logo" }, h("small", {}, "K-지뢰찾기"), h("h1", {}, "위인을", h("br"), "찾아라!"), h("p", {}, CHAPTER.lead)),
    h("img", { class: "mascot", src: "/art/dokkaebi.webp", alt: "도깨비" }),
    h(
      "nav",
      { class: "menu" },
      button(clearedCount() ? "이어서 하기" : "모험 시작", "btn primary", tap(showMap)),
      button("함께하기 (최대 4인)", "btn", tap(() => openCoop(null))),
      button(`위인 도감  ${clearedCount()} / ${STAGES.length}`, "btn ghost", tap(showCollection)),
    ),
  );
  show(screen);
}

const NODE_POS = [
  [28, 91],
  [66, 81],
  [34, 70],
  [68, 59],
  [32, 48],
  [66, 37],
  [36, 26],
  [62, 15],
];

function starRow(count: number): HTMLElement {
  return h("div", { class: "stars" }, ...[0, 1, 2].map((k) => h("span", { class: k < count ? "star on" : "star" }, "★")));
}

export function showMap(): void {
  const path = h("div", { class: "map-inner" });
  const points = NODE_POS.map(([x, y]) => `${x},${y}`).join(" ");
  path.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points}" /></svg>`;
  const current = STAGES.findIndex((s, i) => isUnlocked(i) && !save.records[s.id]);
  let focus: HTMLElement | null = null;
  STAGES.forEach((stage, index) => {
    const record = save.records[stage.id];
    const open = isUnlocked(index);
    const figure = figureById(stage.id);
    const node = h(
      "button",
      { class: `node ${record ? "done" : open ? "open" : "locked"}${index === current ? " current" : ""}`, style: `left:${NODE_POS[index][0]}%;top:${NODE_POS[index][1]}%` },
      h("span", { class: "medal" }, h("img", { src: `/art/${stage.id}${record ? "" : "_sil"}_t.webp`, alt: "" }), !open && h("i", { class: "lock" }, "🔒")),
      h("span", { class: "node-name" }, record ? figure.name : `${index + 1}. ???`),
      record ? starRow(record.stars) : h("span", { class: "node-size" }, `${stage.w}×${stage.h}`),
    );
    node.addEventListener("click", () => {
      if (!open) return toast("앞의 초상을 먼저 되찾아 주세요");
      tap(() => startSolo(index))();
    });
    if (index === current) {
      node.append(h("img", { class: "guide-mascot", src: "/art/dokkaebi.webp", alt: "" }));
      focus = node;
    }
    path.append(node);
  });
  path.append(h("div", { class: "next-chapter" }, "제2장 · 준비 중"));
  const scroller = h("div", { class: "map-scroll" }, path);
  const screen = h(
    "section",
    { class: "screen map" },
    h(
      "header",
      { class: "bar" },
      button("←", "icon-btn", tap(showTitle)),
      h("div", { class: "bar-title" }, h("small", {}, `제${CHAPTER.no}장`), h("b", {}, CHAPTER.name)),
      button(`📖 ${clearedCount()}/${STAGES.length}`, "pill", tap(showCollection)),
    ),
    scroller,
    h("div", { class: "map-foot" }, `★ ${totalStars()} / ${STAGES.length * 3}`),
  );
  show(screen);
  requestAnimationFrame(() => (focus ?? path.lastElementChild)?.scrollIntoView({ block: "center" }));
}

function startSolo(index: number): void {
  const stage: Stage = STAGES[index];
  let firstClear = false;
  const view = new GameView({
    stage,
    stageNo: index + 1,
    onExit: showMap,
    onEnd: (outcome: Outcome) => {
      if (outcome.won) firstClear = recordClear(stage.id, outcome.stars, outcome.ms);
    },
    resultActions: (outcome) => {
      const next = STAGES[index + 1];
      const actions: HTMLElement[] = [];
      if (outcome.won && next) actions.push(button("다음 초상 찾기", "btn primary", tap(() => startSolo(index + 1))));
      if (outcome.won && !next) actions.push(button("도감 보기", "btn primary", tap(showCollection)));
      actions.push(button(outcome.won ? (outcome.stars < 3 ? "별 셋에 도전" : "한 번 더") : "다시 도전", outcome.won ? "btn" : "btn primary", tap(() => startSolo(index))));
      actions.push(button("지도로", "btn ghost", tap(showMap)));
      if (outcome.won && firstClear) toast(`도감에 ${figureById(stage.id).name} 추가!`);
      return actions;
    },
  });
  view.driver = localDriver(stage, (e) => view.apply(e));
  show(view.el, () => view.destroy());
}

export function showCollection(): void {
  const grid = h("div", { class: "cards" });
  STAGES.forEach((stage, index) => {
    const record = save.records[stage.id];
    const figure = FIGURES[index];
    const card = h(
      "button",
      { class: record ? `card got s${record.stars}` : "card" },
      h("span", { class: "card-art" }, h("img", { src: `/art/${stage.id}${record ? "" : "_sil"}_t.webp`, alt: "", loading: "lazy" })),
      h("b", {}, record ? figure.name : "???"),
      record ? starRow(record.stars) : h("small", {}, figure.riddle),
    );
    card.addEventListener("click", () => {
      if (!record) return toast(isUnlocked(index) ? "지도에서 초상을 되찾아 주세요" : "아직 만날 수 없는 위인이에요");
      tap(() => showDetail(index))();
    });
    grid.append(card);
  });
  const done = clearedCount();
  const screen = h(
    "section",
    { class: "screen collection" },
    h("header", { class: "bar" }, button("←", "icon-btn", tap(showTitle)), h("div", { class: "bar-title" }, h("small", {}, "위인 도감"), h("b", {}, `${done} / ${STAGES.length} 명`)), button("지도", "pill", tap(showMap))),
    h("div", { class: "progress" }, h("i", { style: `width:${(done / STAGES.length) * 100}%` })),
    h("p", { class: "hint-line" }, "목숨을 잃지 않고 길잡이 없이 끝내면 금빛 액자를 받아요."),
    grid,
  );
  show(screen);
}

function showDetail(index: number): void {
  const stage = STAGES[index];
  const figure = FIGURES[index];
  const record = save.records[stage.id]!;
  const close = () => modal.remove();
  const modal = h(
    "div",
    { class: "modal" },
    h(
      "div",
      { class: `detail s${record.stars}` },
      h("img", { src: `/art/${stage.id}.webp`, alt: figure.name }),
      h(
        "div",
        { class: "detail-body" },
        h("h2", { class: "brush" }, figure.name, h("small", {}, figure.hanja)),
        h("div", { class: "years" }, `${figure.years} · ${figure.title}`),
        starRow(record.stars),
        h("div", { class: "result-meta" }, `최고 기록 ${formatTime(record.bestMs)} · ${record.clears}번 되찾음`),
        h("p", { class: "summary" }, figure.summary),
        h("ul", { class: "feats" }, ...figure.feats.map((f) => h("li", {}, f))),
        h("blockquote", {}, `“${figure.quote}”`, h("cite", {}, figure.quoteNote)),
        h("div", { class: "actions" }, button("다시 도전", "btn primary", tap(() => (close(), startSolo(index)))), button("닫기", "btn ghost", tap(close))),
      ),
    ),
  );
  modal.addEventListener("click", (e) => e.target === modal && close());
  document.body.append(modal);
}

// ── 로딩: 게임에 쓰는 그림과 글꼴을 미리 받아 두고 나서 타이틀을 연다 ──
async function boot(): Promise<void> {
  mountFx();
  const fill = document.getElementById("load-fill")!;
  const tip = document.getElementById("load-tip")!;
  tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  const tipTimer = setInterval(() => (tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)]), 2200);
  const images = ["title", "map", "dokkaebi", ...STAGES.flatMap((s) => [s.id, `${s.id}_sil`, `${s.id}_t`, `${s.id}_sil_t`])].map((name) => `/art/${name}.webp`);
  let done = 0;
  const total = images.length + 1;
  const step = () => (fill.style.width = `${Math.round((++done / total) * 100)}%`);
  const loadImage = (src: string) =>
    new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = img.onerror = () => (step(), resolve());
      img.src = src;
    });
  const fonts = Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 4000))]).then(step);
  await Promise.all([...images.map(loadImage), fonts, new Promise((r) => setTimeout(r, 700))]);
  clearInterval(tipTimer);
  const room = new URLSearchParams(location.search).get("room");
  if (room) openCoop(room.toUpperCase());
  else showTitle();
  const loading = document.getElementById("loading")!;
  loading.classList.add("done");
  setTimeout(() => loading.remove(), 600);
}

void boot();
