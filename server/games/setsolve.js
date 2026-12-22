'use strict';
// 设局 vs 破局：一人暗中布陷阱，一人探路，两局后换边
const N = 7;
const TRAP_COUNT = 5;
const HP = 3;
const SCANS = 4;

function fail(msg) { return { ok: false, msg }; }
function ok() { return { ok: true }; }
function inside(x, y) { return x >= 0 && x < N && y >= 0 && y < N; }

function startRound(state, round) {
  state.round = round;
  state.setter = round === 1 ? 0 : 1;
  state.solver = 1 - state.setter;
  state.traps = [];
  state.scanned = [];
  state.triggered = [];
  state.solverState = { x: 0, y: 0, hp: HP, maxHp: HP, scans: SCANS };
  state.phase = 'place';
  state.turn = state.setter;
  state.log.push(`—— 第 ${round} 局：${state.names[state.setter]} 设局，${state.names[state.solver]} 破局 ——`);
  state.log.push(`${state.names[state.setter]} 需要布置 ${TRAP_COUNT} 个陷阱（不能放在起点和终点）。`);
}

function init(names) {
  const state = {
    names, N, round: 1, phase: 'place', setter: 0, solver: 1,
    traps: [], scanned: [], triggered: [],
    solverState: { x: 0, y: 0, hp: HP, maxHp: HP, scans: SCANS },
    start: { x: 0, y: 0 }, goal: { x: N - 1, y: N - 1 },
    scores: [0, 0], turn: 0, log: [], over: false, winner: null, reason: '',
  };
  startRound(state, 1);
  return state;
}

function roundEnd(state, winnerSeat) {
  state.scores[winnerSeat] += 1;
  state.log.push(`🏆 第 ${state.round} 局结束：${state.names[winnerSeat]} 获胜！`);
  if (state.round >= 2) {
    state.phase = 'over';
    state.turn = null;
    state.over = true;
    const [a, b] = state.scores;
    if (a === b) { state.winner = null; state.reason = `双方各胜一局（${a}:${b}），平局`; }
    else { state.winner = a > b ? 0 : 1; state.reason = `${state.names[state.winner]} 以 ${Math.max(a, b)}:${Math.min(a, b)} 获胜`; }
    state.log.push(`🎉 ${state.reason}`);
  } else {
    state.phase = 'between';
    state.turn = null;
    state.log.push('点击「开始下一局」交换角色。');
  }
}

function act(state, seat, a, rng) {
  if (state.over) return fail('对局已结束');
  if (!a || typeof a.type !== 'string') return fail('无效操作');

  if (state.phase === 'between') {
    if (a.type === 'next') { startRound(state, 2); return ok(); }
    return fail('等待进入下一局');
  }

  if (seat !== state.turn) return fail('还没轮到你');
  const name = state.names[seat];

  if (state.phase === 'place') {
    if (seat !== state.setter) return fail('现在不是你设局');
    if (a.type !== 'place') return fail('请放置陷阱');
    const x = a.x | 0;
    const y = a.y | 0;
    if (!inside(x, y)) return fail('超出边界');
    if ((x === state.start.x && y === state.start.y) || (x === state.goal.x && y === state.goal.y)) return fail('不能放在起点或终点');
    if (state.traps.some((t) => t.x === x && t.y === y)) return fail('该格已有陷阱');
    state.traps.push({ x, y, known: false });
    state.log.push(`${name} 放置了一个陷阱（${state.traps.length}/${TRAP_COUNT}）`);
    if (state.traps.length >= TRAP_COUNT) {
      state.phase = 'solve';
      state.turn = state.solver;
      state.log.push('陷阱布置完成，破局者开始行动！');
    }
    return ok();
  }

  if (state.phase === 'solve') {
    if (seat !== state.solver) return fail('现在不是你破局');
    if (a.type === 'scan') {
      if (state.solverState.scans <= 0) return fail('探测次数已用完');
      const x = a.x | 0;
      const y = a.y | 0;
      if (!inside(x, y)) return fail('超出边界');
      if (state.scanned.some((s) => s.x === x && s.y === y)) return fail('该格已探测过');
      state.solverState.scans -= 1;
      const t = state.traps.find((tr) => tr.x === x && tr.y === y);
      if (t) t.known = true;
      state.scanned.push({ x, y, trap: !!t });
      state.log.push(t ? '🔎 探测结果：有陷阱！' : '🔎 探测结果：安全');
      return ok();
    }
    if (a.type === 'move') {
      const dx = a.dx | 0;
      const dy = a.dy | 0;
      if (Math.abs(dx) + Math.abs(dy) !== 1) return fail('只能移动一格');
      const s = state.solverState;
      const nx = s.x + dx;
      const ny = s.y + dy;
      if (!inside(nx, ny)) return fail('超出边界');
      s.x = nx; s.y = ny;
      const ti = state.traps.findIndex((t) => t.x === nx && t.y === ny);
      if (ti >= 0) {
        state.traps.splice(ti, 1);
        state.triggered.push({ x: nx, y: ny });
        s.hp -= 1;
        state.log.push(`💥 ${name} 踩中陷阱，生命 -1（剩余 ${Math.max(0, s.hp)}）`);
        if (s.hp <= 0) { roundEnd(state, state.setter); return ok(); }
      } else {
        state.log.push(`${name} 移动到 (${nx}, ${ny})`);
      }
      if (nx === state.goal.x && ny === state.goal.y) { roundEnd(state, state.solver); return ok(); }
      return ok();
    }
    return fail('未知操作');
  }

  return fail('未知操作');
}

function view(state, seat) {
  const isSetter = seat === state.setter;
  const traps = isSetter
    ? state.traps.map((t) => ({ x: t.x, y: t.y, known: true }))
    : state.traps.filter((t) => t.known).map((t) => ({ x: t.x, y: t.y, known: true }));
  return {
    phase: state.phase, round: state.round, setter: state.setter, solver: state.solver,
    youAreSetter: isSetter, turn: state.turn, scores: state.scores, names: state.names,
    N: state.N, start: state.start, goal: state.goal,
    solverPos: { x: state.solverState.x, y: state.solverState.y },
    hp: state.solverState.hp, maxHp: state.solverState.maxHp,
    scans: state.solverState.scans, maxScans: SCANS,
    traps, scanned: state.scanned, triggered: state.triggered,
    trapsPlaced: state.traps.length, trapCount: TRAP_COUNT,
    over: state.over, winner: state.winner, reason: state.reason,
    log: state.log.slice(-14),
  };
}

module.exports = { id: 'setsolve', name: '设局 vs 破局', desc: '暗布陷阱 · 探路闯关', init, act, view };
