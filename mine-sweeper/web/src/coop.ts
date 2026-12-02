// 협동(최대 4인): 방을 만들거나 코드로 들어가 같은 판을 함께 푼다. 판의 진행은 서버가 정한다.
import { MAX_PLAYERS, type ClientMsg, type PlayerInfo, type RoomSnap, type ServerMsg } from "../../engine/protocol";
import { ALL_ITEMS, STAGES, stageById } from "../../engine/stages";
import { sfx, syncMusic } from "./audio";
import { CHAPTERS, figureById, randomName } from "./content";
import { button, h, toast } from "./dom";
import { GameView, type Driver } from "./game";
import { warn } from "./monitor";
import { progressed } from "./games";
import { event, stageQuit } from "./track";
import { itemNo, show, showTitle, thumb } from "./main";
import { isUnlocked, persist, recordClear, save, seals } from "./store";

declare const __SERVER__: string;
/** 협동 방 서버. 웹은 지금 주소, 앱은 kmine.zowoo.uk */
const SERVER = __SERVER__ || location.origin;

let socket: WebSocket | null = null;
let room: RoomSnap | null = null;
let view: GameView | null = null;
let viewRound = -1;
let closing = false;
let retries = 0;

const send = (msg: ClientMsg) => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify(msg));

const driver: Driver = {
  reveal: (i) => send({ t: "reveal", i }),
  chord: (i) => send({ t: "chord", i }),
  flag: (i) => send({ t: "flag", i }),
};

function quit(): void {
  closing = true;
  socket?.close();
  socket = null;
  room = null;
  view = null;
  viewRound = -1;
  history.replaceState(null, "", location.pathname);
  showTitle();
}

export function openCoop(code: string | null): void {
  closing = false;
  retries = 0;
  if (code) return connect(code);
  const name = h("input", { class: "field", maxlength: "12", value: save.name, "aria-label": "닉네임" }) as HTMLInputElement;
  const codeInput = h("input", { class: "field code", maxlength: "5", placeholder: "방 코드", autocapitalize: "characters", "aria-label": "방 코드" }) as HTMLInputElement;
  const keepName = () => {
    save.name = name.value.trim() || randomName();
    persist();
  };
  const create = button("방 만들기", "btn primary", async () => {
    sfx.tap();
    syncMusic();
    keepName();
    event("coop:create_tap");
    create.disabled = true;
    try {
      const response = await fetch(`${SERVER}/api/rooms`, { method: "POST" });
      if (!response.ok) throw new Error(String(response.status));
      connect(((await response.json()) as { code: string }).code);
    } catch {
      create.disabled = false;
      event("coop:create_fail");
      toast("방을 만들지 못했어요. 잠시 뒤 다시 해 주세요.");
    }
  });
  const join = button("들어가기", "btn", () => {
    sfx.tap();
    syncMusic();
    keepName();
    const value = codeInput.value.trim().toUpperCase();
    if (value.length !== 5) return (event("coop:join_bad_code"), toast("방 코드 다섯 글자를 넣어 주세요"));
    event("coop:join_tap");
    connect(value);
  });
  show(
    h(
      "section",
      { class: "screen coop-entry" },
      h("header", { class: "bar" }, button("←", "icon-btn", () => (sfx.tap(), showTitle())), h("div", { class: "bar-title" }, h("small", {}, "함께하기"), h("b", {}, "넷이서 그림 찾기")), h("span", {})),
      h(
        "div",
        { class: "panel" },
        h("label", {}, "닉네임", name),
        create,
        h("div", { class: "or" }, "또는 친구의 방으로"),
        h("div", { class: "row" }, codeInput, join),
        h("p", { class: "hint-line" }, "같은 판을 최대 4명이 함께 풀어요. 목숨은 모두가 나눠 씁니다."),
      ),
    ),
  );
}

