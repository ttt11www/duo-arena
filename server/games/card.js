'use strict';
// 卡牌对战：英雄 30 血、法力水晶、随从与法术
const CARD_DEFS = {
  recruit:  { name: '新兵',   cost: 1, type: 'minion', atk: 1, hp: 2, text: '' },
  shield:   { name: '盾卫',   cost: 2, type: 'minion', atk: 1, hp: 4, taunt: true, text: '嘲讽' },
  berserk:  { name: '狂战士', cost: 3, type: 'minion', atk: 3, hp: 2, charge: true, text: '冲锋' },
  knight:   { name: '骑士',   cost: 4, type: 'minion', atk: 4, hp: 4, text: '' },
  dragon:   { name: '巨龙',   cost: 6, type: 'minion', atk: 6, hp: 6, taunt: true, text: '嘲讽' },
  fireball: { name: '火球术', cost: 4, type: 'spell', text: '对敌方英雄造成 5 点伤害', spell: 'damage', value: 5 },
  heal:     { name: '治疗术', cost: 2, type: 'spell', text: '回复 4 点生命', spell: 'heal', value: 4 },
  insight:  { name: '智慧',   cost: 2, type: 'spell', text: '抽 2 张牌', spell: 'draw', value: 2 },
};
const DECK = Object.keys(CARD_DEFS).flatMap((id) => [id, id, id]); // 24 张
const MAX_BOARD = 5;
const MAX_HAND = 8;

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function fail(msg) { return { ok: false, msg }; }
function ok() { return { ok: true }; }

function drawCards(state, p, n) {
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) {
      p.fatigue += 1;
      p.hp -= p.fatigue;
      state.log.push(`牌库已空，疲劳伤害 ${p.fatigue}`);
      continue;
    }
    const id = p.deck.pop();
    if (p.hand.length < MAX_HAND) p.hand.push({ uid: state.uid++, id });
    else state.log.push('手牌已满，抽到的牌被烧掉了');
  }
}

function checkOver(state) {
  if (state.over) return;
  const a = state.players[0].hp;
  const b = state.players[1].hp;
  if (a <= 0 && b <= 0) { state.over = true; state.winner = null; state.reason = '双方同归于尽，平局'; }
  else if (a <= 0) { state.over = true; state.winner = 1; state.reason = `${state.names[1]} 获胜`; }
  else if (b <= 0) { state.over = true; state.winner = 0; state.reason = `${state.names[0]} 获胜`; }
  if (state.over) state.log.push(`🏆 ${state.reason}`);
}

function cleanupDead(state) {
  [0, 1].forEach((s) => {
    const p = state.players[s];
    const dead = p.board.filter((m) => m.hp <= 0);
    if (dead.length) {
      p.board = p.board.filter((m) => m.hp > 0);
      dead.forEach((m) => state.log.push(`${CARD_DEFS[m.id].name} 被消灭了`));
    }
  });
}

function startTurn(state, seat) {
  state.turn = seat;
  state.turnNo += 1;
  const p = state.players[seat];
  p.maxMana = Math.min(10, p.maxMana + 1);
  p.mana = p.maxMana;
  p.board.forEach((m) => { m.canAttack = true; });
  drawCards(state, p, 1);
  state.log.push(`—— ${state.names[seat]} 的回合（${p.maxMana} 法力）——`);
  checkOver(state);
}

function endTurn(state) {
  if (state.over) return;
  startTurn(state, 1 - state.turn);
}

function init(names, rng) {
  const state = {
    names, turn: 0, turnNo: 0, uid: 1,
    players: [], log: [], over: false, winner: null, reason: '',
  };
  for (let s = 0; s < 2; s++) {
    const deck = shuffle(DECK.slice(), rng);
    state.players.push({ hp: 30, maxMana: 0, mana: 0, deck, hand: [], board: [], fatigue: 0 });
  }
  for (let s = 0; s < 2; s++) drawCards(state, state.players[s], 3);
  state.log.push('对局开始：双方英雄 30 点生命，先手为玩家 1。');
  startTurn(state, 0);
  return state;
}

