import "./monitor";
import "./style.css";
import { ALL_ITEMS, BONUS, CHAPTER_ITEMS, JOURNEYS, STAGES, isBonus, isJourney, roundsOf, type Stage } from "../../engine/stages";
import { sfx, syncMusic } from "./audio";
import { CHAPTERS, FIGURES, LEAD, TIPS, figureById } from "./content";
import { openCoop } from "./coop";
import { button, h, toast } from "./dom";
import { ambient, confetti, firework, mountFx, sparkle } from "./fx";
import { GameView, localDriver, sealRow, showHelp, slamBanner, storyBlock, type Outcome } from "./game";
import { crash, identify, screenTag, warn } from "./monitor";
import { event, stageEnd, stageStart, startTracking } from "./track";
import { chapterProgress, dailyDone, dailyStreak, formatTime, foundItems, isUnlocked, kstDate, persist, recordClear, recordDaily, save, seals, totalSeals, totalStars } from "./store";

const app = document.getElementById("app")!;
identify(save.uid);
let leave: (() => void) | null = null;
const ITEM_COUNT = ALL_ITEMS.length;
const DAILY_NEEDS = 3;
const QUIZ_LENGTH = 10;
/** 찾은 그림 수에 따라 붙는 칭호 */
const RANKS: [number, string][] = [
  [0, "새내기 길손"],
  [4, "꼬마 탐험가"],
  [12, "그림 사냥꾼"],
  [28, "역사 길잡이"],
  [52, "문화 지킴이"],
  [84, "겨레의 이야기꾼"],
  [ITEM_COUNT, "우리 문화 박사"],
];
const rank = (): string => [...RANKS].reverse().find(([need]) => foundItems().length >= need)![1];

// 화면이 바뀔 때 마지막으로 누른 자리에서 새 화면이 둥글게 번져 나온다
let tapX = innerWidth / 2;
let tapY = innerHeight / 2;
addEventListener(
  "pointerdown",
  (e) => {
    tapX = e.clientX;
    tapY = e.clientY;
    // 판 안에서는 칸이 열리는 연출이 따로 있다
    if (!(e.target as HTMLElement).closest(".grid")) sparkle(e.clientX, e.clientY, 5);
  },
  true,
);

/** 화면을 바꾼다. cleanup 은 이 화면을 떠날 때 한 번 불린다. */
export function show(screen: HTMLElement, cleanup: (() => void) | null = null): void {
  leave?.();
  leave = cleanup;
  screenTag(screen.className.replace("screen ", ""));
  const old = [...app.children] as HTMLElement[];
  const box = app.getBoundingClientRect();
  screen.style.setProperty("--tx", `${tapX - box.left}px`);
  screen.style.setProperty("--ty", `${tapY - box.top}px`);
  if (old.length) {
    screen.classList.add("enter");
    sfx.whoosh();
    // 앞 화면은 새 화면이 다 번질 때까지 밑에 깔아 둔다
    old.forEach((el) => (el.style.pointerEvents = "none"));
    setTimeout(() => {
      old.forEach((el) => el.remove());
      screen.classList.remove("enter");
    }, 520);
  }
  app.append(screen);
  ambient(!screen.classList.contains("game"));
}

const tap = (fn: () => void) => () => {
  sfx.tap();
  syncMusic();
  fn();
};