function connect(code: string): void {
  const ws = new WebSocket(`${SERVER.replace(/^http/, "ws")}/api/rooms/${code}/ws?uid=${encodeURIComponent(save.uid)}&name=${encodeURIComponent(save.name)}`);
  socket = ws;
  ws.addEventListener("message", (event) => onMessage(JSON.parse(String(event.data)) as ServerMsg));
  ws.addEventListener("close", () => {
    if (closing || socket !== ws) return;
    if (room && retries++ < 4) {
      toast("연결이 끊겼어요. 다시 잇는 중…");
      setTimeout(() => !closing && connect(code), 800 * retries);
      return;
    }
    if (room) toast("연결이 끊겼어요");
    event(`coop:disconnect:${room ? room.phase : "before_join"}`, retries);
    if (room) warn("coop-disconnected", { retries, online: Number(navigator.onLine) });
    quit();
  });
}

function onMessage(msg: ServerMsg): void {
  if (msg.t === "error") {
    closing = true;
    event(`coop:join_error:${msg.code}`);
    toast(msg.code === "full" ? "방이 가득 찼어요 (최대 4명)" : "없는 방이에요. 코드를 확인해 주세요.");
    socket = null;
    room = null;
    history.replaceState(null, "", location.pathname);
    openCoop(null);
    return;
  }
  if (msg.t === "snap") {
    const before = room?.players.length ?? 0;
    if (!room) event(msg.room.host === msg.room.you ? "coop:create" : "coop:join");
    room = msg.room;
    retries = 0;
    history.replaceState(null, "", `?room=${room.code}`);
    if (room.players.length > before && before > 0) sfx.join();
    if (room.phase === "lobby" || !room.game) {
      view = null;
      viewRound = -1;
      return showLobby(room);
    }
    if (!view || viewRound !== room.round) return startRound(room);
    view.setPlayers(room.players);
    return;
  }
  if (!room || !view) return;
  if (msg.t === "emote") {
    const player = room.players.find((p) => p.id === msg.by);
    if (player) view.showEmote(player, msg.e);
    return;
  }
  room.players = msg.players;
  if (msg.status === "won" || msg.status === "lost") room.phase = msg.status;
  view.setPlayers(msg.players);
  view.apply({
    by: msg.players.find((p) => p.id === msg.by) ?? null,
    opened: msg.opened.map(([i, n, d]) => ({ i, n, d })),
    booms: msg.booms,
    flag: msg.flag,
    heartsLeft: msg.heartsLeft,
    status: msg.status,
    elapsedMs: msg.elapsedMs,
    mineAt: msg.mineAt,
  });
}

function startRound(snap: RoomSnap): void {
  const stage = stageById(snap.stageId)!;
  const game = snap.game!;
  viewRound = snap.round;
  event(`coop:round_start:${snap.players.length}p`, snap.round);
  view = new GameView({
    stage,
    stageNo: itemNo(stage.item),
    initial: game,
    players: snap.players,
    onEmote: (e) => send({ t: "emote", e }),
    onExit: quit,
    onQuit: (progress, moves) => stageQuit(stage, "coop", progress, moves),
    onEnd: (outcome) => {
      event(`coop:${outcome.won ? "clear" : "fail"}:${snap.players.length}p`, Math.round(outcome.ms / 1000));
      event(`coop:${outcome.won ? "clear" : "fail"}_progress:${stage.w}x${stage.h}`, outcome.progress);
      if (!outcome.won) return;
      recordClear(stage.id, outcome.stars, outcome.ms);
      save.coopClears++;
      persist();
      progressed();
    },
    resultActions: () => {
      const players: PlayerInfo[] = room?.players ?? [];
      const top = Math.max(1, ...players.map((p) => p.opened));
      const board = h(
        "div",
        { class: "contrib" },
        ...players.map((p) => h("div", { class: "contrib-row", style: `--pc:${p.color};--w:${(p.opened / top) * 100}%` }, h("span", {}, p.name), h("i", {}), h("b", {}, `${p.opened}칸${p.booms ? ` · 먹물 ${p.booms}` : ""}`))),
      );
      if (room?.host !== room?.you) return [board, h("p", { class: "hint-line" }, "방장이 다음 판을 고르고 있어요…"), button("나가기", "btn ghost", quit)];
      return [board, button("같은 판 다시", "btn primary", () => (event("coop:again"), send({ t: "start" }))), button("대기실로", "btn", () => send({ t: "lobby" })), button("나가기", "btn ghost", quit)];
    },
  });
  view.driver = driver;
  const current = view;
  show(view.el, () => current.destroy());
}

