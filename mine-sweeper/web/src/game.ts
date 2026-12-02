// 판 화면. 혼자 하기와 협동이 같은 화면을 쓰고, 칸을 여는 주체(Driver)만 다르다.
import { BOOM, FLAG, HIDDEN, OPEN, chord, createGame, mulberry32, reveal, sweepIfAllFlagged, toView, toggleFlag, type Opened, type Status } from "../../engine/board";
import { EMOTES, type PlayerInfo } from "../../engine/protocol";
import { neighbors, solve } from "../../engine/solver";
import type { Stage } from "../../engine/stages";
import { sfx, vibrate } from "./audio";
import { CHAPTERS, figureById, type Figure } from "./content";
import { button, h } from "./dom";
import { burst, confetti, firework, petals, sparkle } from "./fx";
import { formatTime, save, seals, persist } from "./store";
import { event, funnel } from "./track";

export interface MoveEvent {
  by: PlayerInfo | null;
  opened: Opened[];
  booms: number[];
  flag: { i: number; on: boolean } | null;
  heartsLeft: number;
  status: Status;
  elapsedMs: number;
  /** 판이 끝났을 때만 채워진다 */
  mineAt: number[];
}

export interface Driver {
  reveal(i: number): void;
  chord(i: number): void;
  flag(i: number): void;
}

export interface Initial {
  state: ArrayLike<number>;
  nums: ArrayLike<number>;
  heartsLeft: number;
  status: Status;
  elapsedMs: number;
  running: boolean;
  mineAt: number[];
}

export interface Outcome {
  won: boolean;
  stars: number;
  ms: number;
  /** 잃은 목숨 */
  lost: number;
  /** 길잡이를 켠 적이 있는지 */
  guide: boolean;
  /** 밝혀낸 넓이(%) */
  progress: number;
  /** 칸을 누른 횟수 */
  moves: number;
}

export interface GameOptions {
  stage: Stage;
  stageNo: number;
  initial?: Initial;
  /** 협동이면 함께하는 사람들. 혼자면 생략 */
  players?: PlayerInfo[];
  onEmote?: (e: number) => void;
  onExit: () => void;
  /** 판이 끝나기 전에 나갈 때. 밝혀낸 넓이(%)와 칸을 누른 횟수 */
  onQuit?: (progress: number, moves: number) => void;
  /** 화면 위 작은 제목. 없으면 "위인 · 세종대왕 2/3" 꼴 */
  label?: string;
  /** 이겼을 때 결과 창 본문. 없으면 도장과 그림 이야기를 보여 준다(여정). */
  resultBody?: (outcome: Outcome) => HTMLElement[];
  /** 이겼을 때 결과 창 맨 위에 덧붙일 것(여정 완주 알림 등) */
  resultNote?: (outcome: Outcome) => HTMLElement | null;
  /** 결과 창 아래에 놓을 버튼들 */
  resultActions: (outcome: Outcome) => HTMLElement[];
  onEnd: (outcome: Outcome) => void;
}

/** 혼자 하기: 브라우저 안에서 엔진을 바로 돌린다. */
export function localDriver(stage: Stage, emit: (e: MoveEvent) => void, seed = (Math.random() * 2 ** 32) | 0): Driver {
  const game = createGame(stage);
  const rng = mulberry32(seed);
  let startedAt = 0;
  let endedMs = 0;
  // 개발 서버에서만: 화면 확인용으로 지뢰 자리를 들여다볼 수 있게 한다
  if (import.meta.env.DEV) (window as unknown as { __mines: () => ArrayLike<number> | null }).__mines = () => game.mine;
  const send = (opened: Opened[], booms: number[], flag: MoveEvent["flag"]) => {
    if (!startedAt && game.status !== "ready") startedAt = performance.now();
    const over = game.status === "won" || game.status === "lost";
    if (over && !endedMs) endedMs = performance.now() - startedAt;
    emit({
      by: null,
      opened,
      booms,
      flag,
      heartsLeft: game.heartsLeft,
      status: game.status,
      elapsedMs: endedMs || (startedAt ? performance.now() - startedAt : 0),
      mineAt: over ? [...game.mine!].flatMap((m, i) => (m ? [i] : [])) : [],
    });
  };
  return {
    reveal(i) {
      const r = reveal(game, i, rng);
      if (r.opened.length || r.booms.length) send(r.opened, r.booms, null);
    },
    chord(i) {
      const r = chord(game, i);
      if (r.opened.length || r.booms.length) send(r.opened, r.booms, null);
    },
    flag(i) {
      const on = toggleFlag(game, i);
      if (on !== null) send(on ? sweepIfAllFlagged(game, i).opened : [], [], { i, on });
    },
  };
}

