// kmine.zowoo.uk 의 Worker. 정적 파일은 assets 가 내고, 여기서는 협동 방(/api/*)만 다룬다.
import { DurableObject } from "cloudflare:workers";
import { BOOM, OPEN, chord, createGame, mulberry32, reveal, sweepIfAllFlagged, toggleFlag, type Game, type MoveResult } from "../engine/board";
import { MAX_PLAYERS, PLAYER_COLORS, type ClientMsg, type GameSnap, type MoveMsg, type Phase, type PlayerInfo, type RoomSnap, type ServerMsg } from "../engine/protocol";
import { PICKABLE, STAGES, stageById } from "../engine/stages";

interface Env {
  ROOM: DurableObjectNamespace<Room>;
}

// 헷갈리는 글자(0/O, 1/I)를 뺀 방 코드
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_PATTERN = /^[A-Z2-9]{5}$/;

// 앱은 다른 주소(capacitor://localhost, https://localhost)에서 방을 만든다. 방 만들기는 누구에게나 열려 있다
const OPEN_TO_APP = { "Access-Control-Allow-Origin": "*" };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      for (let attempt = 0; attempt < 5; attempt++) {
        const bytes = crypto.getRandomValues(new Uint8Array(5));
        const code = [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
        if (await env.ROOM.get(env.ROOM.idFromName(code)).open(code)) return Response.json({ code }, { headers: OPEN_TO_APP });
      }
      return Response.json({ error: "busy" }, { status: 503 });
    }
    // 위인 초상 후보 고르기(/pick). 방 코드와 겹치지 않는 이름의 객체 하나에 선택을 적어 둔다.
    if (url.pathname === "/api/picks") {
      const store = env.ROOM.get(env.ROOM.idFromName("art-picks"));
      if (request.method === "GET") return Response.json(await store.readPicks());
      if (request.method !== "PUT") return new Response("method not allowed", { status: 405 });
      const body = (await request.json().catch(() => null)) as { picks?: { [id: string]: unknown } } | null;
      const picks: { [id: string]: number } = {};
      for (const id of PICKABLE) {
        const n = body?.picks?.[id];
        if (typeof n === "number" && Number.isInteger(n) && n >= -1 && n <= 4) picks[id] = n;
      }
      return Response.json(await store.writePicks(picks));
    }
    // 결정 사항 고르기(/decide). 질문마다 고른 답과 메모를 같은 객체에 적어 둔다.
    if (url.pathname === "/api/decisions") {
      const store = env.ROOM.get(env.ROOM.idFromName("art-picks"));
      if (request.method === "GET") return Response.json(await store.readDecisions());
      if (request.method !== "PUT") return new Response("method not allowed", { status: 405 });
      const body = (await request.json().catch(() => null)) as { answers?: { [id: string]: unknown }; notes?: { [id: string]: unknown } } | null;
      const clean = (source: { [id: string]: unknown } | undefined, max: number): { [id: string]: string } =>
        Object.fromEntries(
          Object.entries(source ?? {})
            .filter(([id, value]) => /^[a-z0-9_]{1,24}$/.test(id) && typeof value === "string" && value.length > 0)
            .slice(0, 80)
            .map(([id, value]) => [id, (value as string).slice(0, max)]),
        );
      return Response.json(await store.writeDecisions({ answers: clean(body?.answers, 24), notes: clean(body?.notes, 600) }));
    }
    const match = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)\/ws$/);
    if (match) {
      const code = match[1].toUpperCase();
      if (!CODE_PATTERN.test(code) || request.headers.get("Upgrade") !== "websocket") return new Response("bad request", { status: 400 });
      return env.ROOM.get(env.ROOM.idFromName(code)).fetch(request);
    }
    return new Response("not found", { status: 404 });
  },
};

interface Decisions {
  answers: { [id: string]: string };
  notes: { [id: string]: string };
  updated: string;
}

interface Player extends PlayerInfo {
  sockets: Set<WebSocket>;
}

