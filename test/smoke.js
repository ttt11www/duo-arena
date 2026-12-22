'use strict';
// 冒烟测试：启动服务器 + 两个 WebSocket 客户端，逐个游戏跑通创建/加入/开始/动作
const { spawn } = require('child_process');
const path = require('path');

const PORT = 3999;
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
srv.stdout.on('data', (d) => process.stdout.write('[srv] ' + d));
srv.stderr.on('data', (d) => process.stderr.write('[srv:err] ' + d));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Client {
  constructor(name) {
    this.name = name;
    this.msgs = [];
    this.seat = -1;
    this.code = null;
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
    this.ws.onopen = () => this.ws.send(JSON.stringify({ t: 'hello', name }));
    this.ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      this.msgs.push(m);
      if (m.t === 'welcome') this.token = m.token;
    };
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  async waitFor(pred, timeout = 3000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      for (let i = this.msgs.length - 1; i >= 0; i--) {
        if (pred(this.msgs[i])) return this.msgs.splice(i, 1)[0];
      }
      await sleep(20);
    }
    throw new Error(`${this.name}: timeout waiting; got ${JSON.stringify(this.msgs.slice(-3))}`);
  }
  async waitState(pred = () => true, timeout = 3000) {
    return this.waitFor((m) => m.t === 'state' && pred(m), timeout);
  }
  async action(a) {
    this.msgs = this.msgs.filter((x) => x.t !== 'state' && x.t !== 'error');
    this.send({ t: 'action', a });
    const m = await this.waitFor((x) => x.t === 'error' || x.t === 'state');
    if (m.t === 'error') throw new Error(`action failed: ${m.msg}`);
    return m;
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

function assert(cond, msg) { if (!cond) throw new Error('ASSERT: ' + msg); }

async function scenario(gameId, steps) {
  console.log(`\n=== ${gameId} ===`);
  const a = new Client('A');
  const b = new Client('B');
  await a.waitFor((m) => m.t === 'welcome');
  await b.waitFor((m) => m.t === 'welcome');
  a.send({ t: 'create', game: gameId, name: 'Alice' });
  const lobbyA = await a.waitFor((m) => m.t === 'lobby');
  a.seat = lobbyA.seat;
  a.code = lobbyA.code;
  assert(lobbyA.seat === 0, 'A should be seat 0');
  b.send({ t: 'join', code: lobbyA.code, name: 'Bob' });
  const lobbyB = await b.waitFor((m) => m.t === 'lobby');
  b.seat = lobbyB.seat;
  assert(lobbyB.seat === 1, 'B should be seat 1');
  await a.waitFor((m) => m.t === 'lobby' && m.players.length === 2);
  a.send({ t: 'start' });
  const sA = await a.waitState();
  const sB = await b.waitState();
  assert(sA.t === 'state' && sB.t === 'state', 'both get state');
  await steps(a, b, sA, sB);
  a.close(); b.close();
  await sleep(100);
}

(async () => {
  await sleep(500);
  try {
    // 卡牌对战
    await scenario('card', async (a, b, sA, sB) => {
      assert(sA.view.you.hand.length >= 1, 'A has hand');
      assert(sB.view.you.hand.length >= 1, 'B has hand');
      assert(sB.view.opp.handCount >= 1, 'hidden hand count visible');
      assert(sB.view.opp.hand === undefined, 'opponent hand hidden');
      // A: try to play first playable card, else end
      const card = sA.view.you.hand.find((c) => c.playable);
      if (card) {
        const after = await a.action({ type: 'play', hand: sA.view.you.hand.indexOf(card) });
        assert(after.t === 'state', 'play ok');
      }
      await a.action({ type: 'end' });
      await b.waitState();
      await b.action({ type: 'end' });
      await a.waitState();
      console.log('card: ok');
    });

    // 大富翁
    await scenario('monopoly', async (a, b, sA) => {
      const after = await a.action({ type: 'roll' });
      assert(after.view.dice, 'dice rolled');
      if (after.view.pending && after.view.pending.mine) {
        const after2 = await a.action({ type: 'buy' });
        assert(after2.t === 'state', 'buy ok');
      }
      const sb = await b.waitState();
      assert(sb.view.turn === 1, 'turn passes to B');
      console.log('monopoly: ok');
    });

    // 英雄 vs 地牢主
    await scenario('dungeon', async (a, b, sA) => {
      const after = await a.action({ type: 'move', dx: 1, dy: 0 });
      assert(after.view.hero.x === 1, 'hero moved');
      const sb = await b.waitState();
      assert(sb.view.turn === 1, 'DM turn');
      const st = await b.action({ type: 'spawn', x: 6, y: 0 });
      assert(st.view.monsters.length === 1, 'monster spawned');
      const sa2 = await a.waitState();
      assert(sa2.view.turn === 0, 'hero turn again');
      assert(sa2.view.monsters.length === 1, 'hero sees monster');
      console.log('dungeon: ok');
    });

    // 猫鼠
    await scenario('catmouse', async (a, b, sA) => {
      const after = await a.action({ type: 'move', dx: 1, dy: 0 });
      assert(after.view.mouse.x === 2, 'mouse moved');
      const sb = await b.waitState();
      assert(sb.view.turn === 1, 'cat turn');
      const bAfter = await b.action({ type: 'move', dx: 0, dy: -1 });
      assert(bAfter.view.cat.y === 3, 'cat moved');
      console.log('catmouse: ok');
    });

    // 设局 vs 破局
    await scenario('setsolve', async (a, b, sA) => {
      assert(sA.view.phase === 'place' && sA.view.youAreSetter, 'A is setter');
      let last;
      for (const [x, y] of [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]]) {
        last = await a.action({ type: 'place', x, y });
      }
      assert(last.view.phase === 'solve', 'phase solve');
      const sb = await b.waitState();
      assert(sb.view.phase === 'solve' && sb.view.turn === 1, 'solver turn');
      assert(sb.view.traps.length === 0, 'traps hidden from solver');
      const sc = await b.action({ type: 'scan', x: 1, y: 1 });
      assert(sc.view.traps.length === 1, 'scan reveals trap');
      const mv = await b.action({ type: 'move', dx: 1, dy: 0 });
      assert(mv.view.solverPos.x === 1, 'solver moved');
      console.log('setsolve: ok');
    });

    console.log('\nALL SMOKE TESTS PASSED');
  } catch (e) {
    console.error('\nSMOKE FAILED:', e);
    process.exitCode = 1;
  } finally {
    srv.kill();
    setTimeout(() => process.exit(), 200);
  }
})();
