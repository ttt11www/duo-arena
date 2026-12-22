'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WSConn, acceptKey } = require('./ws');
const GAMES = require('./games');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res) {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath === '/health') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('ok');
      return;
    }
    const rel = urlPath === '/' ? '/index.html' : urlPath;
    const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403); res.end('forbidden'); return;
    }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(data);
    });
  } catch (e) {
    res.writeHead(500); res.end('error');
  }
}

const server = http.createServer(serveStatic);

const rooms = new Map();
const tokens = new Map(); // token -> { code, seat }

const GAME_LIST = Object.values(GAMES).map((g) => ({ id: g.id, name: g.name, desc: g.desc }));

function newToken() { return crypto.randomBytes(16).toString('hex'); }
function newCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  } while (rooms.has(code));
  return code;
}
function send(conn, obj) { try { conn.send(JSON.stringify(obj)); } catch (e) { /* ignore */ } }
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

function joinSeat(room, conn, name, seat) {
  const token = conn.token;
  room.players[seat] = { token, name, conn, connected: true, seat };
  tokens.set(token, { code: room.code, seat });
  conn.room = room;
  conn.seat = seat;
  push(room);
}

function leaveRoom(conn) {
  const room = conn.room;
  if (!room) return;
  const seat = conn.seat;
  conn.room = null;
  conn.seat = -1;
  const p = room.players[seat];
  if (p && p.token === conn.token) {
    tokens.delete(p.token);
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
    rooms.delete(room.code);
  }
}

function createRoom(conn, gameId, name) {
  const game = GAMES[gameId] || GAMES.card;
  const room = {
    code: newCode(), gameId: game.id, players: [null, null], state: null,
    phase: 'waiting', createdAt: Date.now(), lastActivity: Date.now(),
  };
  rooms.set(room.code, room);
  joinSeat(room, conn, name, 0);
}

function onDisconnect(conn) {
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

function handle(conn, raw) {
  let msg;
  try { msg = JSON.parse(raw); } catch (e) { return; }
  if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;

  if (msg.t === 'hello') {
    let token = typeof msg.token === 'string' && tokens.has(msg.token) ? msg.token : null;
    if (!token) token = newToken();
    conn.token = token;
    send(conn, { t: 'welcome', token });
    const map = tokens.get(token);
    const room = map && rooms.get(map.code);
    const p = room && room.players[map.seat];
    if (room && p && p.token === token) {
      p.conn = conn;
      p.connected = true;
      conn.room = room;
      conn.seat = map.seat;
      if (typeof msg.name === 'string' && msg.name.trim()) p.name = msg.name.trim().slice(0, 12);
      push(room);
    } else {
      if (map) tokens.delete(token);
      send(conn, { t: 'no_room' });
    }
    return;
  }

  if (!conn.token) conn.token = newToken();

  if (msg.t === 'create') {
    leaveRoom(conn);
    createRoom(conn, msg.game, String(msg.name || '玩家').slice(0, 12));
    return;
  }

  if (msg.t === 'join') {
    if (conn.room) leaveRoom(conn);
    const code = String(msg.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return err(conn, '房间不存在，请检查房间码');
    const seat = room.players.findIndex((p) => !p);
    if (seat < 0) return err(conn, '房间已满（若有人掉线，请等待其重连）');
    joinSeat(room, conn, String(msg.name || '玩家').slice(0, 12), seat);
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
    leaveRoom(conn);
    return;
  }

  err(conn, '未知消息');
}

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + acceptKey(key) + '\r\n\r\n'
  );
  const conn = new WSConn(socket);
  conn.room = null;
  conn.seat = -1;
  conn.token = null;
  conn.onmessage = (raw) => handle(conn, raw);
  conn.onclose = () => onDisconnect(conn);
});

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const allOffline = room.players.every((p) => !p || !p.connected);
    const idle = now - room.lastActivity;
    if ((allOffline && idle > 20 * 60 * 1000) || idle > 6 * 60 * 60 * 1000) {
      for (const p of room.players) if (p) tokens.delete(p.token);
      rooms.delete(code);
    }
  }
}, 5 * 60 * 1000).unref?.();

setInterval(() => {
  for (const room of rooms.values()) {
    for (const p of room.players) if (p && p.conn) p.conn.ping();
  }
}, 25 * 1000).unref?.();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`双人联机合集已启动: http://localhost:${PORT}`);
});
