import "./style.css";
import { CHAPTER_ITEMS, ROUNDS, STAGES, type Stage } from "../../engine/stages";
import { sfx, syncMusic } from "./audio";
import { CHAPTERS, FIGURES, LEAD, TIPS, figureById } from "./content";
import { openCoop } from "./coop";
import { button, h, toast } from "./dom";
import { mountFx } from "./fx";
import { GameView, localDriver, sealRow, showHelp, storyBlock, type Outcome } from "./game";
import { dailyDone, dailyStreak, formatTime, foundItems, isUnlocked, kstDate, persist, recordClear, recordDaily, save, seals, totalSeals, totalStars } from "./store";

const app = document.getElementById("app")!;
let leave: (() => void) | null = null;
let mapChapter = 0;
const ITEM_COUNT = CHAPTER_ITEMS.flat().length;
const DAILY_NEEDS = 3;
const QUIZ_LENGTH = 10;
/** 찾은 그림 수에 따라 붙는 칭호 */
const RANKS: [number, string][] = [
  [0, "새내기 길손"],
  [4, "꼬마 탐험가"],
  [12, "그림 사냥꾼"],
  [24, "역사 길잡이"],
  [44, "문화 지킴이"],
  [66, "겨레의 이야기꾼"],
  [88, "우리 문화 박사"],
];
const rank = (): string => [...RANKS].reverse().find(([need]) => foundItems().length >= need)![1];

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