export class Room extends DurableObject<Env> {
  private code = "";
  private players = new Map<string, Player>();
  private host = "";
  private stageId = STAGES[0].id;
  private phase: Phase = "lobby";
  private game: Game | null = null;
  private rng = mulberry32((Math.random() * 2 ** 32) | 0);
  private startedAt = 0;
  private endedMs = 0;
  private round = 0;

  /** 고른 후보 번호(1~4, 0 = 넷 다 다시 만들기). 방과 달리 지워지지 않게 저장소에 둔다. */
  async readPicks(): Promise<{ picks: { [id: string]: number }; updated: string }> {
    return (await this.ctx.storage.get("picks")) ?? { picks: {}, updated: "" };
  }

  async writePicks(picks: { [id: string]: number }): Promise<{ picks: { [id: string]: number }; updated: string }> {
    const value = { picks, updated: new Date().toISOString() };
    await this.ctx.storage.put("picks", value);
    return value;
  }

  async readDecisions(): Promise<Decisions> {
    return (await this.ctx.storage.get<Decisions>("decisions")) ?? { answers: {}, notes: {}, updated: "" };
  }

  async writeDecisions(value: Omit<Decisions, "updated">): Promise<Decisions> {
    const saved = { ...value, updated: new Date().toISOString() };
    await this.ctx.storage.put("decisions", saved);
    return saved;
  }

  /** 새 방으로 연다. 이미 쓰는 중인 코드면 false */
  async open(code: string): Promise<boolean> {
    if (this.code && this.online().length) return false;
    this.code = code;
    this.players.clear();
    this.phase = "lobby";
    this.game = null;
    return true;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const uid = (url.searchParams.get("uid") ?? "").slice(0, 40);
    const name = (url.searchParams.get("name") ?? "").trim().slice(0, 12) || "이름 없는 선비";
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    server.accept();

    const known = this.players.get(uid);
    const refuse = !this.code ? "no-room" : !uid ? "no-room" : !known && this.online().length >= MAX_PLAYERS ? "full" : null;
    if (refuse) {
      server.send(JSON.stringify({ t: "error", code: refuse } satisfies ServerMsg));
      server.close(1000, refuse);
      return new Response(null, { status: 101, webSocket: client });
    }

    const player: Player = known ?? { id: uid, name, color: this.freeColor(), opened: 0, booms: 0, online: true, sockets: new Set() };
    player.name = name;
    player.online = true;
    player.sockets.add(server);
    this.players.set(uid, player);
    if (!this.players.get(this.host)?.online) this.host = uid;

    server.addEventListener("message", (event) => {
      try {
        this.onMessage(player, JSON.parse(String(event.data)) as ClientMsg);
      } catch {
        // 형식이 틀린 메시지는 버린다
      }
    });
    const leave = () => this.onLeave(player, server);
    server.addEventListener("close", leave);
    server.addEventListener("error", leave);
    this.broadcastSnap();
    return new Response(null, { status: 101, webSocket: client });
  }

  private online(): Player[] {
    return [...this.players.values()].filter((p) => p.online);
  }