function act(state, seat, a, rng) {
  if (state.over) return fail('对局已结束');
  if (seat !== state.turn) return fail('还没轮到你');
  if (!a || typeof a.type !== 'string') return fail('无效操作');
  const me = state.players[seat];
  const foe = state.players[1 - seat];
  const name = state.names[seat];

  if (a.type === 'end') { endTurn(state); return ok(); }

  if (a.type === 'play') {
    const hi = a.hand | 0;
    const c = me.hand[hi];
    if (!c) return fail('没有这张手牌');
    const def = CARD_DEFS[c.id];
    if (me.mana < def.cost) return fail('法力不足');
    if (def.type === 'minion' && me.board.length >= MAX_BOARD) return fail('场上随从已满（最多 5 个）');
    me.mana -= def.cost;
    me.hand.splice(hi, 1);
    if (def.type === 'minion') {
      me.board.push({
        uid: state.uid++, id: c.id, atk: def.atk, hp: def.hp, maxHp: def.hp,
        taunt: !!def.taunt, charge: !!def.charge, canAttack: !!def.charge,
      });
      state.log.push(`${name} 召唤了 ${def.name}`);
    } else if (def.spell === 'damage') {
      foe.hp -= def.value;
      state.log.push(`${name} 使用 ${def.name}，对敌方英雄造成 ${def.value} 点伤害`);
    } else if (def.spell === 'heal') {
      const before = me.hp;
      me.hp = Math.min(30, me.hp + def.value);
      state.log.push(`${name} 使用 ${def.name}，回复 ${me.hp - before} 点生命`);
    } else if (def.spell === 'draw') {
      drawCards(state, me, def.value);
      state.log.push(`${name} 使用 ${def.name}，抽了 ${def.value} 张牌`);
    }
    checkOver(state);
    return ok();
  }

  if (a.type === 'attack') {
    const from = a.from | 0;
    const m = me.board[from];
    if (!m) return fail('没有这个随从');
    if (!m.canAttack) return fail('该随从本回合无法攻击');
    const taunts = foe.board.filter((x) => x.taunt);
    if (a.target === 'hero') {
      if (taunts.length) return fail('必须先攻击嘲讽随从');
      foe.hp -= m.atk;
      m.canAttack = false;
      state.log.push(`${name} 的 ${CARD_DEFS[m.id].name} 攻击了敌方英雄，造成 ${m.atk} 点伤害`);
    } else {
      const ti = a.target | 0;
      const t = foe.board[ti];
      if (!t) return fail('目标无效');
      if (taunts.length && !t.taunt) return fail('必须先攻击嘲讽随从');
      t.hp -= m.atk;
      m.hp -= t.atk;
      m.canAttack = false;
      state.log.push(`${name} 的 ${CARD_DEFS[m.id].name} 攻击了 ${CARD_DEFS[t.id].name}`);
      cleanupDead(state);
    }
    checkOver(state);
    return ok();
  }

  return fail('未知操作');
}

function expandCard(c, p) {
  const d = CARD_DEFS[c.id];
  return {
    uid: c.uid, id: c.id, name: d.name, cost: d.cost, type: d.type,
    atk: d.atk || 0, hp: d.hp || 0, taunt: !!d.taunt, charge: !!d.charge, text: d.text,
    playable: d.cost <= p.mana,
  };
}

function expandMinion(m) {
  const d = CARD_DEFS[m.id];
  return {
    uid: m.uid, id: m.id, name: d.name, atk: m.atk, hp: m.hp, maxHp: m.maxHp,
    taunt: m.taunt, charge: m.charge, canAttack: m.canAttack, text: d.text,
  };
}

function view(state, seat) {
  const mine = state.players[seat];
  const opp = state.players[1 - seat];
  return {
    turn: state.turn, over: state.over, winner: state.winner, reason: state.reason,
    names: state.names,
    you: {
      hp: mine.hp, mana: mine.mana, maxMana: mine.maxMana, deckCount: mine.deck.length,
      hand: mine.hand.map((c) => expandCard(c, mine)),
      board: mine.board.map(expandMinion),
    },
    opp: {
      hp: opp.hp, mana: opp.mana, maxMana: opp.maxMana, deckCount: opp.deck.length,
      handCount: opp.hand.length, board: opp.board.map(expandMinion),
    },
    log: state.log.slice(-14),
  };
}

module.exports = { id: 'card', name: '卡牌对战', desc: '英雄 · 法力 · 随从 · 法术', init, act, view };
