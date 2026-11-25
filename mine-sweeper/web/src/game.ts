// 판 화면. 혼자 하기와 협동이 같은 화면을 쓰고, 칸을 여는 주체(Driver)만 다르다.
import { BOOM, FLAG, HIDDEN, OPEN, chord, createGame, mulberry32, reveal, toView, toggleFlag, type Opened, type Status } from "../../engine/board";
import { EMOTES, type PlayerInfo } from "../../engine/protocol";
import { solve } from "../../engine/solver";
import type { Stage } from "../../engine/stages";
import { sfx, vibrate } from "./audio";
import { figureById } from "./content";
import { h } from "./dom";
import { burst, petals } from "./fx";
import { formatTime, save, persist } from "./store";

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
}

export interface GameOptions {
  stage: Stage;
  stageNo: number;
  initial?: Initial;
  /** 협동이면 함께하는 사람들. 혼자면 생략 */
  players?: PlayerInfo[];
  onEmote?: (e: number) => void;
  onExit: () => void;
  /** 결과 창 아래에 놓을 버튼들 */
  resultActions: (outcome: Outcome) => HTMLElement[];
  onEnd: (outcome: Outcome) => void;
}

/** 혼자 하기: 브라우저 안에서 엔진을 바로 돌린다. */
export function localDriver(stage: Stage, emit: (e: MoveEvent) => void): Driver {
  const game = createGame(stage);
  const rng = mulberry32((Math.random() * 2 ** 32) | 0);
  let startedAt = 0;
  let endedMs = 0;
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
      if (on !== null) send([], [], { i, on });
    },
  };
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
  private timeEl!: HTMLElement;
  private playersEl: HTMLElement | null = null;
  private modeBtn!: HTMLButtonElement;
  private guideBtn: HTMLButtonElement | null = null;
  private legend!: HTMLElement;
  private flagMode = false;
  private guideOn: boolean;
  private usedGuide = false;
  private baseMs = 0;
  private tickFrom = 0;
  private timer = 0;
  private ended = false;
  private onResize = () => this.fit();

  constructor(private opts: GameOptions) {
    const { stage } = opts;
    this.stage = stage;
    const size = stage.w * stage.h;
    this.state = Uint8Array.from(opts.initial?.state ?? new Uint8Array(size));
    this.nums = Uint8Array.from(opts.initial?.nums ?? new Uint8Array(size));
    this.heartsLeft = opts.initial?.heartsLeft ?? stage.hearts;
    this.status = opts.initial?.status ?? "ready";
    this.guideOn = stage.guide && save.guide;
    this.usedGuide = this.guideOn;
    this.el = this.build();
    this.baseMs = opts.initial?.elapsedMs ?? 0;
    if (opts.initial?.running) this.startClock();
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
    const figure = figureById(stage.id);
    this.heartsEl = h("div", { class: "hearts" });
    this.minesEl = h("span", {}, "0");
    this.timeEl = h("span", {}, "0:00");
    this.board = h("div", { class: "board", style: `--w:${stage.w};--h:${stage.h}` });
    this.board.append(
      h("div", { class: "board-art", style: `background-image:url(/art/${stage.id}_sil.webp)` }),
      h("div", { class: "board-full", style: `background-image:url(/art/${stage.id}.webp)` }),
    );
    const grid = h("div", { class: "grid" });
    for (let i = 0; i < stage.w * stage.h; i++) {
      const x = i % stage.w;
      const y = Math.floor(i / stage.w);
      const cell = h("div", { class: "c", "data-i": String(i) });
      if ((x + y) % 2) cell.classList.add("alt");
      this.cells.push(cell);
      grid.append(cell);
    }
    this.board.append(grid);
    this.bindInput(grid);
    this.wrap = h("div", { class: "board-wrap" }, this.board);

    this.modeBtn = h("button", { class: "mode", "aria-label": "열기와 깃발 바꾸기" }, h("span", { class: "mode-dig" }, "⛏ 열기"), h("span", { class: "mode-flag" }, "🚩 깃발")) as HTMLButtonElement;
    this.modeBtn.addEventListener("click", () => {
      this.flagMode = !this.flagMode;
      this.modeBtn.classList.toggle("flag", this.flagMode);
      sfx.tap();
    });
    this.legend = h("div", { class: "legend" }, h("i", { class: "lg-safe" }), "안전", h("i", { class: "lg-low" }), h("i", { class: "lg-mid" }), h("i", { class: "lg-high" }), "위험도", h("i", { class: "lg-best" }), "추천", h("i", { class: "lg-mine" }), "도깨비");
    const footer = h("footer", { class: "game-foot" }, this.modeBtn);
    if (stage.guide) {
      this.guideBtn = h("button", { class: "pill guide-btn" }, "🧭 길잡이") as HTMLButtonElement;
      this.guideBtn.addEventListener("click", () => {
        this.guideOn = !this.guideOn;
        save.guide = this.guideOn;
        persist();
        if (this.guideOn) this.usedGuide = true;
        sfx.tap();
        this.renderGuide();
      });
      footer.append(this.guideBtn);
    } else {
      footer.append(h("div", { class: "pill off", title: "쉬운 임무에서만 쓸 수 있어요" }, "🧭 길잡이 없음"));
    }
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
      this.opts.onExit();
    });
    const head = h(
      "header",
      { class: "game-head" },
      back,
      h("div", { class: "game-title" }, h("small", {}, `${this.opts.stageNo}번째 초상`), h("b", { class: "riddle" }, figure.riddle)),
      this.heartsEl,
    );
    const stats = h("div", { class: "stats" }, h("div", { class: "stat" }, h("img", { src: "/art/dokkaebi.webp", alt: "남은 도깨비" }), this.minesEl), h("div", { class: "stat" }, "⏱ ", this.timeEl));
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
    const cell = Math.floor(Math.max(18, Math.min((box.width - 8) / w, (box.height - 8) / rows, 58)));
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

  private renderHud(): void {
    this.heartsEl.replaceChildren(...Array.from({ length: this.stage.hearts }, (_, k) => h("span", { class: k < this.heartsLeft ? "heart" : "heart gone" }, "♥")));
    let left = this.stage.mines;
    for (const s of this.state) if (s === FLAG || s === BOOM) left--;
    this.minesEl.textContent = String(left);
    this.timeEl.textContent = formatTime(this.now());
  }

  /** 길잡이: 닫힌 칸을 지뢰 확률에 따라 색칠한다. 파랑 = 안전, 초록→주황 = 위험도, 빨강 = 도깨비 */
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
        sfx.flag();
      } else sfx.unflag();
    }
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
      const rect = this.cells[e.booms[0]].getBoundingClientRect();
      burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 26, ["#7fd8ff", "#4cc9f0", "#fff"], 240);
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

  private stars(): number {
    const lost = this.stage.hearts - this.heartsLeft;
    if (lost === 0 && !this.usedGuide) return 3;
    return lost <= 1 ? 2 : 1;
  }

  private finish(mineAt: number[], instant: boolean): void {
    const won = this.status === "won";
    const outcome: Outcome = { won, stars: won ? this.stars() : 0, ms: this.baseMs };
    this.el.classList.add("ended");
    for (const cell of this.cells) delete cell.dataset.g;
    this.legend.classList.remove("show");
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
      setTimeout(() => this.showResult(outcome), afterMines + 300);
      return;
    }
    setTimeout(() => {
      this.board.classList.add("reveal");
      if (!instant) {
        sfx.win();
        vibrate([20, 40, 20, 40, 60]);
        const rect = this.board.getBoundingClientRect();
        burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 90, ["#f2c14e", "#fff3c4", "#ff9f7a", "#8fe3d4"], 460);
        petals(60);
      }
    }, afterMines);
    setTimeout(() => this.showResult(outcome), afterMines + (instant ? 0 : 2600));
  }

  private showResult(outcome: Outcome): void {
    const figure = figureById(this.stage.id);
    const sheet = h("div", { class: outcome.won ? "sheet win" : "sheet lose" });
    if (outcome.won) {
      const stars = h("div", { class: "stars big" });
      for (let k = 0; k < 3; k++) {
        const star = h("span", { class: k < outcome.stars ? "star on" : "star", style: `--k:${k}` }, "★");
        stars.append(star);
        if (k < outcome.stars) setTimeout(() => sfx.star(k), 350 + k * 260);
      }
      const peek = h("button", { class: "peek" }, "초상 감상하기 ▾");
      peek.addEventListener("click", () => {
        const folded = sheet.classList.toggle("folded");
        peek.textContent = folded ? "이야기 보기 ▴" : "초상 감상하기 ▾";
      });
      sheet.append(
        peek,
        h("div", { class: "found" }, "초상을 되찾았어요!"),
        h("h2", { class: "brush" }, figure.name, h("small", {}, figure.hanja)),
        h("div", { class: "years" }, `${figure.years} · ${figure.title}`),
        stars,
        h("div", { class: "result-meta" }, `⏱ ${formatTime(outcome.ms)}`, this.usedGuide ? " · 🧭 길잡이 사용" : ""),
        h("p", { class: "summary" }, figure.summary),
        h("ul", { class: "feats" }, ...figure.feats.map((f) => h("li", {}, f))),
        h("blockquote", {}, `“${figure.quote}”`, h("cite", {}, figure.quoteNote)),
      );
    } else {
      sheet.append(h("img", { class: "tease", src: "/art/dokkaebi.webp", alt: "" }), h("h2", {}, "도깨비 장난에 당했어요!"), h("p", { class: "summary" }, "초상은 아직 실루엣 속에 있어요. 숫자를 천천히 읽으면 길이 보입니다."));
    }
    sheet.append(h("div", { class: "actions" }, ...this.opts.resultActions(outcome)));
    this.el.append(sheet);
    requestAnimationFrame(() => sheet.classList.add("in"));
  }
}