  private freeColor(): string {
    const used = new Set(this.online().map((p) => p.color));
    return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0];
  }

  private onLeave(player: Player, socket: WebSocket): void {
    if (!player.sockets.delete(socket) || player.sockets.size) return;
    player.online = false;
    // 대기실에서는 자리를 비우고, 판 중에는 기여 기록을 남겨 둔다(다시 들어오면 이어진다).
    if (this.phase === "lobby") this.players.delete(player.id);
    if (this.host === player.id) this.host = this.online()[0]?.id ?? "";
    this.broadcastSnap();
  }

  private onMessage(player: Player, msg: ClientMsg): void {
    const isHost = player.id === this.host;
    switch (msg.t) {
      case "stage":
        if (isHost && this.phase !== "playing" && stageById(msg.id)) {
          this.stageId = msg.id;
          this.broadcastSnap();
        }
        return;
      case "start":
        if (!isHost || this.phase === "playing") return;
        this.game = createGame(stageById(this.stageId)!);
        this.phase = "playing";
        this.round++;
        this.startedAt = 0;
        this.endedMs = 0;
        for (const p of [...this.players.values()]) {
          if (!p.online) this.players.delete(p.id);
          p.opened = 0;
          p.booms = 0;
        }
        this.broadcastSnap();
        return;
      case "lobby":
        if (!isHost || this.phase === "playing") return;
        this.phase = "lobby";
        this.game = null;
        for (const p of [...this.players.values()]) if (!p.online) this.players.delete(p.id);
        this.broadcastSnap();
        return;
      case "emote":
        this.broadcast({ t: "emote", by: player.id, e: msg.e | 0 });
        return;
      case "reveal":
      case "chord":
      case "flag":
        this.onMove(player, msg.t, msg.i | 0);
    }
  }

  private onMove(player: Player, kind: "reveal" | "chord" | "flag", i: number): void {
    const game = this.game;
    if (!game || this.phase !== "playing" || i < 0 || i >= game.state.length) return;
    let result: MoveResult = { opened: [], booms: [], status: game.status, heartsLeft: game.heartsLeft };
    let flag: MoveMsg["flag"] = null;
    if (kind === "flag") {
      const on = toggleFlag(game, i);
      if (on === null) return;
      flag = { i, on };
      if (on) {
        result = sweepIfAllFlagged(game, i);
        player.opened += result.opened.length;
      }
    } else {
      result = kind === "reveal" ? reveal(game, i, this.rng) : chord(game, i);
      if (!result.opened.length && !result.booms.length) return;
      if (!this.startedAt) this.startedAt = Date.now();
      player.opened += result.opened.length;
      player.booms += result.booms.length;
    }
    if (game.status === "won" || game.status === "lost") {
      this.phase = game.status;
      this.endedMs = Date.now() - this.startedAt;
    }
    this.broadcast({
      t: "move",
      by: player.id,
      opened: result.opened.map((o) => [o.i, o.n, o.d]),
      booms: result.booms,
      flag,
      heartsLeft: game.heartsLeft,
      status: game.status,
      players: this.playerList(),
      elapsedMs: this.elapsed(),
      mineAt: this.mineAt(),
    });
  }

  private elapsed(): number {
    return this.endedMs || (this.startedAt ? Date.now() - this.startedAt : 0);
  }

  private mineAt(): number[] {
    const game = this.game;
    if (!game?.mine || this.phase === "playing") return [];
    return [...game.mine].flatMap((m, i) => (m ? [i] : []));
  }

  private playerList(): PlayerInfo[] {
    return [...this.players.values()].map(({ sockets: _sockets, ...info }) => info);
  }

  private gameSnap(): GameSnap | null {
    const game = this.game;
    if (!game) return null;
    return {
      w: game.w,
      h: game.h,
      mines: game.mines,
      hearts: game.hearts,
      heartsLeft: game.heartsLeft,
      status: game.status,
      state: [...game.state],
      nums: [...game.nums].map((n, i) => (game.state[i] === OPEN || game.state[i] === BOOM ? n : 0)),
      elapsedMs: this.elapsed(),
      running: this.phase === "playing" && this.startedAt > 0,
      mineAt: this.mineAt(),
    };
  }

  private broadcastSnap(): void {
    const base: Omit<RoomSnap, "you"> = {
      code: this.code,
      round: this.round,
      host: this.host,
      players: this.playerList(),
      stageId: this.stageId,
      phase: this.phase,
      game: this.gameSnap(),
    };
    for (const p of this.online()) this.sendTo(p, { t: "snap", room: { ...base, you: p.id } });
  }

  private broadcast(msg: ServerMsg): void {
    for (const p of this.online()) this.sendTo(p, msg);
  }

  private sendTo(player: Player, msg: ServerMsg): void {
    const text = JSON.stringify(msg);
    for (const socket of player.sockets) {
      try {
        socket.send(text);
      } catch {
        // 끊긴 소켓은 close 이벤트에서 정리된다
      }
    }
  }
}
