'use strict';
// 大富翁（双人简化版）：掷骰、买地、收租、破产
const BOARD = [
  { t: 'start', name: '起点' },
  { t: 'prop', name: '胡同', price: 60, rent: 6 },
  { t: 'prop', name: '弄堂', price: 80, rent: 8 },
  { t: 'chance', name: '机会' },
  { t: 'prop', name: '滨江道', price: 100, rent: 10 },
  { t: 'tax', name: '过路税', amount: 50 },
  { t: 'prop', name: '文化宫', price: 130, rent: 13 },
  { t: 'fate', name: '命运' },
  { t: 'prop', name: '科技园', price: 160, rent: 16 },
  { t: 'park', name: '中央公园' },
  { t: 'prop', name: '金融街', price: 200, rent: 20 },
  { t: 'chance', name: '机会' },
  { t: 'prop', name: '步行街', price: 230, rent: 23 },
  { t: 'tax', name: '奢侈税', amount: 100 },
  { t: 'prop', name: '港口', price: 260, rent: 26 },
  { t: 'prop', name: '机场', price: 300, rent: 30 },
  { t: 'fate', name: '命运' },
  { t: 'prop', name: '皇宫', price: 350, rent: 35 },
  { t: 'prop', name: '游乐园', price: 400, rent: 40 },
  { t: 'prop', name: '钻石湾', price: 500, rent: 50 },
];
const SIZE = BOARD.length;
const START_CASH = 1500;
const START_BONUS = 200;
const MAX_TURNS = 100;

const EVENTS = [
  { text: (n) => `${n} 在路边捡到 100 元`, fn: (s, seat) => { s.players[seat].cash += 100; } },
  { text: (n) => `${n} 彩票中了 150 元`, fn: (s, seat) => { s.players[seat].cash += 150; } },
  { text: (n) => `${n} 投资失误，损失 80 元`, fn: (s, seat) => { s.players[seat].cash -= 80; } },
  { text: (n) => `${n} 请朋友吃饭，花了 50 元`, fn: (s, seat) => { s.players[seat].cash -= 50; } },
  { text: (n) => `${n} 收到一笔稿费 120 元`, fn: (s, seat) => { s.players[seat].cash += 120; } },
  { text: (n) => `${n} 被罚款 60 元`, fn: (s, seat) => { s.players[seat].cash -= 60; } },
  { text: (n) => `${n} 卖掉旧物赚了 70 元`, fn: (s, seat) => { s.players[seat].cash += 70; } },
];

function fail(msg) { return { ok: false, msg }; }
function ok() { return { ok: true }; }

function netWorth(state, seat) {
  const p = state.players[seat];
  let total = p.cash;
  for (let i = 0; i < SIZE; i++) if (state.owners[i] === seat) total += BOARD[i].price || 0;
  return total;
}

function init(names) {
  const state = {
    names, turn: 0, turnNo: 0, round: 1, dice: null, pending: null,
    players: [{ cash: START_CASH, pos: 0 }, { cash: START_CASH, pos: 0 }],
    owners: new Array(SIZE).fill(null),
    log: [], over: false, winner: null, reason: '',
  };
  state.log.push('游戏开始：每人 1500 元，轮流掷骰子，经过起点领 200 元。');
  state.log.push(`—— ${names[0]} 的回合 ——`);
  return state;
}

function finishTurn(state) {
  if (state.over) return;
  state.turn = 1 - state.turn;
  state.turnNo += 1;
  if (state.turn === 0) state.round += 1;
  if (state.turnNo >= MAX_TURNS) {
    const a = netWorth(state, 0);
    const b = netWorth(state, 1);
    state.over = true;
    if (a === b) { state.winner = null; state.reason = '回合数用尽，双方资产相同，平局'; }
    else if (a > b) { state.winner = 0; state.reason = `回合数用尽，${state.names[0]} 资产更高获胜`; }
    else { state.winner = 1; state.reason = `回合数用尽，${state.names[1]} 资产更高获胜`; }
    state.log.push(`🏆 ${state.reason}`);
    return;
  }
  state.log.push(`—— ${state.names[state.turn]} 的回合 ——`);
}

function checkBankrupt(state) {
  for (let s = 0; s < 2; s++) {
    if (state.players[s].cash < 0) {
      state.players[s].cash = 0;
      state.over = true;
      state.winner = 1 - s;
      state.reason = `${state.names[s]} 破产，${state.names[1 - s]} 获胜`;
      state.log.push(`💸 ${state.names[s]} 破产了！`);
      state.log.push(`🏆 ${state.reason}`);
      return true;
    }
  }
  return false;
}