/** 도장 칸. 받은 만큼 붉은 낙관이 찍힌다. fresh 번째 도장은 방금 받은 것이라 쿵 찍는다. */
export function sealRow(count: number, fresh = -1, total = 3): HTMLElement {
  return h("div", { class: "seals" }, ...Array.from({ length: total }, (_, k) => h("i", { class: k < count ? (k === fresh ? "seal on fresh" : "seal on") : "seal" })));
}

/** 결과 창과 도감에 함께 쓰는 이야기 묶음. 도장을 모을수록 이야기가 이어진다. 남긴 말이 전하면 그 말로, 아니면 토막 지식으로 끝난다. */
export function storyBlock(figure: Figure, count: number, total = 1): HTMLElement[] {
  const out = [h("p", { class: "summary" }, figure.summary)];
  if (figure.feats.length && (count >= 2 || count >= total)) out.push(h("ul", { class: "feats" }, ...figure.feats.map((f) => h("li", {}, f))));
  if (count >= total) out.push(figure.quoteNote !== "알고 있나요?" ? h("blockquote", {}, `“${figure.quote}”`, h("cite", {}, figure.quoteNote)) : h("blockquote", { class: "fact" }, h("b", {}, `💡 ${figure.quoteNote}`), figure.quote));
  else out.push(h("p", { class: "more" }, `🔒 도장을 ${count === total - 1 ? "하나 더" : "마저"} 모으면 이야기가 이어져요 (${count}/${total})`));
  return out;
}

/** 큰 글자가 화면 한가운데 쿵 떨어졌다 사라진다 */
export function slamBanner(host: HTMLElement, text: string, sub = ""): void {
  const banner = h("div", { class: "banner" }, h("b", {}, text), sub && h("span", {}, sub));
  host.append(banner);
  setTimeout(() => banner.remove(), 2300);
}

export function showHelp(): void {
  event("ui:open:help");
  const close = () => modal.remove();
  const step = (icon: string, title: string, text: string) => h("li", {}, h("i", {}, icon), h("div", {}, h("b", {}, title), h("span", {}, text)));
  const modal = h(
    "div",
    { class: "modal" },
    h(
      "div",
      { class: "help" },
      h("h2", {}, "놀이 방법"),
      h(
        "ul",
        {},
        step("👆", "칸 열기", "칸을 누르면 열려요. 첫 칸은 언제나 안전합니다."),
        step("3", "숫자 읽기", "숫자는 둘레 여덟 칸에 숨은 먹물의 수예요."),
        step("🚩", "깃발 꽂기", "먹물이 있다고 생각한 칸은 길게 누르거나 아래 '깃발'로 바꿔 표시하세요."),
        step("✨", "한꺼번에 열기", "깃발 수가 맞아 반짝이는 숫자를 누르면 남은 이웃 칸이 한 번에 열려요."),
        step("🏁", "깃발로 끝내기", "먹물 자리마다 깃발을 정확히 꽂으면 남은 칸이 한꺼번에 열리며 판이 끝나요."),
        step("♥", "목숨 셋", "먹물을 밟아도 목숨이 남으면 계속할 수 있어요."),
        step("🧭", "길잡이", "길잡이를 켜면 안전한 칸은 파랗게, 위험한 칸은 붉게 보여요. 길잡이 없이 깨면 별을 더 받아요."),
      ),
      button("알겠어요", "btn primary", close),
    ),
  );
  modal.addEventListener("click", (e) => e.target === modal && close());
  document.body.append(modal);
}

