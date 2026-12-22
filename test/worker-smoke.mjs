// 对生成的 worker/worker.js 做本地冒烟测试：用假的 WebSocketPair/Response 驱动 Durable Object。
// 用法：node test/worker-smoke.mjs（先生成 worker/worker.js：node worker/build.mjs）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const src = path.join(root, 'worker', 'worker.js');
const tmp = path.join(os.tmpdir(), `duo-arena-worker-${process.pid}.mjs`);
fs.copyFileSync(src, tmp);

class FakeSocket {
  constructor() { this.sent = []; this.listeners = {}; this.accepted = false; }
  accept() { this.accepted = true; }
  send(s) { this.sent.push(JSON.parse(s)); }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  emit(t, ev) { for (const f of this.listeners[t] || []) f(ev); }
}
class FakePair {
  constructor() { this[0] = new FakeSocket(); this[1] = new FakeSocket(); globalThis.__lastPair = this; }
}
class FakeResponse {
  constructor(body, init = {}) {
    this.body = body; this.status = init.status ?? 200;
    this.headers = init.headers || {}; this.webSocket = init.webSocket;
  }
}
globalThis.WebSocketPair = FakePair;
globalThis.Response = FakeResponse;

const worker = await import(pathToFileURL(tmp).href);

let failed = 0;
function assert(cond, label) {
  if (cond) console.log('ok - ' + label);
  else { failed += 1; console.error('FAIL - ' + label); }
}
function last(sock, t) {
  for (let i = sock.sent.length - 1; i >= 0; i--) {
    if (!t || sock.sent[i].t === t) return sock.sent[i];
  }
  return null;
}

const env = {};
const arena = new worker.Arena({}, env);
env.ARENA = { idFromName: (n) => 'do:' + n, get: () => arena };

const staticReq = (p) => ({ url: 'https://duo.test' + p, headers: { get: () => null } });

try {
  // 1) 静态资源与健康检查
  const rIndex = await worker.default.fetch(staticReq('/'), env);
  assert(rIndex.status === 200 && String(rIndex.body).includes('双人联机 · 五合一'), 'GET / 返回 index.html');
  const rApp = await worker.default.fetch(staticReq('/app.js'), env);
  assert(rApp.status === 200 && String(rApp.headers['content-type']).includes('javascript'), 'GET /app.js 返回 JS');
  const rCss = await worker.default.fetch(staticReq('/style.css'), env);
  assert(rCss.status === 200 && String(rCss.headers['content-type']).includes('css'), 'GET /style.css 返回 CSS');
  const r404 = await worker.default.fetch(staticReq('/nope'), env);
  assert(r404.status === 404, '未知路径 404');
  const rHealth = await worker.default.fetch(staticReq('/health'), env);
  assert(rHealth.status === 200 && rHealth.body === 'ok', 'GET /health 返回 ok');

  // 2) 连接并 hello
  async function connect(name) {
    const req = { url: 'https://duo.test/', headers: { get: (k) => (k.toLowerCase() === 'upgrade' ? 'websocket' : null) } };
    const res = await worker.default.fetch(req, env);
    assert(res.status === 101 && res.webSocket instanceof FakeSocket, `WebSocket 握手（${name}）`);
    const server = globalThis.__lastPair[1];
    assert(server.accepted === true, `server.accept() 已调用（${name}）`);
    server.emit('message', { data: JSON.stringify({ t: 'hello', name }) });
    return { server, token: last(server, 'welcome').token };
  }
  const A = await connect('安');
  const B = await connect('贝');
  assert(typeof A.token === 'string' && A.token.length >= 16, 'hello → welcome 下发 token');

  // 3) 创建 / 加入房间
  A.server.emit('message', { data: JSON.stringify({ t: 'create', game: 'card', name: '安' }) });
  const lobbyA = last(A.server, 'lobby');
  assert(lobbyA && lobbyA.game === 'card' && lobbyA.seat === 0 && lobbyA.code.length === 4, '创建房间 → lobby（房主座位 0）');
  assert(Array.isArray(lobbyA.games) && lobbyA.games.length === 5, 'lobby 带 5 个游戏列表');
  const code = lobbyA.code;

  B.server.emit('message', { data: JSON.stringify({ t: 'join', code, name: '贝' }) });
  const lobbyB = last(B.server, 'lobby');
  assert(lobbyB && lobbyB.seat === 1 && lobbyB.players.length === 2, '加入房间 → lobby（座位 1，2 人）');
  assert(last(A.server, 'lobby').players.length === 2, '房主收到加入广播');

  // 4) 开始 / 隐藏信息 / 轮次校验
  A.server.emit('message', { data: JSON.stringify({ t: 'start' }) });
  const sA = last(A.server, 'state');
  const sB = last(B.server, 'state');
  assert(sA && sB && sA.phase === 'playing' && sA.view.you.hand.length === 4, '开始后先手 4 张手牌（3 起手 + 回合抽 1）');
  assert(sA.view.opp.handCount === 3 && sA.view.opp.hand === undefined, '对手手牌只给数量');
  assert(sA.view.you.hand.length === 4 && sB.view.you.hand.length === 3, '双方各自看到自己的手牌');

  B.server.emit('message', { data: JSON.stringify({ t: 'action', a: { type: 'end' } }) });
  assert(last(B.server, 'error') && last(B.server, 'error').msg.length > 0, '非当前回合操作被拒绝');

  A.server.emit('message', { data: JSON.stringify({ t: 'action', a: { type: 'end' } }) });
  assert(last(A.server, 'state').view.turn === 1, '结束回合 → 轮到玩家 2');

  // 5) 断线重连：token 恢复座位与房间
  A.server.emit('close', {});
  assert(last(B.server, 'state').players[0].connected === false, '断线后对手看到 connected=false');
  const A2 = await connect('安');
  A2.server.emit('message', { data: JSON.stringify({ t: 'hello', name: '安', token: A.token }) });
  const resumed = last(A2.server, 'state');
  assert(resumed && resumed.seat === 0 && resumed.phase === 'playing', '用 token 重连恢复对局与座位');
  assert(last(B.server, 'state').players[0].connected === true, '重连后对手看到 connected=true');

  // 6) 离开 / 无效房间码
  B.server.emit('message', { data: JSON.stringify({ t: 'leave' }) });
  const stAfter = last(A2.server, 'state');
  assert(stAfter && stAfter.view.over === true && stAfter.view.winner === 0, '对手对局中离开 → 剩余玩家获胜');
  assert(last(A2.server, 'lobby') === null, '对局中离开不直接回到等待状态');
  A2.server.emit('message', { data: JSON.stringify({ t: 'rematch' }) });
  assert(last(A2.server, 'error').msg.includes('两名玩家'), '对手不在时不能重开');

  const X = await connect('路人');
  X.server.emit('message', { data: JSON.stringify({ t: 'join', code: 'ZZZZ', name: '路人' }) });
  assert(last(X.server, 'error').msg.includes('房间不存在'), '无效房间码返回错误');

  console.log(failed ? `\n${failed} 项失败` : '\n全部通过');
  process.exitCode = failed ? 1 : 0;
} finally {
  fs.rmSync(tmp, { force: true });
}