export const thumb = (item: string): string => `/art/${item}${seals(item) ? "" : "_sil"}_t.webp`;
const chapterOf = (item: string): number => CHAPTER_ITEMS.findIndex((items) => items.includes(item));
/** 장 안에서 몇 번째 그림인지(1부터) */
export const itemNo = (item: string): number => CHAPTER_ITEMS[chapterOf(item)].indexOf(item) + 1;
const stageIndex = (item: string, round: number): number => STAGES.findIndex((s) => s.item === item && s.round === round);
/** 이 그림에서 다음에 할 판: 아직 안 깬 첫 판, 다 깼으면 -1 */
export const nextRound = (item: string): number => [0, 1, 2].find((r) => !save.records[`${item}-${r + 1}`]) ?? -1;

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
  // 앞의 세 장에서 한 장씩: 가장 최근에 되찾은 그림, 없으면 첫 그림의 실루엣
  const fan = h("div", { class: "fan" }, ...CHAPTER_ITEMS.slice(0, 3).map((items) => h("img", { src: thumb([...items].reverse().find((item) => seals(item)) ?? items[0]), alt: "" })));
  const streak = dailyStreak();
  const daily = button(dailyDone() ? `📅 오늘의 판 ✓${streak > 1 ? ` 🔥${streak}` : ""}` : totalSeals() < DAILY_NEEDS ? "📅 오늘의 판 🔒" : `📅 오늘의 판${streak ? ` 🔥${streak}` : ""}`, dailyDone() ? "btn done" : "btn", tap(startDaily));
  const screen = h(
    "section",
    { class: "screen title" },
    soundToggles(),
    h("div", { class: "logo" }, h("small", {}, "K-지뢰찾기"), h("h1", {}, "위인을", h("br"), "찾아라!"), h("p", {}, LEAD), h("span", { class: "rank" }, `🏅 ${rank()}`)),
    fan,
    h(
      "nav",
      { class: "menu" },
      button(totalSeals() ? "이어서 하기" : "모험 시작", "btn primary", tap(() => showMap())),
      h("div", { class: "menu-row" }, daily, button("🎲 자유 판", "btn", tap(showFree))),
      h("div", { class: "menu-row" }, button("❓ 그림 퀴즈", "btn", tap(startQuiz)), button("👥 함께하기", "btn", tap(() => openCoop(null)))),
      button(`📖 도감 ${foundItems().length}/${ITEM_COUNT}`, "btn slim", tap(showCollection)),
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

export function showMap(chapter: number = mapChapter): void {
  mapChapter = chapter;
  const items = CHAPTER_ITEMS[chapter];
  const path = h("div", { class: "map-inner" });
  const points = NODE_POS.map(([x, y]) => `${x},${y}`).join(" ");
  // 가로 화면에서는 길이 왼쪽에서 오른쪽으로 흐른다(세로 화면의 아래→위를 눕힌 것)
  const sideways = NODE_POS.map(([x, y]) => `${100 - y},${x}`).join(" ");
  path.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline class="tall" points="${points}" /><polyline class="wide" points="${sideways}" /></svg>`;
  const current = items.find((item) => isUnlocked(stageIndex(item, 0)) && nextRound(item) >= 0);
  let focus: HTMLElement | null = null;
  items.forEach((item, k) => {
    const count = seals(item);
    const open = isUnlocked(stageIndex(item, 0));
    const round = nextRound(item);
    const stage = STAGES[stageIndex(item, Math.max(round, 0))];
    const node = h(
      "button",
      { class: `node ${count >= ROUNDS ? "done" : open ? "open" : "locked"}${item === current ? " current" : ""}`, style: `--x:${NODE_POS[k][0]};--y:${NODE_POS[k][1]}` },
      h("span", { class: "medal" }, h("img", { src: thumb(item), alt: "" }), !open && h("i", { class: "lock" }, "🔒")),
      h("span", { class: "node-name" }, count ? figureById(item).name : `${k + 1}. ???`),
      open ? sealRow(count) : h("span", { class: "node-size" }, `${stage.w}×${stage.h}`),
    );
    node.addEventListener("click", () => {
      if (!open) return toast(`앞의 ${CHAPTERS[chapter].noun}부터 도장 셋을 모아 주세요`);
      tap(() => (round >= 0 ? startSolo(stageIndex(item, round)) : showDetail(item)))();
    });
    if (item === current) {
      node.append(h("span", { class: "here" }, count ? `${count + 1}번째 판!` : "여기!"));
      focus = node;
    }
    path.append(node);
  });
  const tabs = h(
    "div",
    { class: "tabs" },
    ...CHAPTERS.map((c, k) => button(`${c.icon} ${c.short} ${CHAPTER_ITEMS[k].filter((item) => seals(item)).length}/${CHAPTER_ITEMS[k].length}`, k === chapter ? "tab on" : "tab", tap(() => showMap(k)))),
  );
  requestAnimationFrame(() => tabs.children[chapter].scrollIntoView({ block: "nearest", inline: "center" }));
  const scroller = h("div", { class: "map-scroll" }, path);
  const screen = h(
    "section",
    { class: "screen map" },
    h(
      "header",
      { class: "bar" },
      button("←", "icon-btn", tap(showTitle)),
      h("div", { class: "bar-title" }, h("small", {}, `제${chapter + 1}장`), h("b", {}, CHAPTERS[chapter].name)),
      button(`📖 ${foundItems().length}/${ITEM_COUNT}`, "pill", tap(showCollection)),
    ),
    tabs,
    scroller,
    h("div", { class: "map-foot" }, h("i", { class: "seal on" }), ` 도장 ${totalSeals()} / ${STAGES.length}  ·  ★ ${totalStars()}`),
  );
  show(screen);
  requestAnimationFrame(() => (focus ?? path.lastElementChild)?.scrollIntoView({ block: "center", inline: "center" }));
}

function startSolo(index: number): void {
  const stage: Stage = STAGES[index];
  const noun = CHAPTERS[stage.chapter].noun;
  const view = new GameView({
    stage,
    stageNo: itemNo(stage.item),
    onExit: () => showMap(stage.chapter),
    onEnd: (outcome: Outcome) => {
      if (outcome.won && recordClear(stage.id, outcome.stars, outcome.ms) && stage.round === 0) toast(`도감에 ${figureById(stage.item).name} 추가!`);
    },
    resultActions: (outcome) => {
      const next = STAGES[index + 1]?.chapter === stage.chapter ? STAGES[index + 1] : null;
      const actions: HTMLElement[] = [];
      if (outcome.won && next) actions.push(button(next.item === stage.item ? `다음 판 (${next.round + 1}/${ROUNDS})` : `다음 ${noun} 찾기`, "btn primary", tap(() => startSolo(index + 1))));
      if (outcome.won && !next) actions.push(button("도감 보기", "btn primary", tap(showCollection)));
      actions.push(button(outcome.won ? (outcome.stars < 3 ? "별 셋에 도전" : "한 번 더") : "다시 도전", outcome.won ? "btn" : "btn primary", tap(() => startSolo(index))));
      actions.push(button("지도로", "btn ghost", tap(() => showMap(stage.chapter))));
      return actions;
    },
  });
  view.driver = localDriver(stage, (e) => view.apply(e));
  show(view.el, () => view.destroy());
}

/** 날짜 문자열에서 뽑은 씨앗. 같은 날에는 누구나 같은 판을 받는다. */
function seedOf(text: string): number {
  let hash = 2166136261;
  for (const ch of text) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return hash | 0;
}

/** 오늘의 판: 하루에 하나, 날마다 이어서 깨면 연속 기록이 쌓인다. 배경은 이미 찾은 그림 가운데 하나. */
function startDaily(): void {
  if (totalSeals() < DAILY_NEEDS) return toast(`모험에서 도장 ${DAILY_NEEDS}개를 모으면 열려요 (${totalSeals()}/${DAILY_NEEDS})`);
  const date = kstDate();
  const seed = seedOf(date);
  const found = foundItems();
  const item = found[Math.abs(seed) % found.length];
  const stage: Stage = { id: "daily", item, round: 0, chapter: chapterOf(item), w: 10, h: 15, mines: 24, hearts: 3, guide: false };
  const already = dailyDone();
  const view = new GameView({
    stage,
    stageNo: 0,
    label: `오늘의 판 · ${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일${already ? " (다시 하기)" : ""}`,
    onExit: showTitle,
    onEnd: (outcome) => outcome.won && recordDaily(),
    resultBody: () => [
      h("div", { class: "found" }, already ? "오늘의 판을 또 깼어요!" : "오늘의 판 성공!"),
      h("h2", { class: "streak" }, `🔥 ${dailyStreak()}일 연속`),
      h("div", { class: "years" }, `최고 ${save.daily.best}일 · 모두 ${save.daily.total}번 · 내일 새 판이 열려요`),
    ],
    resultActions: (outcome) => [...(outcome.won ? [] : [button("다시 도전", "btn primary", tap(startDaily))]), button("처음으로", outcome.won ? "btn primary" : "btn ghost", tap(showTitle))],
  });
  view.driver = localDriver(stage, (e) => view.apply(e), seed);
  show(view.el, () => view.destroy());
}

const FREE = [
  { key: "easy", name: "초급", w: 8, h: 12, mines: 12 },
  { key: "normal", name: "중급", w: 12, h: 18, mines: 42 },
  { key: "hard", name: "고급", w: 16, h: 24, mines: 85 },
];

/** 자유 판: 그림 모으기와 상관없이 난이도만 골라 마음껏 연습한다. 길잡이를 언제나 쓸 수 있다. */
function showFree(): void {
  const list = h(
    "div",
    { class: "panel" },
    ...FREE.map((preset) =>
      h(
        "div",
        { class: "free-row" },
        h("div", {}, h("b", {}, preset.name), h("small", {}, `${preset.w}×${preset.h} · 먹물 ${preset.mines}${save.free[preset.key] ? ` · 최고 ${formatTime(save.free[preset.key])}` : ""}`)),
        button("시작", "btn primary", tap(() => startFree(preset))),
      ),
    ),
    h("p", { class: "hint-line" }, "찍기 없이 풀리는 판만 나오고, 길잡이를 언제든 켤 수 있어요. 배경은 지금까지 찾은 그림 가운데 하나가 나옵니다."),
  );
  show(h("section", { class: "screen coop-entry" }, h("header", { class: "bar" }, button("←", "icon-btn", tap(showTitle)), h("div", { class: "bar-title" }, h("small", {}, "자유 판"), h("b", {}, "마음껏 연습하기")), button("?", "icon-btn", tap(showHelp))), list));
}

function startFree(preset: (typeof FREE)[number]): void {
  const found = foundItems();
  const item = found.length ? found[Math.floor(Math.random() * found.length)] : "";
  const stage: Stage = { id: `free-${preset.key}`, item, round: 0, chapter: item ? chapterOf(item) : 0, w: preset.w, h: preset.h, mines: preset.mines, hearts: 3, guide: true };
  let best = false;
  const view = new GameView({
    stage,
    stageNo: 0,
    label: `자유 판 · ${preset.name}`,
    onExit: showFree,
    onEnd: (outcome) => {
      if (!outcome.won) return;
      best = !save.free[preset.key] || outcome.ms < save.free[preset.key];
      if (best) save.free[preset.key] = outcome.ms;
      persist();
    },
    resultBody: () => [h("div", { class: "found" }, best ? "새 최고 기록!" : "판을 다 풀었어요!"), h("h2", { class: "streak" }, `${preset.name} 성공`), h("div", { class: "years" }, `최고 기록 ${formatTime(save.free[preset.key])}`)],
    resultActions: () => [button("한 판 더", "btn primary", tap(() => startFree(preset))), button("난이도 고르기", "btn ghost", tap(showFree))],
  });
  view.driver = localDriver(stage, (e) => view.apply(e));
  show(view.el, () => view.destroy());
}

/** 그림 퀴즈: 실루엣과 수수께끼를 보고 이름을 맞힌다. 아직 못 찾은 그림도 나오지만 맞혀도 실루엣은 그대로다. */
function startQuiz(): void {
  const shuffle = <T>(list: T[]): T[] => list.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const questions = shuffle(FIGURES).slice(0, QUIZ_LENGTH);
  let score = 0;
  const ask = (n: number): void => {
    if (n === questions.length) return finish();
    const answer = questions[n];
    const chapter = CHAPTER_ITEMS.findIndex((items) => items.includes(answer.id));
    // 같은 장에서 고른 셋이 함께 나와야 헷갈린다
    const choices = shuffle([answer.id, ...shuffle(CHAPTER_ITEMS[chapter].filter((item) => item !== answer.id)).slice(0, 3)]);
    const picture = h("img", { src: `/art/${answer.id}_sil_t.webp`, alt: "" }) as HTMLImageElement;
    const note = h("p", { class: "quiz-note" }, "");
    const next = button(n + 1 === questions.length ? "결과 보기" : "다음 문제", "btn primary", tap(() => ask(n + 1)));
    next.hidden = true;
    const options = choices.map((item) => {
      const option = button(figureById(item).name, "btn", () => {
        if (!next.hidden) return;
        const right = item === answer.id;
        if (right) score++;
        right ? sfx.stamp() : sfx.tap();
        options.forEach((o, k) => o.classList.add(choices[k] === answer.id ? "right" : o === option ? "wrong" : "dim"));
        picture.src = thumb(answer.id);
        note.textContent = `${right ? "정답!" : "아쉬워요."} ${answer.name} · ${answer.title}${seals(answer.id) ? "" : " (판을 깨면 그림이 보여요)"}`;
        next.hidden = false;
      });
      return option;
    });
    show(
      h(
        "section",
        { class: "screen quiz" },
        h("header", { class: "bar" }, button("←", "icon-btn", tap(showTitle)), h("div", { class: "bar-title" }, h("small", {}, `${CHAPTERS[chapter].icon} ${CHAPTERS[chapter].name}`), h("b", {}, `그림 퀴즈 ${n + 1} / ${questions.length}`)), h("span", { class: "pill" }, `⭕ ${score}`)),
        h("div", { class: "panel quiz-card" }, h("span", { class: "card-art" }, picture), h("p", { class: "quiz-riddle" }, answer.riddle), note),
        h("div", { class: "quiz-options" }, ...options),
        next,
      ),
    );
  };
  const finish = (): void => {
    const best = score > save.quizBest;
    if (best) {
      save.quizBest = score;
      persist();
    }
    show(
      h(
        "section",
        { class: "screen quiz" },
        h("header", { class: "bar" }, button("←", "icon-btn", tap(showTitle)), h("div", { class: "bar-title" }, h("small", {}, "그림 퀴즈"), h("b", {}, "결과")), h("i", {})),
        h("div", { class: "panel quiz-card" }, h("div", { class: "found" }, best ? "새 최고 기록!" : score >= 7 ? "훌륭해요!" : "다음엔 더 잘할 수 있어요"), h("h2", { class: "streak" }, `${score} / ${questions.length}`), h("div", { class: "years" }, `최고 기록 ${save.quizBest} / ${QUIZ_LENGTH} · 도감에서 이야기를 읽으면 더 잘 맞힐 수 있어요`)),
        h("div", { class: "quiz-options" }, button("한 번 더", "btn primary", tap(startQuiz)), button("도감 보기", "btn", tap(showCollection)), button("처음으로", "btn ghost", tap(showTitle))),
      ),
    );
  };
  ask(0);
}

export function showCollection(): void {
  const body = h("div", { class: "shelf" });
  CHAPTERS.forEach((chapter, c) => {
    const grid = h("div", { class: "cards" });
    CHAPTER_ITEMS[c].forEach((item) => {
      const count = seals(item);
      const figure = figureById(item);
      const card = h(
        "button",
        { class: count ? `card got s${count}` : "card" },
        h("span", { class: "card-art" }, h("img", { src: thumb(item), alt: "", loading: "lazy" })),
        h("b", {}, count ? figure.name : "???"),
        count ? sealRow(count) : h("small", {}, figure.riddle),
      );
      card.addEventListener("click", () => {
        if (!count) return toast(isUnlocked(stageIndex(item, 0)) ? "지도에서 그림을 되찾아 주세요" : "아직 만날 수 없어요. 앞의 그림부터 찾아 주세요");
        tap(() => showDetail(item))();
      });
      grid.append(card);
    });
    body.append(h("h3", { class: "section-title" }, `${chapter.icon} ${chapter.name}`, h("small", {}, `${CHAPTER_ITEMS[c].filter((item) => seals(item)).length} / ${CHAPTER_ITEMS[c].length}`)), grid);
  });
  const done = totalSeals();
  const screen = h(
    "section",
    { class: "screen collection" },
    h("header", { class: "bar" }, button("←", "icon-btn", tap(showTitle)), h("div", { class: "bar-title" }, h("small", {}, "우리 문화 도감"), h("b", {}, `${foundItems().length} / ${ITEM_COUNT}`)), button("지도", "pill", tap(() => showMap()))),
    h("div", { class: "progress" }, h("i", { style: `width:${(done / STAGES.length) * 100}%` })),
    h("p", { class: "hint-line" }, `그림마다 판이 셋. 도장을 모을수록 이야기가 이어지고, 셋을 다 모으면 금빛 액자가 됩니다. (도장 ${done}/${STAGES.length})`),
    body,
  );
  show(screen);
}

function showDetail(item: string): void {
  const figure = figureById(item);
  const chapter = chapterOf(item);
  const count = seals(item);
  const close = () => modal.remove();
  const rounds = [0, 1, 2].map((round) => {
    const index = stageIndex(item, round);
    const stage = STAGES[index];
    const record = save.records[stage.id];
    return h(
      "div",
      { class: "round-row" },
      h("b", {}, `${round + 1}판`),
      h("small", {}, `${stage.w}×${stage.h} · 먹물 ${stage.mines}`),
      record ? h("span", {}, starRow(record.stars), formatTime(record.bestMs)) : h("span", {}, isUnlocked(index) ? "도전 가능" : "🔒"),
      isUnlocked(index) ? button(record ? "다시" : "도전", record ? "pill" : "pill go", tap(() => (close(), startSolo(index)))) : h("i", {}),
    );
  });
  const modal = h(
    "div",
    { class: "modal" },
    h(
      "div",
      { class: `detail s${count}` },
      h("img", { src: `/art/${item}.webp`, alt: figure.name }),
      h(
        "div",
        { class: "detail-body" },
        h("h2", { class: "brush" }, figure.name, h("small", {}, figure.hanja)),
        h("div", { class: "years" }, `${figure.years} · ${figure.title}`),
        sealRow(count),
        ...storyBlock(figure, chapter, count),
        h("div", { class: "rounds" }, ...rounds),
        h("div", { class: "actions" }, button("닫기", "btn ghost", tap(close))),
      ),
    ),
  );
  modal.addEventListener("click", (e) => e.target === modal && close());
  document.body.append(modal);
}

// ── 로딩: 지도·도감에 쓰는 작은 그림과 글꼴을 미리 받아 두고 나서 타이틀을 연다. 큰 그림은 판에 들어갈 때 받는다 ──
async function boot(): Promise<void> {
  mountFx();
  const fill = document.getElementById("load-fill")!;
  const tip = document.getElementById("load-tip")!;
  tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  const tipTimer = setInterval(() => (tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)]), 2200);
  // 첫 화면과 첫 장 지도에 보이는 그림만 미리 받는다. 나머지 장은 열 때 받는다
  const images = ["/art/title.webp", "/art/map.webp", ...CHAPTER_ITEMS.slice(0, 3).flat().map(thumb)];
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