const LONG_PRESS_MS = 360;
const RING_MS = 30;

export class GameView {
  readonly el: HTMLElement;
  driver!: Driver;
  private stage: Stage;
  private state: Uint8Array;
  private nums: Uint8Array;
  private heartsLeft: number;
  private status: Status;
  private cells: HTMLElement[] = [];
  private board!: HTMLElement;
  private wrap!: HTMLElement;
  private heartsEl!: HTMLElement;
  private minesEl!: HTMLElement;
  private progressEl!: HTMLElement;
  private timeEl!: HTMLElement;
  private playersEl: HTMLElement | null = null;
  private modeBtn!: HTMLButtonElement;
  private guideBtn: HTMLButtonElement | null = null;
  private legend!: HTMLElement;
  private flagMode = false;
  private guideOn: boolean;
  private usedGuide = false;
  private moves = 0;
  private baseMs = 0;
  private tickFrom = 0;
  private timer = 0;
  private ended = false;
  private freshSeal = false;
  private onResize = () => this.fit();

  constructor(private opts: GameOptions) {
    const { stage } = opts;
    this.stage = stage;
    const size = stage.w * stage.h;
    this.state = Uint8Array.from(opts.initial?.state ?? new Uint8Array(size));
    this.nums = Uint8Array.from(opts.initial?.nums ?? new Uint8Array(size));
    this.heartsLeft = opts.initial?.heartsLeft ?? stage.hearts;
    this.status = opts.initial?.status ?? "ready";
    this.guideOn = save.guide;
    this.usedGuide = this.guideOn;
    this.el = this.build();
    this.baseMs = opts.initial?.elapsedMs ?? 0;
    if (opts.initial?.running) this.startClock();
    if (!save.seenHelp) {
      save.seenHelp = true;
      persist();
      showHelp();
    }
    this.renderAll();
    addEventListener("resize", this.onResize);
    requestAnimationFrame(() => this.fit());
    if (opts.initial && (this.status === "won" || this.status === "lost")) {
      this.ended = true;
      this.finish(opts.initial.mineAt, true);
    }
  }

  destroy(): void {
    removeEventListener("resize", this.onResize);
    clearInterval(this.timer);
  }