export const thumb = (item: string): string => `/art/${item}${seals(item) ? "" : "_sil"}_t.webp`;
const chapterOf = (item: string): number => STAGES.find((s) => s.item === item)?.chapter ?? -1;
/** 지역 안에서 몇 번째 그림인지(1부터). 숨은 보너스는 장면 뒤에 이어 센다 */
export const itemNo = (item: string): number => [...CHAPTER_ITEMS[chapterOf(item)], ...(BONUS[chapterOf(item)] ?? [])].indexOf(item) + 1;
const BONUS_NOUN = ["보물", "명소"];
/** 지표에 쓰는 지역 이름(영문) */
const regionKey = (chapter: number): string => CHAPTERS[chapter].person ?? `group_${CHAPTER_ITEMS[chapter][0]}`;
/** 그 여정에서 찾은 숨은 보너스 수 */
const bonusFound = (chapter: number): number => BONUS[chapter].filter((item) => seals(item)).length;
const stageIndex = (item: string, round: number): number => STAGES.findIndex((s) => s.item === item && s.round === round);
/** 이 그림에서 다음에 할 판: 아직 안 깬 첫 판, 다 깼으면 -1 */
export const nextRound = (item: string): number => Array.from({ length: roundsOf(item) }, (_, r) => r).find((r) => !save.records[`${item}-${r + 1}`]) ?? -1;
/** 지역의 표지. 위인 여정은 장면을 하나라도 찾았으면 그 사람의 초상, 아니면 실루엣 */
const cover = (chapter: number, size = "_t"): string => {
  const person = CHAPTERS[chapter].person;
  const item = person ?? CHAPTER_ITEMS[chapter].find((it) => seals(it)) ?? CHAPTER_ITEMS[chapter][0];
  return `/art/${item}${chapterProgress(chapter)[0] ? "" : "_sil"}${size}.webp`;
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

/** 글자가 하나씩 통통 떨어지는 제목 */
const bouncy = (text: string, from = 0): HTMLElement[] => [...text].map((ch, k) => h("span", { style: `--k:${from + k}` }, ch));
const clouds = (cls = "clouds"): HTMLElement => h("div", { class: cls }, h("i", {}), h("i", {}), h("i", {}));

export function showTitle(): void {
  // 부채처럼 펼친 석 장. 찾은 그림이 셋 넘으면 그 가운데에서, 아니면 여정 첫 장면들에서 돌아가며 보여 준다
  const found = foundItems();
  const pool = (found.length >= 3 ? found : CHAPTER_ITEMS.slice(0, JOURNEYS.length).map((items) => items[0])).map(thumb);
  const cards = [0, 1, 2].map((k) => h("img", { src: pool[k % pool.length], alt: "", style: `--k:${k}` }) as HTMLImageElement);
  let turn = 3;
  const flip = window.setInterval(() => {
    if (pool.length <= 3 || document.hidden) return;
    const card = cards[turn % 3];
    const src = pool[turn % pool.length];
    card.classList.add("flip");
    setTimeout(() => (card.src = src), 260);
    setTimeout(() => card.classList.remove("flip"), 560);
    turn++;
  }, 2600);
  const streak = dailyStreak();
  const daily = button(dailyDone() ? `📅 오늘의 판 ✓${streak > 1 ? ` 🔥${streak}` : ""}` : totalSeals() < DAILY_NEEDS ? "📅 오늘의 판 🔒" : `📅 오늘의 판${streak ? ` 🔥${streak}` : ""}`, dailyDone() ? "btn done" : "btn", tap(startDaily));
  const going = totalSeals() > 0;
  const screen = h(
    "section",
    { class: "screen title" },
    h("div", { class: "title-bg" }),
    h("div", { class: "rays" }),
    clouds(),
    soundToggles(),
    h("div", { class: "logo" }, h("small", {}, "K-지뢰찾기"), h("h1", {}, ...bouncy("위인을"), h("br"), ...bouncy("찾아라!", 3)), h("p", {}, LEAD), h("span", { class: "rank" }, `🏅 ${rank()}`)),
    h("div", { class: "fan" }, ...cards),
    h(
      "nav",
      { class: "menu" },
      button(going ? `이어서 하기 · ${CHAPTERS[save.lastChapter].short}` : "모험 시작", "btn primary glow", tap(() => (going ? showMap(save.lastChapter) : showWorld()))),
      h("div", { class: "menu-row" }, button("🗺️ 여행지 고르기", "btn", tap(showWorld)), daily),
      h("div", { class: "menu-row three" }, button("🎲 자유 판", "btn", tap(showFree)), button("❓ 퀴즈", "btn", tap(startQuiz)), button("👥 함께", "btn", tap(() => openCoop(null)))),
      button(`📖 도감 ${found.length}/${ITEM_COUNT}`, "btn slim", tap(showCollection)),
    ),
  );
  show(screen, () => clearInterval(flip));
}

/** 여행지 고르기: 위인 여정 여덟과 모음 여덟. 어느 곳이든 바로 갈 수 있고, 하다 말고 다른 곳으로 옮겨도 된다. */
export function showWorld(): void {
  const card = (chapter: number, k: number): HTMLElement => {
    const info = CHAPTERS[chapter];
    const [done, total] = chapterProgress(chapter);
    const journey = isJourney(chapter);
    const state = done >= total ? " done" : done ? " going" : "";
    const pips = journey
      ? h("span", { class: "pips" }, ...CHAPTER_ITEMS[chapter].map((item) => h("i", { class: seals(item) ? "on" : "" })))
      : h("span", { class: "meter" }, h("i", { style: `width:${(done / total) * 100}%` }));
    const el = h(
      "button",
      { class: `region${journey ? " journey" : ""}${state}${chapter === save.lastChapter && done < total && totalSeals() ? " here-now" : ""}`, style: `--k:${k}` },
      h("span", { class: "region-art" }, h("img", { src: cover(chapter), alt: "", loading: "lazy" }), done >= total && h("em", { class: "crown" }, "완주")),
      h("b", {}, info.name),
      h("small", {}, info.lead),
      pips,
      h("span", { class: "region-count" }, `${done} / ${total}`),
      journey && done >= 3 && h("em", { class: "gift" }, `🎁 ${bonusFound(chapter)}/${BONUS[chapter].length}`),
    );
    el.addEventListener("click", tap(() => showMap(chapter)));
    return el;
  };
  const all = CHAPTERS.map((_, c) => c);
  const journeys = all.filter(isJourney);
  const screen = h(
    "section",
    { class: "screen world" },
    clouds(),
    h("header", { class: "bar" }, button("←", "icon-btn", tap(showTitle)), h("div", { class: "bar-title" }, h("small", {}, "어디로 떠날까요?"), h("b", {}, "여행지 고르기")), button(`📖 ${foundItems().length}/${ITEM_COUNT}`, "pill", tap(showCollection))),
    h(
      "div",
      { class: "world-scroll" },
      h("h3", { class: "section-title" }, "⭐ 위인의 길", h("small", {}, "한 사람, 여섯 장면 · 길마다 숨은 보너스 판이 둘")),
      h("div", { class: "regions" }, ...journeys.map(card)),
      h("h3", { class: "section-title" }, "📚 더 많은 이야기", h("small", {}, "그림 여덟에 판 셋씩")),
      h("div", { class: "regions" }, ...all.filter((c) => !isJourney(c)).map((c, k) => card(c, k + journeys.length))),
    ),
    h("div", { class: "map-foot" }, h("i", { class: "seal on" }), ` ${totalSeals()} / ${STAGES.length}판  ·  ★ ${totalStars()}  ·  🏅 ${rank()}`),
  );
  show(screen);
}

// 길 위에 놓이는 자리(화면 너비·높이에 대한 %). 아래에서 위로 올라간다
const NODE_POS: { [count: number]: number[][] } = {
  6: [
    [30, 89],
    [68, 75],
    [32, 60],
    [68, 45],
    [34, 30],
    [62, 15],
  ],
  8: [
    [28, 91],
    [66, 81],
    [34, 70],
    [68, 59],
    [32, 48],
    [66, 37],
    [36, 26],
    [62, 15],
  ],
};

function starRow(count: number): HTMLElement {
  return h("div", { class: "stars" }, ...[0, 1, 2].map((k) => h("span", { class: k < count ? "star on" : "star" }, "★")));
}

/** 방금 처음 깬 그림. 지도로 돌아왔을 때 그 자리에 불꽃이 터지고 다음 자리가 열리는 연출에 쓴다. */
let justCleared = "";

export function showMap(chapter: number = save.lastChapter): void {
  if (save.lastChapter !== chapter) {
    // 하던 곳을 끝내지 않고 옮겼는지도 본다
    const [left, all] = chapterProgress(save.lastChapter);
    event(`travel:${left > 0 && left < all ? "hop_unfinished" : "move"}:${regionKey(chapter)}`);
    save.lastChapter = chapter;
    persist();
  }
  const info = CHAPTERS[chapter];
  const items = CHAPTER_ITEMS[chapter];
  const pos = NODE_POS[items.length];
  const journey = isJourney(chapter);
  const path = h("div", { class: "map-inner" });
  const points = pos.map(([x, y]) => `${x},${y}`).join(" ");
  // 가로 화면에서는 길이 왼쪽에서 오른쪽으로 흐른다(세로 화면의 아래→위를 눕힌 것)
  const sideways = pos.map(([x, y]) => `${100 - y},${x}`).join(" ");
  path.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline class="tall" points="${points}" /><polyline class="wide" points="${sideways}" /></svg>`;
  path.append(clouds("clouds low"));
  const current = items.find((item) => isUnlocked(stageIndex(item, 0)) && nextRound(item) >= 0);
  const fresh = justCleared;
  justCleared = "";
  let focus: HTMLElement | null = null;
  // 숨은 보너스 판은 길에서 비켜난 자리에 놓인다
  const BONUS_POS = [
    [84, 60],
    [16, 16],
  ];
  const nodes: [string, number[], number][] = items.map((item, k) => [item, pos[k], k]);
  if (journey) BONUS[chapter].forEach((item, k) => nodes.push([item, BONUS_POS[k], items.length + k]));
  const [sceneDone] = chapterProgress(chapter);
  nodes.forEach(([item, at, k]) => {
    const bonus = STAGES[stageIndex(item, 0)].bonusAt ?? 0;
    const count = seals(item);
    const total = roundsOf(item);
    const open = isUnlocked(stageIndex(item, 0));
    const round = nextRound(item);
    const stage = STAGES[stageIndex(item, Math.max(round, 0))];
    // 방금 깬 장면으로 딱 조건을 채웠으면 보너스가 열리는 연출을 한다
    const unlocking = !!fresh && count === 0 && (bonus ? !isBonus(fresh) && sceneDone === bonus : item === current);
    const size = h("span", { class: "node-size" }, `${stage.w}×${stage.h}`);
    const node = h(
      "button",
      { class: `node ${count >= total ? "done" : open ? "open" : "locked"}${bonus ? " bonus" : ""}${item === current ? " current" : ""}${item === fresh ? " fresh" : ""}${unlocking ? " unlocking" : ""}`, style: `--x:${at[0]};--y:${at[1]};--k:${k}` },
      h("span", { class: "medal" }, bonus && !open ? h("i", { class: "mystery" }, "?") : h("img", { src: thumb(item), alt: "" }), !open && !bonus && h("i", { class: "lock" }, "🔒")),
      h("span", { class: "node-name" }, count ? figureById(item).name : bonus ? (open ? `🎁 숨은 ${BONUS_NOUN[k - items.length]}` : "🎁 ???") : `${k + 1}. ???`),
      bonus && !open ? h("span", { class: "node-size" }, `장면 ${bonus}개 찾기`) : !open ? size : total > 1 ? sealRow(count, -1, total) : count ? starRow(save.records[`${item}-1`].stars) : size,
    );
    if (bonus && open && !count) node.append(h("span", { class: "here gift" }, "보너스!"));
    if (bonus && unlocking)
      setTimeout(() => {
        if (!node.isConnected) return;
        const rect = node.getBoundingClientRect();
        firework(rect.left + rect.width / 2, rect.top + 40, "#ff7ab8");
        sfx.unlock();
        toast(`🎁 숨은 ${BONUS_NOUN[k - items.length]} 판이 열렸어요!`);
      }, 1500);
    node.addEventListener("click", () => {
      if (!open) return toast(bonus ? `이 길의 장면 ${bonus}개를 찾으면 열리는 숨은 판이에요 (${sceneDone}/${bonus})` : `앞의 ${info.noun}부터 찾아 주세요`);
      tap(() => (round >= 0 ? startSolo(stageIndex(item, round)) : showDetail(item)))();
    });
    if (item === current) {
      node.append(h("span", { class: "here" }, count ? `${count + 1}번째 판!` : "여기!"));
      focus = node;
    }
    if (item === fresh)
      setTimeout(() => {
        if (!node.isConnected) return;
        const rect = node.getBoundingClientRect();
        firework(rect.left + rect.width / 2, rect.top + 40, "#f5b82e");
        sfx.stamp();
        if (current && current !== fresh) setTimeout(() => sfx.unlock(), 500);
      }, 650);
    path.append(node);
  });
  const [done, total] = chapterProgress(chapter);
  const hop = (step: number) => tap(() => showMap((chapter + step + CHAPTERS.length) % CHAPTERS.length));
  const badge = h("button", { class: done >= total ? "badge done" : "badge", "aria-label": `${info.name} 이야기` }, h("img", { src: cover(chapter), alt: "" }));
  badge.addEventListener("click", tap(() => showRegion(chapter)));
  const screen = h(
    "section",
    { class: "screen map" },
    h(
      "header",
      { class: "bar" },
      button("←", "icon-btn", tap(showWorld)),
      badge,
      h("div", { class: "bar-title" }, h("small", {}, journey ? `위인의 길 · ${info.lead}` : info.lead), h("b", {}, info.name)),
      h("div", { class: "hop" }, button("◀", "icon-btn", hop(-1)), button("▶", "icon-btn", hop(1))),
    ),
    h("div", { class: "map-scroll" }, path),
    h("div", { class: "map-foot" }, journey ? h("span", { class: "pips" }, ...items.map((item) => h("i", { class: seals(item) ? "on" : "" }))) : h("i", { class: "seal on" }), ` ${journey ? "장면" : "판"} ${done} / ${total}${done >= total ? "  ·  🎉 완주!" : ""}${journey && done >= 3 ? `  ·  🎁 ${bonusFound(chapter)}/${BONUS[chapter].length}` : ""}`),
  );
  show(screen);
  requestAnimationFrame(() => (focus ?? path.lastElementChild)?.scrollIntoView({ block: "center", inline: "center" }));
}

/** 지역 소개: 여정이면 그 위인의 이야기(장면을 찾을수록 이어지고, 완주하면 남긴 말까지), 모음이면 한 줄 소개 */
function showRegion(chapter: number): void {
  const info = CHAPTERS[chapter];
  const [done, total] = chapterProgress(chapter);
  const close = () => modal.remove();
  const body: HTMLElement[] = [];
  if (info.person) {
    const figure = figureById(info.person);
    body.push(h("h2", { class: "brush" }, figure.name, h("small", {}, figure.hanja)), h("div", { class: "years" }, `${figure.years} · ${figure.title}`));
    body.push(h("p", { class: "summary" }, done ? figure.summary : `${figure.riddle}. 첫 장면을 찾으면 이야기가 열립니다.`));
    if (done >= 3) body.push(h("ul", { class: "feats" }, ...figure.feats.map((f) => h("li", {}, f))));
    if (done >= total) body.push(h("blockquote", {}, `“${figure.quote}”`, h("cite", {}, figure.quoteNote)));
    else body.push(h("p", { class: "more" }, `🔒 ${done < 3 ? "세 장면을 찾으면 업적이, " : ""}여섯 장면을 모두 찾으면 남긴 말이 열려요 (${done}/${total})`));
  } else {
    body.push(h("h2", { class: "brush" }, info.name), h("div", { class: "years" }, info.lead), h("p", { class: "summary" }, `그림 여덟에 판이 셋씩, 모두 ${total}판입니다. 지금까지 ${done}판을 깼어요.`));
  }
  const modal = h(
    "div",
    { class: "modal" },
    h("div", { class: `detail s${done >= total ? 3 : done ? 1 : 0}` }, h("img", { src: cover(chapter, ""), alt: info.name }), h("div", { class: "detail-body" }, ...body, h("div", { class: "actions" }, button("닫기", "btn ghost", tap(close))))),
  );
  modal.addEventListener("click", (e) => e.target === modal && close());
  document.body.append(modal);
}

function startSolo(index: number): void {
  const stage: Stage = STAGES[index];
  const info = CHAPTERS[stage.chapter];
  const journey = isJourney(stage.chapter);
  const bonus = !!stage.bonusAt;
  let finished = false;
  let opened = "";
  const view = new GameView({
    stage,
    stageNo: itemNo(stage.item),
    label: bonus ? `${info.short} · 🎁 숨은 ${BONUS_NOUN[BONUS[stage.chapter].indexOf(stage.item)]}` : undefined,
    onExit: () => showMap(stage.chapter),
    onEnd: (outcome: Outcome) => {
      stageEnd(stage, regionKey(stage.chapter), outcome.won, outcome.stars, outcome.ms);
      if (!outcome.won) return;
      const first = recordClear(stage.id, outcome.stars, outcome.ms);
      const [done, total] = chapterProgress(stage.chapter);
      if (first) justCleared = stage.item;
      finished = first && !bonus && done >= total;
      if (first && !bonus && journey) opened = BONUS_NOUN[[3, total].indexOf(done)] ?? "";
      if (finished) event(`region:complete:${regionKey(stage.chapter)}`);
      if (opened) event(`bonus:unlock:${regionKey(stage.chapter)}`, done);
    },
    resultNote: () => {
      if (!finished) return opened ? h("div", { class: "finale gift" }, h("span", {}, "🎁"), h("div", {}, h("b", {}, `숨은 ${opened} 판이 열렸어요!`), h("small", {}, "지도에서 반짝이는 자리를 찾아보세요."))) : null;
      // 지역을 다 끝낸 순간: 결과 창이 올라온 뒤 한 번 더 크게 축하한다
      setTimeout(() => {
        if (!view.el.isConnected) return;
        sfx.fanfare();
        confetti(140);
        slamBanner(view.el, journey ? "여정 완주!" : "모두 찾았다!", info.name);
        for (let k = 0; k < 9; k++) setTimeout(() => (firework(innerWidth * (0.12 + Math.random() * 0.76), innerHeight * (0.1 + Math.random() * 0.45)), sfx.firework()), 300 + k * 260);
      }, 900);
      return h("div", { class: "finale" }, h("img", { src: cover(stage.chapter), alt: "" }), h("div", {}, h("b", {}, journey ? `${info.name}의 여정 완주!` : `${info.name} 완성!`), h("small", {}, journey ? "남긴 말과 숨은 명소 판이 열렸어요." : "여덟 그림의 도장을 모두 모았어요.")));
    },
    resultActions: (outcome) => {
      const next = !bonus && STAGES[index + 1]?.chapter === stage.chapter ? STAGES[index + 1] : null;
      const actions: HTMLElement[] = [];
      if (outcome.won && next) actions.push(button(journey ? `다음 장면 (${itemNo(next.item)}/${CHAPTER_ITEMS[stage.chapter].length})` : next.item === stage.item ? `다음 판 (${next.round + 1}/${roundsOf(stage.item)})` : `다음 ${info.noun} 찾기`, "btn primary glow", tap(() => startSolo(index + 1))));
      if (outcome.won && bonus) actions.push(button("이어서 여행하기", "btn primary glow", tap(() => showMap(stage.chapter))));
      else if (outcome.won && !next) actions.push(opened ? button("지도에서 보너스 찾기", "btn primary glow", tap(() => showMap(stage.chapter))) : button("다른 여행지로", "btn primary glow", tap(showWorld)));
      actions.push(button(outcome.won ? (outcome.stars < 3 ? "별 셋에 도전" : "한 번 더") : "다시 도전", outcome.won ? "btn" : "btn primary", tap(() => startSolo(index))));
      actions.push(button("지도로", "btn ghost", tap(() => showMap(stage.chapter))));
      return actions;
    },
  });
  view.driver = localDriver(stage, (e) => view.apply(e));
  stageStart(stage, regionKey(stage.chapter));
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
  if (totalSeals() < DAILY_NEEDS) return toast(`모험에서 판 ${DAILY_NEEDS}개를 깨면 열려요 (${totalSeals()}/${DAILY_NEEDS})`);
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
    onEnd: (outcome) => {
      stageEnd(stage, "daily", outcome.won, outcome.stars, outcome.ms);
      if (!outcome.won) return;
      recordDaily();
      event("daily:clear", dailyStreak());
    },
    resultBody: () => [
      h("div", { class: "found" }, already ? "오늘의 판을 또 깼어요!" : "오늘의 판 성공!"),
      h("h2", { class: "streak" }, `🔥 ${dailyStreak()}일 연속`),
      h("div", { class: "years" }, `최고 ${save.daily.best}일 · 모두 ${save.daily.total}번 · 내일 새 판이 열려요`),
    ],
    resultActions: (outcome) => [...(outcome.won ? [] : [button("다시 도전", "btn primary", tap(startDaily))]), button("처음으로", outcome.won ? "btn primary" : "btn ghost", tap(showTitle))],
  });
  view.driver = localDriver(stage, (e) => view.apply(e), seed);
  stageStart(stage, "daily");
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
      stageEnd(stage, `free_${preset.key}`, outcome.won, outcome.stars, outcome.ms);
      if (!outcome.won) return;
      best = !save.free[preset.key] || outcome.ms < save.free[preset.key];
      if (best) save.free[preset.key] = outcome.ms;
      persist();
    },
    resultBody: () => [h("div", { class: "found" }, best ? "새 최고 기록!" : "판을 다 풀었어요!"), h("h2", { class: "streak" }, `${preset.name} 성공`), h("div", { class: "years" }, `최고 기록 ${formatTime(save.free[preset.key])}`)],
    resultActions: () => [button("한 판 더", "btn primary", tap(() => startFree(preset))), button("난이도 고르기", "btn ghost", tap(showFree))],
  });
  view.driver = localDriver(stage, (e) => view.apply(e));
  stageStart(stage, `free_${preset.key}`);
  show(view.el, () => view.destroy());
}

/** 그림 퀴즈: 실루엣과 수수께끼를 보고 이름을 맞힌다. 아직 못 찾은 그림도 나오지만 맞혀도 실루엣은 그대로다. */
function startQuiz(): void {
  const shuffle = <T>(list: T[]): T[] => list.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const questions = shuffle(FIGURES.filter((f) => chapterOf(f.id) >= 0)).slice(0, QUIZ_LENGTH);
  let score = 0;
  const ask = (n: number): void => {
    if (n === questions.length) return finish();
    const answer = questions[n];
    const chapter = chapterOf(answer.id);
    // 같은 지역에서 고른 셋이 함께 나와야 헷갈린다
    const choices = shuffle([answer.id, ...shuffle((isBonus(answer.id) ? BONUS.flat() : CHAPTER_ITEMS[chapter]).filter((item) => item !== answer.id)).slice(0, 3)]);
    const picture = h("img", { src: `/art/${answer.id}_sil_t.webp`, alt: "" }) as HTMLImageElement;
    const note = h("p", { class: "quiz-note" }, "");
    const next = button(n + 1 === questions.length ? "결과 보기" : "다음 문제", "btn primary", tap(() => ask(n + 1)));
    next.hidden = true;
    const options = choices.map((item) => {
      const option = button(figureById(item).name, "btn", () => {
        if (!next.hidden) return;
        const right = item === answer.id;
        if (right) {
          score++;
          sfx.stamp();
          const rect = option.getBoundingClientRect();
          firework(rect.left + rect.width / 2, rect.top, "#7fcf5a");
        } else sfx.tap();
        options.forEach((o, k) => o.classList.add(choices[k] === answer.id ? "right" : o === option ? "wrong" : "dim"));
        picture.src = thumb(answer.id);
        note.textContent = `${right ? "정답!" : "아쉬워요."} ${isJourney(chapter) && !isBonus(answer.id) ? `${CHAPTERS[chapter].name} · ` : ""}${answer.name}${seals(answer.id) ? "" : " (판을 깨면 그림이 보여요)"}`;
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
    event("quiz:finish", score);
    if (score >= 7) confetti(80);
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
  event("ui:open:collection");
  const body = h("div", { class: "shelf" });
  const shelves: [string, string[]][] = [...CHAPTERS.map((chapter, c): [string, string[]] => [`${chapter.icon} ${chapter.name}`, CHAPTER_ITEMS[c]]), ["🎁 숨은 보물과 명소", BONUS.flat()]];
  shelves.forEach(([title, list]) => {
    const grid = h("div", { class: "cards" });
    list.forEach((item) => {
      const count = seals(item);
      const total = roundsOf(item);
      const figure = figureById(item);
      const card = h(
        "button",
        { class: count ? `card got s${count >= total ? 3 : count}` : "card" },
        h("span", { class: "card-art" }, h("img", { src: thumb(item), alt: "", loading: "lazy" })),
        h("b", {}, count ? figure.name : "???"),
        count ? (total === 1 ? starRow(save.records[`${item}-1`].stars) : sealRow(count, -1, total)) : h("small", {}, figure.riddle),
      );
      card.addEventListener("click", () => {
        if (!count) return toast(isUnlocked(stageIndex(item, 0)) ? "지도에서 그림을 되찾아 주세요" : isBonus(item) ? "위인의 길 어딘가에 숨어 있어요" : "아직 만날 수 없어요. 앞의 그림부터 찾아 주세요");
        tap(() => showDetail(item))();
      });
      grid.append(card);
    });
    body.append(h("h3", { class: "section-title" }, title, h("small", {}, `${list.filter((item) => seals(item)).length} / ${list.length}`)), grid);
  });
  const done = totalSeals();
  const screen = h(
    "section",
    { class: "screen collection" },
    h("header", { class: "bar" }, button("←", "icon-btn", tap(showTitle)), h("div", { class: "bar-title" }, h("small", {}, "우리 문화 도감"), h("b", {}, `${foundItems().length} / ${ITEM_COUNT}`)), button("여행지", "pill", tap(showWorld))),
    h("div", { class: "progress" }, h("i", { style: `width:${(done / STAGES.length) * 100}%` })),
    h("p", { class: "hint-line" }, `판을 깨면 그림과 이야기가 실립니다. 위인의 길은 장면마다 한 판(길마다 숨은 보너스 둘), 나머지는 그림마다 세 판이에요. (${done}/${STAGES.length}판)`),
    body,
  );
  show(screen);
}

function showDetail(item: string): void {
  const figure = figureById(item);
  const count = seals(item);
  const total = roundsOf(item);
  const close = () => modal.remove();
  const rounds = Array.from({ length: total }, (_, round) => {
    const index = stageIndex(item, round);
    const stage = STAGES[index];
    const record = save.records[stage.id];
    return h(
      "div",
      { class: "round-row" },
      h("b", {}, total === 1 ? "이 판" : `${round + 1}판`),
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
      { class: `detail s${count >= total ? 3 : count}` },
      h("img", { src: `/art/${item}.webp`, alt: figure.name }),
      h(
        "div",
        { class: "detail-body" },
        h("h2", { class: "brush" }, figure.name, h("small", {}, figure.hanja)),
        h("div", { class: "years" }, `${figure.years} · ${figure.title}`),
        total > 1 && sealRow(count, -1, total),
        ...storyBlock(figure, count, total),
        h("div", { class: "rounds" }, ...rounds),
        h("div", { class: "actions" }, button("닫기", "btn ghost", tap(close))),
      ),
    ),
  );
  modal.addEventListener("click", (e) => e.target === modal && close());
  document.body.append(modal);
}

// ── 로딩: 첫 화면에 쓰는 그림과 글꼴을 미리 받아 두고 나서 타이틀을 연다. 나머지는 그 화면에 들어갈 때 받는다 ──
async function boot(): Promise<void> {
  mountFx();
  const fill = document.getElementById("load-fill")!;
  const tip = document.getElementById("load-tip")!;
  tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  const tipTimer = setInterval(() => (tip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)]), 2200);
  const images = ["/art/title.webp", "/art/map.webp", ...CHAPTERS.map((_, c) => cover(c)), ...CHAPTER_ITEMS[save.lastChapter].map(thumb)];
  let done = 0;
  const total = images.length + 1;
  const step = () => (fill.style.width = `${Math.round((++done / total) * 100)}%`);
  const loadImage = (src: string) =>
    new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = img.onerror = () => (step(), resolve());
      // 20초 넘게 걸리는 그림은 기다리지 않는다
      setTimeout(resolve, 20000);
      img.src = src;
    });
  // 로딩 화면에서 넘어가지 못하면 게임을 아예 못 한 것이다
  const stuck = setTimeout(() => crash("boot-timeout", `${done}/${total} loaded, online=${navigator.onLine}`), 20000);
  const fonts = Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 4000))]).then(step);
  await Promise.all([...images.map(loadImage), fonts, new Promise((r) => setTimeout(r, 700))]);
  clearTimeout(stuck);
  clearInterval(tipTimer);
  const room = new URLSearchParams(location.search).get("room");
  if (room) openCoop(room.toUpperCase());
  else showTitle();
  const loading = document.getElementById("loading")!;
  loading.classList.add("done");
  setTimeout(() => loading.remove(), 600);
}

const bootAt = performance.now();
boot().then(
  () => {
    const seconds = (performance.now() - bootAt) / 1000;
    event("boot:seconds", Math.round(seconds));
    if (seconds > 10) warn("boot-slow", { seconds: Math.round(seconds) });
    void startTracking();
  },
  (error) => crash("boot-failed", String(error)),
);