function showLobby(snap: RoomSnap): void {
  const isHost = snap.host === snap.you;
  const slots = Array.from({ length: MAX_PLAYERS }, (_, k) => {
    const p = snap.players[k];
    return p
      ? h("div", { class: "slot", style: `--pc:${p.color}` }, h("i", {}), h("span", {}, p.name), p.id === snap.host && h("em", {}, "방장"), p.id === snap.you && h("em", { class: "me" }, "나"))
      : h("div", { class: "slot empty" }, "빈 자리");
  });
  const stages = h("div", { class: "stage-pick" });
  const chosen = stageById(snap.stageId)!;
  ALL_ITEMS.forEach((item) => {
    // 방장이 혼자 하기에서 연 곳까지만 고를 수 있다(스포일러 방지). 그림마다 방장이 다음에 깰 판이 걸린다.
    const index = STAGES.findIndex((s) => s.item === item);
    const stage = STAGES[index];
    const open = isUnlocked(index);
    // 그림이 백 개가 넘어 고를 수 있는 것만 보여 준다. 방장이 아니면 지금 걸린 그림만 보인다
    if (item !== chosen.item && !(isHost && open)) return;
    const pick = h(
      "button",
      { class: `pick${item === chosen.item ? " sel" : ""}${isHost && !open ? " locked" : ""}` },
      h("img", { src: thumb(item), alt: "" }),
      h("span", {}, seals(item) ? figureById(item).name : `${CHAPTERS[stage.chapter].short} ${itemNo(item)}`),
      h("small", {}, `${stage.w}×${stage.h}`),
    );
    pick.addEventListener("click", () => {
      if (!isHost) return toast("판은 방장이 골라요");
      if (!open) return toast("혼자 하기에서 먼저 연 그림만 고를 수 있어요");
      sfx.tap();
      send({ t: "stage", id: stage.id });
    });
    stages.append(pick);
  });
  const link = `${SERVER}/?room=${snap.code}`;
  const copy = button("초대 링크 복사", "pill", async () => {
    event("coop:invite");
    try {
      if (navigator.share) await navigator.share({ title: "위인을 찾아라!", text: "같이 그림을 찾자!", url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast("초대 링크를 복사했어요");
      }
    } catch {
      toast(`방 코드: ${snap.code}`);
    }
  });
  show(
    h(
      "section",
      { class: "screen lobby" },
      h("header", { class: "bar" }, button("←", "icon-btn", quit), h("div", { class: "bar-title" }, h("small", {}, "대기실"), h("b", {}, `${snap.players.length} / ${MAX_PLAYERS} 명`)), h("span", {})),
      h("div", { class: "panel" }, h("div", { class: "room-code" }, h("small", {}, "방 코드"), h("b", {}, snap.code)), copy, h("div", { class: "slots" }, ...slots)),
      h("h3", { class: "section-title" }, isHost ? "찾을 그림을 고르세요" : "방장이 고른 그림"),
      stages,
      h("div", { class: "lobby-foot" }, isHost ? button("시작하기", "btn primary", () => (sfx.tap(), syncMusic(), send({ t: "start" }))) : h("p", { class: "hint-line" }, "방장이 시작하기를 기다리는 중…")),
    ),
  );
  stages.querySelector(".sel")?.scrollIntoView({ inline: "center", block: "nearest" });
}