function resolve(state, seat, rng, depth) {
  const p = state.players[seat];
  const tile = BOARD[p.pos];
  const name = state.names[seat];
  if (state.over) return;
  if (tile.t === 'prop') {
    const owner = state.owners[p.pos];
    if (owner === null) {
      if (p.cash >= tile.price) {
        state.pending = { seat, tile: p.pos };
      } else {
        state.log.push(`${name} 资金不足，放弃购买 ${tile.name}`);
      }
    } else if (owner !== seat) {
      const rent = tile.rent;
      state.log.push(`${name} 踩到 ${tile.name}，向 ${state.names[owner]} 支付租金 ${rent} 元`);
      p.cash -= rent;
      state.players[owner].cash += rent;
    } else {
      state.log.push(`${name} 回到自己的地产 ${tile.name}`);
    }
  } else if (tile.t === 'tax') {
    state.log.push(`${name} 缴纳${tile.name} ${tile.amount} 元`);
    p.cash -= tile.amount;
  } else if (tile.t === 'chance' || tile.t === 'fate') {
    const ev = EVENTS[Math.floor(rng() * EVENTS.length)];
    state.log.push(`【${tile.name}】${ev.text(name)}`);
    ev.fn(state, seat);
  } else if (tile.t === 'start') {
    state.log.push(`${name} 停在起点`);
  } else if (tile.t === 'park') {
    state.log.push(`${name} 在中央公园休息`);
  }
  if (checkBankrupt(state)) return;
  if (depth === 0 && state.pending) {
    state.log.push(`${name} 可以购买 ${tile.name}（${tile.price} 元），也可以跳过。`);
  }
}

function act(state, seat, a, rng) {
  if (state.over) return fail('对局已结束');
  if (!a || typeof a.type !== 'string') return fail('无效操作');
  const name = state.names[seat];
  const p = state.players[seat];

  if (a.type === 'roll') {
    if (state.turn !== seat) return fail('还没轮到你');
    if (state.pending) return fail('请先处理当前事件');
    const d1 = 1 + Math.floor(rng() * 6);
    const d2 = 1 + Math.floor(rng() * 6);
    state.dice = [d1, d2];
    const steps = d1 + d2;
    const sum = p.pos + steps;
    if (sum >= SIZE) {
      p.cash += START_BONUS;
      state.log.push(`${name} 经过起点，领取 ${START_BONUS} 元`);
    }
    p.pos = sum % SIZE;
    state.log.push(`${name} 掷出 ${d1} + ${d2} = ${steps}，走到 ${BOARD[p.pos].name}`);
    state.pending = null;
    resolve(state, seat, rng, 0);
    if (state.over) return ok();
    if (!state.pending) finishTurn(state);
    return ok();
  }

  if (a.type === 'buy') {
    if (state.turn !== seat) return fail('还没轮到你');
    if (!state.pending || state.pending.seat !== seat) return fail('没有可购买的地产');
    const tile = BOARD[state.pending.tile];
    if (p.cash < tile.price) return fail('资金不足');
    p.cash -= tile.price;
    state.owners[state.pending.tile] = seat;
    state.pending = null;
    state.log.push(`${name} 花 ${tile.price} 元买下了 ${tile.name}`);
    finishTurn(state);
    return ok();
  }

  if (a.type === 'skip') {
    if (state.turn !== seat) return fail('还没轮到你');
    if (!state.pending || state.pending.seat !== seat) return fail('没有可跳过的地产');
    state.log.push(`${name} 放弃了购买 ${BOARD[state.pending.tile].name}`);
    state.pending = null;
    finishTurn(state);
    return ok();
  }

  return fail('未知操作');
}

function info(state, seat) {
  const p = state.players[seat];
  const props = [];
  for (let i = 0; i < SIZE; i++) if (state.owners[i] === seat) props.push(i);
  return { seat, cash: p.cash, pos: p.pos, props, netWorth: netWorth(state, seat) };
}

function view(state, seat) {
  return {
    names: state.names, turn: state.turn, turnNo: state.turnNo, round: state.round,
    over: state.over, winner: state.winner, reason: state.reason,
    you: info(state, seat), opp: info(state, 1 - seat),
    board: BOARD.map((t, i) => ({ ...t, i, owner: state.owners[i] })),
    pending: state.pending ? { seat: state.pending.seat, tile: state.pending.tile, mine: state.pending.seat === seat } : null,
    dice: state.dice,
    log: state.log.slice(-14),
  };
}

module.exports = { id: 'monopoly', name: '大富翁', desc: '掷骰买地 · 收租破产', init, act, view };