  private build(): HTMLElement {
    const { stage } = this;
    // 그림 없는 판(자유 판에서 아직 찾은 그림이 없을 때)은 지도 풍경을 깐다
    const art = stage.item ? [`${stage.item}_sil`, stage.item] : ["map", "map"];
    this.heartsEl = h("div", { class: "hearts" });
    this.minesEl = h("span", {}, "0");
    this.timeEl = h("span", {}, "0:00");
    this.board = h("div", { class: "board", style: `--w:${stage.w};--h:${stage.h}` });
    this.board.append(
      h("div", { class: "board-art", style: `background-image:url(/art/${art[0]}.webp)` }),
      h("div", { class: "board-full", style: `background-image:url(/art/${art[1]}.webp)` }),
    );
    const grid = h("div", { class: "grid" });
    for (let i = 0; i < stage.w * stage.h; i++) {
      const x = i % stage.w;
      const y = Math.floor(i / stage.w);
      const cell = h("div", { class: "c", "data-i": String(i), style: `--id:${(x + y) * 22}ms` });
      if ((x + y) % 2) cell.classList.add("alt");
      this.cells.push(cell);
      grid.append(cell);
    }
    this.board.append(grid);
    // 들어올 때 기와가 비스듬히 차례로 내려앉는다
    if (!this.opts.initial) {
      this.board.classList.add("intro");
      setTimeout(() => this.board.classList.remove("intro"), (stage.w + stage.h) * 22 + 520);
    }
    this.bindInput(grid);
    this.wrap = h("div", { class: "board-wrap" }, this.board);

    this.modeBtn = h("button", { class: "mode", "aria-label": "열기와 깃발 바꾸기" }, h("span", { class: "mode-dig" }, "⛏ 열기"), h("span", { class: "mode-flag" }, "🚩 깃발")) as HTMLButtonElement;
    this.modeBtn.addEventListener("click", () => {
      this.flagMode = !this.flagMode;
      this.modeBtn.classList.toggle("flag", this.flagMode);
      sfx.tap();
    });
    this.legend = h("div", { class: "legend" }, h("i", { class: "lg-safe" }), "안전", h("i", { class: "lg-low" }), h("i", { class: "lg-mid" }), h("i", { class: "lg-high" }), "위험도", h("i", { class: "lg-best" }), "추천", h("i", { class: "lg-mine" }), "먹물");
    const footer = h("footer", { class: "game-foot" }, this.modeBtn);
    this.guideBtn = h("button", { class: "pill guide-btn" }, "🧭 길잡이") as HTMLButtonElement;
    this.guideBtn.addEventListener("click", () => {
      this.guideOn = !this.guideOn;
      save.guide = this.guideOn;
      persist();
      if (this.guideOn) this.usedGuide = true;
      event(`setting:guide:${this.guideOn ? "on" : "off"}:in_game`);
      sfx.tap();
      this.renderGuide();
    });
    footer.append(this.guideBtn);
    if (this.opts.onEmote) {
      const emotes = h("div", { class: "emotes" });
      EMOTES.forEach((emoji, k) => {
        const b = h("button", { class: "emote" }, emoji);
        b.addEventListener("click", () => this.opts.onEmote!(k));
        emotes.append(b);
      });
      footer.append(emotes);
    }

    const back = h("button", { class: "icon-btn", "aria-label": "나가기" }, "←");
    back.addEventListener("click", () => {
      sfx.tap();
      if (!this.ended && this.status === "playing") this.opts.onQuit?.(this.progress(), this.moves);
      this.opts.onExit();
    });
    const head = h(
      "header",
      { class: "game-head" },
      back,
      h(
        "div",
        { class: "game-title" },
        h("small", {}, this.opts.label ?? `${CHAPTERS[stage.chapter].short} · ${this.opts.stageNo}번째 ${CHAPTERS[stage.chapter].noun}`),
        h("b", { class: "riddle" }, stage.item ? (seals(stage.item) ? figureById(stage.item).name : figureById(stage.item).riddle) : `${stage.w}×${stage.h} · 먹물 ${stage.mines}`),
      ),
      button("?", "icon-btn small", () => (sfx.tap(), showHelp())),
      this.heartsEl,
    );
    this.progressEl = h("span", {}, "0%");
    const stats = h("div", { class: "stats" }, h("div", { class: "stat" }, h("i", { class: "ink", title: "남은 먹물" }), this.minesEl), h("div", { class: "stat" }, "⏱ ", this.timeEl), h("div", { class: "stat shine", title: "밝혀낸 넓이" }, "✨ ", this.progressEl));
    const root = h("section", { class: "screen game" }, head, stats);
    if (this.opts.players) {
      this.playersEl = h("div", { class: "players" });
      root.append(this.playersEl);
      this.setPlayers(this.opts.players);
    }
    root.append(this.wrap, this.legend, footer);
    return root;
  }

  private bindInput(grid: HTMLElement): void {
    let pressed = -1;
    let handled = false;
    let hold = 0;
    let startX = 0;
    let startY = 0;
    const indexOf = (e: Event): number => {
      const target = (e.target as HTMLElement).closest<HTMLElement>(".c");
      return target ? Number(target.dataset.i) : -1;
    };
    const release = () => {
      clearTimeout(hold);
      if (pressed >= 0) this.cells[pressed].classList.remove("press");
      pressed = -1;
    };
    grid.addEventListener("contextmenu", (e) => e.preventDefault());
    grid.addEventListener("pointerdown", (e) => {
      const i = indexOf(e);
      if (i < 0 || this.ended) return;
      if (e.button === 2) {
        handled = true;
        this.moves++;
        this.driver.flag(i);
        return;
      }
      pressed = i;
      handled = false;
      startX = e.clientX;
      startY = e.clientY;
      this.cells[i].classList.add("press");
      hold = window.setTimeout(() => {
        if (pressed !== i || this.state[i] === OPEN) return;
        handled = true;
        vibrate(12);
        this.moves++;
        this.driver.flag(i);
        this.cells[i].classList.remove("press");
      }, LONG_PRESS_MS);
    });
    grid.addEventListener("pointermove", (e) => {
      if (pressed >= 0 && Math.hypot(e.clientX - startX, e.clientY - startY) > 14) release();
    });
    grid.addEventListener("pointerup", (e) => {
      const i = indexOf(e);
      const ok = i === pressed && !handled && e.button !== 2;
      release();
      if (!ok || this.ended) return;
      this.moves++;
      if (this.state[i] === OPEN) this.driver.chord(i);
      else if (this.flagMode) this.driver.flag(i);
      else if (this.state[i] === HIDDEN) this.driver.reveal(i);
    });
    grid.addEventListener("pointercancel", release);
    grid.addEventListener("pointerleave", release);
  }

