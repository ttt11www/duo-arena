'use strict';
// 猫鼠：座位 0 是老鼠，座位 1 是猫
const N = 9;
const WALLS = [
  '#########',
  '#...#...#',
  '#.#.#.#.#',
  '#.#...#.#',
  '#.##.##.#',
  '#...#...#',
  '#.#.#.#.#',
  '#...#...#',
  '#########',
];
const MAX_MOVES = 60;
const MOUSE_DASH_CD = 4;
const CAT_DASH_CD = 3;

function fail(msg) { return { ok: false, msg }; }
function ok() { return { ok: true }; }
function open(x, y) { return x >= 0 && x < N && y >= 0 && y < N && WALLS[y][x] === '.'; }

function init(names) {
  return {
    names, N, walls: WALLS, turn: 0, moves: 0, maxMoves: MAX_MOVES,
    mouse: { x: 1, y: 1, cd: 0 },
    cat: { x: 4, y: 4, cd: 0 },
    cheese: { x: 7, y: 7 },
    over: false, winner: null, reason: '',
    log: ['老鼠先行动：吃到奶酪即获胜；猫抓住老鼠即获胜；60 步内老鼠没吃到奶酪算猫胜。'],
  };
}

function finishMove(state, seat) {
  const m = state.mouse;
  const c = state.cat;
  if (m.x === c.x && m.y === c.y) {
    state.over = true;
    state.winner = 1;
    state.reason = '猫抓住了老鼠！';
    state.log.push('🐱 猫抓住了老鼠！');
    return true;
  }
  if (seat === 0 && m.x === state.cheese.x && m.y === state.cheese.y) {
    state.over = true;
    state.winner = 0;
    state.reason = '老鼠吃到了奶酪！';
    state.log.push('🐭 老鼠吃到了奶酪！');
    return true;
  }
  return false;
}

function act(state, seat, a, rng) {
  if (state.over) return fail('对局已结束');
  if (seat !== state.turn) return fail('还没轮到你');
  if (!a || (a.type !== 'move' && a.type !== 'dash')) return fail('无效操作');
  const isMouse = seat === 0;
  const who = isMouse ? state.mouse : state.cat;
  const foe = isMouse ? state.cat : state.mouse;
  const dx = a.dx | 0;
  const dy = a.dy | 0;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return fail('只能上下左右移动');
  const label = isMouse ? '老鼠' : '猫';

  if (a.type === 'dash') {
    if (who.cd > 0) return fail(`冲刺冷却中（还需 ${who.cd} 回合）`);
    let cx = who.x;
    let cy = who.y;
    for (let s = 0; s < 2; s++) {
      cx += dx; cy += dy;
      if (!open(cx, cy)) return fail(s === 0 ? '那里是墙' : '冲刺的第二格是墙');
      if (isMouse && cx === state.cat.x && cy === state.cat.y) return fail('猫挡在那里');
      if (!isMouse && cx === state.mouse.x && cy === state.mouse.y) {
        who.x = cx; who.y = cy;
        finishMove(state, seat);
        return ok();
      }
    }
    who.x = cx; who.y = cy;
    who.cd = isMouse ? MOUSE_DASH_CD : CAT_DASH_CD;
    state.log.push(`${label} 冲刺了 2 格`);
    if (finishMove(state, seat)) return ok();
  } else {
    const nx = who.x + dx;
    const ny = who.y + dy;
    if (!open(nx, ny)) return fail('那里是墙');
    if (isMouse && nx === state.cat.x && ny === state.cat.y) return fail('猫挡在那里');
    who.x = nx; who.y = ny;
    if (finishMove(state, seat)) return ok();
  }

  state.moves += 1;
  if (state.moves >= state.maxMoves) {
    state.over = true;
    state.winner = 1;
    state.reason = '步数用尽，猫获胜';
    state.log.push('⏰ 步数用尽，猫获胜！');
    return ok();
  }
  state.turn = 1 - seat;
  const np = state.turn === 0 ? state.mouse : state.cat;
  if (np.cd > 0) np.cd -= 1;
  return ok();
}

function view(state, seat) {
  return {
    N: state.N, walls: state.walls, turn: state.turn, moves: state.moves, maxMoves: state.maxMoves,
    mouse: { ...state.mouse }, cat: { ...state.cat }, cheese: { ...state.cheese },
    names: state.names, over: state.over, winner: state.winner, reason: state.reason,
    log: state.log.slice(-14),
  };
}

module.exports = { id: 'catmouse', name: '猫鼠', desc: '迷宫追逐 · 抢奶酪', init, act, view };
