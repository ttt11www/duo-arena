'use strict';
// Cloudflare Workers 版本（由 worker/build.mjs 生成 worker/worker.js）：
// - 所有 WebSocket 连接路由到同一个 Durable Object（名字固定 global），内存中保存房间状态；
// - 静态文件（index.html / style.css / app.js）内嵌在脚本里，不依赖 Workers Assets。
/*__STATIC__*/

/*__GAMES__*/

const GAME_LIST = Object.values(GAMES).map((g) => ({ id: g.id, name: g.name, desc: g.desc }));

function newToken() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function send(conn, obj) {
  try { conn.ws.send(JSON.stringify(obj)); } catch (e) { /* ignore */ }
}
function err(conn, msg) { send(conn, { t: 'error', msg }); }

function playerList(room) {
  return room.players
    .map((p, i) => (p ? { seat: i, name: p.name, connected: !!p.connected } : null))
    .filter(Boolean);
}
function lobbyMsg(room, seat) {
  return { t: 'lobby', code: room.code, game: room.gameId, seat, players: playerList(room), games: GAME_LIST };
}
function stateMsg(room, seat) {
  const g = GAMES[room.gameId];
  return {
    t: 'state', code: room.code, game: room.gameId, seat, phase: room.phase,
    players: playerList(room), view: g.view(room.state, seat),
  };
}

function push(room) {
  room.lastActivity = Date.now();
  if (room.phase === 'waiting') {
    for (const p of room.players) if (p && p.conn) send(p.conn, lobbyMsg(room, p.seat));
  } else {
    for (const p of room.players) if (p && p.conn) send(p.conn, stateMsg(room, p.seat));
  }
}

function serveStatic(pathname) {
  let p = pathname;
  if (p === '/index.html') p = '/';
  const asset = STATIC[p];
  if (!asset) return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(asset[1], {
    status: 200,
    headers: { 'content-type': asset[0], 'cache-control': 'no-store' },
  });
}