  private fit(): void {
    const { w, h: rows } = this.stage;
    const box = this.wrap.getBoundingClientRect();
    const cell = Math.floor(Math.max(14, Math.min((box.width - 18) / w, (box.height - 18) / rows, 58)));
    this.board.style.setProperty("--cell", `${cell}px`);
  }

  private startClock(): void {
    if (this.timer) return;
    this.tickFrom = performance.now();
    this.timer = window.setInterval(() => (this.timeEl.textContent = formatTime(this.now())), 250);
  }

  private now(): number {
    return this.baseMs + (this.timer ? performance.now() - this.tickFrom : 0);
  }

  private renderCell(i: number): void {
    const cell = this.cells[i];
    const s = this.state[i];
    const keep = cell.classList.contains("alt") ? "c alt" : "c";
    cell.className = keep + (s === OPEN ? ` o n${this.nums[i]}` : s === FLAG ? " f" : s === BOOM ? " b" : "");
    cell.textContent = s === OPEN && this.nums[i] ? String(this.nums[i]) : "";
  }

  private renderAll(): void {
    for (let i = 0; i < this.cells.length; i++) this.renderCell(i);
    this.renderHud();
    this.renderGuide();
  }

  private progress(): number {
    let open = 0;
    for (const s of this.state) if (s === OPEN) open++;
    return Math.floor((open / (this.state.length - this.stage.mines)) * 100);
  }

  private renderHud(): void {
    this.heartsEl.replaceChildren(...Array.from({ length: this.stage.hearts }, (_, k) => h("span", { class: k < this.heartsLeft ? "heart" : "heart gone" }, "♥")));
    let left = this.stage.mines;
    for (const s of this.state) if (s === FLAG || s === BOOM) left--;
    this.minesEl.textContent = String(left);
    const percent = this.progress();
    if (this.progressEl.textContent !== `${percent}%`) {
      this.progressEl.textContent = `${percent}%`;
      this.progressEl.parentElement!.classList.remove("tick");
      void this.progressEl.offsetWidth;
      this.progressEl.parentElement!.classList.add("tick");
    }
    // 거의 다 밝혔으면 액자가 빛나기 시작한다
    this.board.classList.toggle("near", percent >= 85 && this.status === "playing");
    this.timeEl.textContent = formatTime(this.now());
    // 깃발 수가 맞아 한꺼번에 열 수 있는 숫자는 반짝여서 알려 준다
    const { w, h: rows } = this.stage;
    for (let i = 0; i < this.cells.length; i++) {
      let ready = false;
      if (this.state[i] === OPEN && this.nums[i] > 0 && this.status === "playing") {
        const around = neighbors(w, rows, i);
        ready = around.some((n) => this.state[n] === HIDDEN) && around.filter((n) => this.state[n] === FLAG || this.state[n] === BOOM).length === this.nums[i];
      }
      this.cells[i].classList.toggle("rdy", ready);
    }
  }

  /** 길잡이: 닫힌 칸을 지뢰 확률에 따라 색칠한다. 파랑 = 안전, 초록→주황 = 위험도, 빨강 = 먹물 */
  private renderGuide(): void {
    this.guideBtn?.classList.toggle("on", this.guideOn);
    this.legend.classList.toggle("show", this.guideOn);
    const active = this.guideOn && this.status === "playing";
    const solution = active ? solve(toView(this.stage.w, this.stage.h, this.stage.mines, this.state, this.nums)) : null;
    for (let i = 0; i < this.cells.length; i++) {
      const cell = this.cells[i];
      const p = solution && this.state[i] !== OPEN && this.state[i] !== BOOM ? solution.prob[i] : NaN;
      if (Number.isNaN(p)) {
        delete cell.dataset.g;
        cell.style.removeProperty("--g");
        continue;
      }
      cell.dataset.g = p === 0 ? "safe" : p === 1 ? "mine" : i === solution!.best ? "best" : "u";
      // 위험할수록 초록(140) → 노랑 → 주황(20)
      cell.style.setProperty("--g", `hsl(${Math.round(140 - 120 * p)} ${Math.round(55 + 30 * p)}% ${Math.round(62 - 8 * p)}%)`);
    }
  }

  setPlayers(players: PlayerInfo[]): void {
    this.playersEl?.replaceChildren(
      ...players.map((p) => h("div", { class: p.online ? "player" : "player away", style: `--pc:${p.color}`, "data-id": p.id }, h("i", {}), h("span", {}, p.name), h("b", {}, String(p.opened)))),
    );
  }

  showEmote(player: PlayerInfo, e: number): void {
    const chip = this.playersEl?.querySelector<HTMLElement>(`[data-id="${CSS.escape(player.id)}"]`);
    if (!chip) return;
    const bubble = h("em", { class: "bubble" }, EMOTES[e] ?? "👍");
    chip.append(bubble);
    setTimeout(() => bubble.remove(), 1600);
  }