export class Arena {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.rooms = new Map();
    this.tokens = new Map(); // token -> { code, seat }
    this.conns = new Set();
    this.lastCleanup = 0;
  }

  newCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code;
    do {
      code = '';
      for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    } while (this.rooms.has(code));
    return code;
  }

  joinSeat(room, conn, name, seat) {
    const token = conn.token;
    room.players[seat] = { token, name, conn, connected: true, seat };
    this.tokens.set(token, { code: room.code, seat });
    conn.room = room;
    conn.seat = seat;
    push(room);
  }

  leaveRoom(conn) {
    const room = conn.room;
    if (!room) return;
    const seat = conn.seat;
    conn.room = null;
    conn.seat = -1;
    const p = room.players[seat];
    if (p && p.token === conn.token) {
      this.tokens.delete(p.token);
      room.players[seat] = null;
      if (room.phase === 'playing' && room.state && !room.state.over) {
        room.state.over = true;
        room.state.winner = 1 - seat;
        room.state.reason = '对手离开了房间';
        room.state.log.push('🚪 对手离开了房间');
        room.phase = 'over';
        push(room);
      } else if (room.phase === 'over') {
        room.phase = 'waiting';
        room.state = null;
        push(room);
      } else {
        push(room);
      }
    }
    if (room.players.every((x) => !x)) {
      this.rooms.delete(room.code);
    }
  }

  createRoom(conn, gameId, name) {
    const game = GAMES[gameId] || GAMES.card;
    const room = {
      code: this.newCode(), gameId: game.id, players: [null, null], state: null,
      phase: 'waiting', createdAt: Date.now(), lastActivity: Date.now(),
    };
    this.rooms.set(room.code, room);
    this.joinSeat(room, conn, name, 0);
  }

  onDisconnect(conn) {
    const room = conn.room;
    if (!room) return;
    const p = room.players[conn.seat];
    if (p && p.conn === conn) {
      p.conn = null;
      p.connected = false;
      push(room);
    }
    conn.room = null;
  }

  maybeCleanup() {
    const now = Date.now();
    if (now - this.lastCleanup < 5 * 60 * 1000) return;
    this.lastCleanup = now;
    for (const [code, room] of this.rooms) {
      const allOffline = room.players.every((p) => !p || !p.connected);
      const idle = now - room.lastActivity;
      if ((allOffline && idle > 20 * 60 * 1000) || idle > 6 * 60 * 60 * 1000) {
        for (const p of room.players) if (p) this.tokens.delete(p.token);
        this.rooms.delete(code);
      }
    }
  }

  handle(conn, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    this.maybeCleanup();

    if (msg.t === 'hello') {
      let token = typeof msg.token === 'string' && this.tokens.has(msg.token) ? msg.token : null;
      if (!token) token = newToken();
      conn.token = token;
      send(conn, { t: 'welcome', token });
      const map = this.tokens.get(token);
      const room = map && this.rooms.get(map.code);
      const p = room && room.players[map.seat];
      if (room && p && p.token === token) {
        p.conn = conn;
        p.connected = true;
        conn.room = room;
        conn.seat = map.seat;
        if (typeof msg.name === 'string' && msg.name.trim()) p.name = msg.name.trim().slice(0, 12);
        push(room);
      } else {
        if (map) this.tokens.delete(token);
        send(conn, { t: 'no_room' });
      }
      return;
    }

    if (!conn.token) conn.token = newToken();

    if (msg.t === 'create') {
      this.leaveRoom(conn);
      this.createRoom(conn, msg.game, String(msg.name || '玩家').slice(0, 12));
      return;
    }

    if (msg.t === 'join') {
      if (conn.room) this.leaveRoom(conn);
      const code = String(msg.code || '').trim().toUpperCase();
      const room = this.rooms.get(code);
      if (!room) return err(conn, '房间不存在，请检查房间码');
      const seat = room.players.findIndex((p) => !p);
      if (seat < 0) return err(conn, '房间已满（若有人掉线，请等待其重连）');
      this.joinSeat(room, conn, String(msg.name || '玩家').slice(0, 12), seat);
      return;
    }

    const room = conn.room;
    const seat = conn.seat;
    if (!room || seat < 0 || !room.players[seat] || room.players[seat].token !== conn.token) {
      return err(conn, '你不在房间里');
    }

    if (msg.t === 'setgame') {
      if (seat !== 0) return err(conn, '只有房主可以更换游戏');
      if (room.phase !== 'waiting') return err(conn, '对局进行中，不能更换游戏');
      if (!GAMES[msg.game]) return err(conn, '未知游戏');
      room.gameId = msg.game;
      room.state = null;
      push(room);
      return;
    }

    if (msg.t === 'start') {
      if (seat !== 0) return err(conn, '只有房主可以开始游戏');
      if (room.phase !== 'waiting') return err(conn, '对局已开始');
      if (room.players.some((p) => !p || !p.connected)) return err(conn, '需要两名玩家都在线才能开始');
      const g = GAMES[room.gameId];
      room.state = g.init(room.players.map((p) => p.name), Math.random);
      room.phase = room.state.over ? 'over' : 'playing';
      push(room);
      return;
    }

    if (msg.t === 'action') {
      if (room.phase !== 'playing') return err(conn, '对局未开始或已结束');
      const g = GAMES[room.gameId];
      const res = g.act(room.state, seat, msg.a || {}, Math.random);
      if (res && res.ok === false) return err(conn, res.msg || '无效操作');
      if (room.state.over) room.phase = 'over';
      push(room);
      return;
    }

    if (msg.t === 'rematch') {
      if (room.phase !== 'over') return err(conn, '当前不能重开');
      if (room.players.some((p) => !p || !p.connected)) return err(conn, '需要两名玩家都在线');
      const g = GAMES[room.gameId];
      room.state = g.init(room.players.map((p) => p.name), Math.random);
      room.phase = room.state.over ? 'over' : 'playing';
      push(room);
      return;
    }

    if (msg.t === 'leave') {
      this.leaveRoom(conn);
      return;
    }

    err(conn, '未知消息');
  }

  async fetch(request) {
    const upgrade = (request.headers.get('Upgrade') || '').toLowerCase();
    if (upgrade !== 'websocket') {
      return new Response('expected websocket', { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const conn = { ws: server, room: null, seat: -1, token: null };
    server.accept();
    this.conns.add(conn);
    server.addEventListener('message', (ev) => {
      try {
        this.handle(conn, typeof ev.data === 'string' ? ev.data : '');
      } catch (e) {
        try { err(conn, '服务端异常'); } catch (_) { /* ignore */ }
      }
    });
    const onDone = () => {
      this.conns.delete(conn);
      this.onDisconnect(conn);
    };
    server.addEventListener('close', onDone);
    server.addEventListener('error', onDone);
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const upgrade = (request.headers.get('Upgrade') || '').toLowerCase();
    if (upgrade === 'websocket') {
      const id = env.ARENA.idFromName('global');
      return env.ARENA.get(id).fetch(request);
    }
    if (url.pathname === '/health') {
      return new Response('ok', { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    return serveStatic(url.pathname);
  },
};