  apply(e: MoveEvent): void {
    if (this.ended) return;
    this.status = e.status;
    if (e.status !== "ready") this.startClock();
    if (e.flag) {
      this.state[e.flag.i] = e.flag.on ? FLAG : HIDDEN;
      this.renderCell(e.flag.i);
      if (e.flag.on) {
        this.cells[e.flag.i].classList.add("pop");
        const rect = this.cells[e.flag.i].getBoundingClientRect();
        sparkle(rect.left + rect.width / 2, rect.top + rect.height / 2, 4);
        sfx.flag();
      } else sfx.unflag();
    }
    if (e.opened.length) funnel("first_open");
    const rings = new Set<number>();
    for (const o of e.opened) {
      this.state[o.i] = OPEN;
      this.nums[o.i] = o.n;
      this.renderCell(o.i);
      const cell = this.cells[o.i];
      cell.style.setProperty("--d", `${o.d * RING_MS}ms`);
      cell.style.setProperty("--by", e.by?.color ?? "#fff3c4");
      cell.classList.add("opening");
      rings.add(o.d);
    }
    [...rings].sort((a, b) => a - b).slice(0, 16).forEach((ring) => sfx.open(ring, (ring * RING_MS) / 1000));
    if (e.opened.length >= 6) this.combo(e.opened);
    for (const i of e.booms) {
      this.state[i] = BOOM;
      this.renderCell(i);
      this.cells[i].classList.add("pop");
    }
    if (e.booms.length) {
      sfx.boom();
      vibrate([40, 50, 40]);
      this.el.classList.remove("shake");
      void this.el.offsetWidth;
      this.el.classList.add("shake");
      const hurt = h("div", { class: "hurt" });
      this.el.append(hurt);
      setTimeout(() => hurt.remove(), 700);
      const rect = this.cells[e.booms[0]].getBoundingClientRect();
      burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 26, ["#2f2b52", "#5b56a0", "#8f8ad0"], 240);
    }
    this.heartsLeft = e.heartsLeft;
    this.renderHud();
    this.renderGuide();
    if (e.status === "won" || e.status === "lost") {
      this.ended = true;
      this.baseMs = e.elapsedMs;
      clearInterval(this.timer);
      this.timer = 0;
      this.timeEl.textContent = formatTime(e.elapsedMs);
      this.finish(e.mineAt, false);
    }
  }

  /** 한 번에 많이 열렸을 때: 누른 자리에서 숫자가 솟고 판이 한 번 들썩인다 */
  private combo(opened: Opened[]): void {
    const origin = opened.reduce((a, b) => (b.d < a.d ? b : a));
    const rect = this.cells[origin.i].getBoundingClientRect();
    const host = this.el.getBoundingClientRect();
    const size = opened.length;
    const pop = h("div", { class: size >= 30 ? "combo huge" : size >= 15 ? "combo big" : "combo", style: `left:${rect.left - host.left + rect.width / 2}px;top:${rect.top - host.top}px` }, size >= 30 ? `대박! +${size}` : size >= 15 ? `시원하다! +${size}` : `+${size}`);
    this.el.append(pop);
    setTimeout(() => pop.remove(), 1100);
    sparkle(rect.left + rect.width / 2, rect.top + rect.height / 2, Math.min(18, 6 + size / 3));
    sfx.combo(size);
    if (size >= 15) {
      this.board.classList.remove("thump");
      void this.board.offsetWidth;
      this.board.classList.add("thump");
    }
  }

  private stars(): number {
    const lost = this.stage.hearts - this.heartsLeft;
    if (lost === 0 && !this.usedGuide) return 3;
    return lost <= 1 ? 2 : 1;
  }

  private finish(mineAt: number[], instant: boolean): void {
    const won = this.status === "won";
    const outcome: Outcome = { won, stars: won ? this.stars() : 0, ms: this.baseMs, lost: this.stage.hearts - this.heartsLeft, guide: this.usedGuide, progress: this.progress(), moves: this.moves };
    this.el.classList.add("ended");
    requestAnimationFrame(() => this.fit());
    for (const cell of this.cells) delete cell.dataset.g;
    this.legend.classList.remove("show");
    this.freshSeal = won && !instant && !!this.stage.item && !save.records[this.stage.id];
    if (!instant) this.opts.onEnd(outcome);
    const hiddenMines = mineAt.filter((i) => this.state[i] !== BOOM);
    const step = instant ? 0 : Math.min(70, 900 / Math.max(1, hiddenMines.length));
    hiddenMines.forEach((i, k) => {
      setTimeout(() => {
        this.cells[i].className = `${this.cells[i].classList.contains("alt") ? "c alt" : "c"} ${won ? "caught" : "b"} pop`;
        if (won && !instant) sfx.caught(k % 10);
      }, k * step);
    });
    const afterMines = hiddenMines.length * step + (instant ? 0 : 350);
    if (!won) {
      if (!instant) sfx.lose();
      this.el.classList.add("lost");
      this.board.append(h("i", { class: "ink splat" }));
      setTimeout(() => this.showResult(outcome), afterMines + (instant ? 0 : 700));
      return;
    }
    if (instant) {
      this.board.classList.add("reveal");
      this.showResult(outcome);
      return;
    }
    const { w, h: rows } = this.stage;
    // 1) 남은 기와와 숫자가 가운데에서부터 바깥으로 날아간다
    setTimeout(() => {
      this.cells.forEach((cell, i) => cell.style.setProperty("--fd", `${Math.round(Math.hypot((i % w) - w / 2, Math.floor(i / w) - rows * 0.42) * 26)}ms`));
      this.board.classList.add("sweep");
      sfx.whoosh();
    }, afterMines);
    // 2) 빛이 번지며 그림이 색을 되찾고, 액자가 솟구치고, 큰 글자가 떨어진다
    const revealAt = afterMines + 520;
    setTimeout(() => {
      this.board.classList.add("reveal");
      this.wrap.classList.add("glory");
      sfx.win();
      sfx.slam();
      vibrate([20, 40, 20, 40, 60]);
      const rect = this.board.getBoundingClientRect();
      burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 110, ["#f2c14e", "#fff3c4", "#ff9f7a", "#8fe3d4"], 520);
      petals(50);
      confetti(70);
      slamBanner(this.el, this.stage.item ? "찾았다!" : "성공!", this.stage.item ? figureById(this.stage.item).name : "");
      // 3) 액자 둘레에서 불꽃이 이어 터진다
      for (let k = 0; k < 6; k++) {
        setTimeout(() => {
          firework(rect.left + rect.width * (0.1 + Math.random() * 0.8), rect.top + rect.height * (0.08 + Math.random() * 0.5));
          sfx.firework();
        }, 380 + k * 300);
      }
    }, revealAt);
    setTimeout(() => this.showResult(outcome), revealAt + 2700);
  }

  private showResult(outcome: Outcome): void {
    const { stage } = this;
    const noun = stage.item ? CHAPTERS[stage.chapter].noun : "그림";
    const sheet = h("div", { class: outcome.won ? "sheet win" : "sheet lose" });
    if (outcome.won) {
      const stars = h("div", { class: "stars big" });
      for (let k = 0; k < 3; k++) {
        const star = h("span", { class: k < outcome.stars ? "star on" : "star", style: `--k:${k}` }, "★");
        stars.append(star);
        if (k < outcome.stars)
          setTimeout(() => {
            sfx.star(k);
            const rect = star.getBoundingClientRect();
            sparkle(rect.left + rect.width / 2, rect.top + rect.height / 2, 12);
          }, 760 + k * 260);
      }
      const peek = h("button", { class: "peek" }, `${noun} 감상하기 ▾`);
      peek.addEventListener("click", () => {
        const folded = sheet.classList.toggle("folded");
        peek.textContent = folded ? "이야기 보기 ▴" : `${noun} 감상하기 ▾`;
      });
      const clock = h("span", {}, "⏱ 0:00");
      const meta = h("div", { class: "result-meta" }, clock, this.usedGuide ? " · 🧭 길잡이 사용" : "");
      // 걸린 시간이 0 에서부터 빠르게 올라간다
      const from = performance.now() + 500;
      const count = (now: number) => {
        const t = Math.max(0, Math.min(1, (now - from) / 700));
        clock.textContent = `⏱ ${formatTime(outcome.ms * t)}`;
        if (t < 1 && clock.isConnected) requestAnimationFrame(count);
      };
      requestAnimationFrame(count);
      sheet.append(peek);
      const note = this.opts.resultNote?.(outcome);
      if (note) sheet.append(note);
      if (this.opts.resultBody) sheet.append(...this.opts.resultBody(outcome), stars, meta);
      else {
        const figure = figureById(stage.item);
        const count = seals(stage.item);
        const total = 1;
        const fresh = this.freshSeal ? stage.round : -1;
        if (fresh >= 0)
          setTimeout(() => {
            sfx.stamp();
            vibrate(30);
            sheet.classList.add("stamped");
            const rect = sheet.querySelector(".seal.fresh")?.getBoundingClientRect();
            if (rect) burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 16, ["#e8402f", "#ff9f7a", "#fff3c4"], 200);
          }, 720);
        sheet.append(
          h("div", { class: "found" }, total === 1 ? `새 ${noun}을 찾았어요!` : count >= total ? `${noun} 완성!` : `${noun}을 되찾았어요!`),
          h("h2", { class: "brush" }, figure.name, h("small", {}, figure.hanja)),
          h("div", { class: "years" }, `${figure.years} · ${figure.title}`),
          sealRow(count, fresh, total),
          stars,
          meta,
          ...storyBlock(figure, count, total),
        );
      }
    } else {
      sheet.append(h("i", { class: "ink tease" }), h("h2", {}, "앗, 먹물이 번졌어요!"), h("p", { class: "summary" }, `${noun}은 아직 타일 아래에 있어요. 숫자를 천천히 읽으면 길이 보입니다.`));
    }
    sheet.append(h("div", { class: "actions" }, ...this.opts.resultActions(outcome)));
    this.el.append(sheet);
    requestAnimationFrame(() => {
      sheet.classList.add("in");
      // 가로 화면에서는 결과 창이 옆에 서면서 판이 놓일 자리가 줄어든다
      this.fit();
    });
  }
}
