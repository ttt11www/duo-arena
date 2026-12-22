'use strict';
// 英雄 vs 地牢主：座位 0 是英雄，座位 1 是地牢主
const N = 7;
const MAX_MONSTERS = 4;
const MAX_TRAPS = 5;
const MONSTER_HP = 4;
const MONSTER_ATK = 2;
const SPAWN_COST = 3;
const TRAP_COST = 2;
const TRAP_DMG = 4;
const SCOUT_CD = 5;
const REST_HEAL = 4;
const ENERGY_GAIN = 3;
const ENERGY_MAX = 10;

function fail(msg) { return { ok: false, msg }; }
function ok() { return { ok: true }; }

function inside(x, y) { return x >= 0 && x < N && y >= 0 && y < N; }
function monsterAt(state, x, y) { return state.monsters.some((m) => m.x === x && m.y === y); }
function adjacent(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by) === 1; }

function init(names) {
  return {
    names, N, turn: 0, heroTurns: 0,
    hero: { x: 0, y: 0, hp: 15, maxHp: 15, atk: 4, scoutCd: 0 },
    dm: { energy: 0, maxEnergy: ENERGY_MAX },
    monsters: [], traps: [], exit: { x: N - 1, y: N - 1 },
    uid: 1,
    log: [
      '地牢开启：英雄从左上角出发，目标是抵达右下角出口。',
      '地牢主每回合获得 3 点能量，可以召唤怪物或布置陷阱。',
    ],
    over: false, winner: null, reason: '',
  };
}

function win(state, seat, reason) {
  state.over = true;
  state.winner = seat;
  state.reason = reason;
  state.log.push(`🏆 ${reason}`);
}

function afterDmAction(state) {
  state.turn = 0;
  state.heroTurns += 1;
  if (state.hero.scoutCd > 0) state.hero.scoutCd -= 1;
  state.log.push('—— 英雄的回合 ——');
}

function afterHeroAction(state) {
  if (state.over) return;
  state.turn = 1;
  state.dm.energy = Math.min(state.dm.maxEnergy, state.dm.energy + ENERGY_GAIN);
  const h = state.hero;
  for (const m of state.monsters) {
    if (adjacent(m.x, m.y, h.x, h.y)) {
      h.hp -= m.atk;
      state.log.push(`👹 怪物攻击英雄，造成 ${m.atk} 点伤害`);
    }
  }
  if (h.hp <= 0) {
    win(state, 1, '英雄被怪物击败，地牢主获胜！');
    return;
  }
  state.log.push(`—— 地牢主的回合（能量 ${state.dm.energy}）——`);
}

function act(state, seat, a, rng) {
  if (state.over) return fail('对局已结束');
  if (!a || typeof a.type !== 'string') return fail('无效操作');
  if (seat !== state.turn) return fail('还没轮到你');
  const h = state.hero;

  // ===== 英雄（座位 0） =====
  if (seat === 0) {
    if (a.type === 'move') {
      const dx = a.dx | 0;
      const dy = a.dy | 0;
      if (Math.abs(dx) + Math.abs(dy) !== 1) return fail('只能移动一格');
      const nx = h.x + dx;
      const ny = h.y + dy;
      if (!inside(nx, ny)) return fail('超出边界');
      if (monsterAt(state, nx, ny)) return fail('有怪物挡路');
      h.x = nx; h.y = ny;
      if (nx === state.exit.x && ny === state.exit.y) {
        state.log.push('🚪 英雄抵达出口！');
        win(state, 0, '英雄成功逃出地牢！');
        return ok();
      }
      const ti = state.traps.findIndex((t) => t.x === nx && t.y === ny);
      if (ti >= 0) {
        state.traps.splice(ti, 1);
        h.hp -= TRAP_DMG;
        state.log.push(`💥 英雄踩中陷阱，受到 ${TRAP_DMG} 点伤害（剩余生命 ${Math.max(0, h.hp)}）`);
        if (h.hp <= 0) { win(state, 1, '英雄被陷阱击倒，地牢主获胜！'); return ok(); }
      } else {
        state.log.push(`英雄移动到 (${nx}, ${ny})`);
      }
      afterHeroAction(state);
      return ok();
    }

    if (a.type === 'attack') {
      const m = state.monsters.find((x) => x.id === a.id);
      if (!m) return fail('怪物不存在');
      if (!adjacent(m.x, m.y, h.x, h.y)) return fail('只能攻击相邻的怪物');
      m.hp -= h.atk;
      if (m.hp <= 0) {
        state.monsters = state.monsters.filter((x) => x !== m);
        state.log.push('🗡 英雄击杀了一只怪物');
      } else {
        state.log.push(`🗡 英雄攻击怪物，怪物剩余 ${m.hp} 点生命`);
      }
      afterHeroAction(state);
      return ok();
    }

    if (a.type === 'rest') {
      const before = h.hp;
      h.hp = Math.min(h.maxHp, h.hp + REST_HEAL);
      state.log.push(`💤 英雄休息，回复 ${h.hp - before} 点生命`);
      afterHeroAction(state);
      return ok();
    }

    if (a.type === 'scout') {
      if (h.scoutCd > 0) return fail(`侦查冷却中（还需 ${h.scoutCd} 回合）`);
      state.traps.forEach((t) => { t.revealed = true; });
      h.scoutCd = SCOUT_CD;
      state.log.push('🔍 英雄使用了侦查，所有已有陷阱的位置被揭晓！');
      afterHeroAction(state);
      return ok();
    }

    return fail('未知操作');
  }

  // ===== 地牢主（座位 1） =====
  if (a.type === 'spawn') {
    if (state.dm.energy < SPAWN_COST) return fail('能量不足');
    const x = a.x | 0;
    const y = a.y | 0;
    if (!inside(x, y)) return fail('超出边界');
    if (x === h.x && y === h.y) return fail('不能放在英雄所在格');
    if (x === state.exit.x && y === state.exit.y) return fail('不能放在出口');
    if (monsterAt(state, x, y)) return fail('该格已有怪物');
    if (state.traps.some((t) => t.x === x && t.y === y)) return fail('该格已有陷阱');
    if (state.monsters.length >= MAX_MONSTERS) return fail(`怪物数量已达上限（${MAX_MONSTERS}）`);
    state.dm.energy -= SPAWN_COST;
    state.monsters.push({ id: state.uid++, x, y, hp: MONSTER_HP, atk: MONSTER_ATK });
    state.log.push(`👹 地牢主在 (${x}, ${y}) 召唤了怪物`);
    afterDmAction(state);
    return ok();
  }

  if (a.type === 'trap') {
    if (state.dm.energy < TRAP_COST) return fail('能量不足');
    const x = a.x | 0;
    const y = a.y | 0;
    if (!inside(x, y)) return fail('超出边界');
    if (x === h.x && y === h.y) return fail('不能放在英雄所在格');
    if (x === state.exit.x && y === state.exit.y) return fail('不能放在出口');
    if (monsterAt(state, x, y)) return fail('该格已有怪物');
    if (state.traps.some((t) => t.x === x && t.y === y)) return fail('该格已有陷阱');
    if (state.traps.length >= MAX_TRAPS) return fail(`陷阱数量已达上限（${MAX_TRAPS}）`);
    state.dm.energy -= TRAP_COST;
    state.traps.push({ x, y, revealed: false });
    state.log.push('地牢主在暗中布下了一个陷阱');
    afterDmAction(state);
    return ok();
  }

  if (a.type === 'moveMonster') {
    const m = state.monsters.find((x) => x.id === a.id);
    if (!m) return fail('怪物不存在');
    const dx = a.dx | 0;
    const dy = a.dy | 0;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return fail('只能移动一格');
    const nx = m.x + dx;
    const ny = m.y + dy;
    if (!inside(nx, ny)) return fail('超出边界');
    if (nx === h.x && ny === h.y) return fail('不能移动到英雄所在格');
    if (nx === state.exit.x && ny === state.exit.y) return fail('不能移动到出口');
    if (monsterAt(state, nx, ny)) return fail('该格已有怪物');
    m.x = nx; m.y = ny;
    state.log.push('👹 地牢主移动了一只怪物');
    afterDmAction(state);
    return ok();
  }

  if (a.type === 'endTurn') {
    state.log.push('地牢主结束了回合');
    afterDmAction(state);
    return ok();
  }

  return fail('未知操作');
}

function view(state, seat) {
  const isHero = seat === 0;
  const traps = isHero
    ? state.traps.filter((t) => t.revealed).map((t) => ({ x: t.x, y: t.y }))
    : state.traps.map((t) => ({ x: t.x, y: t.y, revealed: !!t.revealed }));
  return {
    N: state.N, turn: state.turn, over: state.over, winner: state.winner, reason: state.reason,
    names: state.names, youAreHero: isHero,
    hero: { ...state.hero }, dm: { ...state.dm },
    monsters: state.monsters.map((m) => ({ ...m })),
    traps, exit: { ...state.exit },
    trapCount: isHero ? undefined : state.traps.length,
    monsterCount: isHero ? undefined : state.monsters.length,
    log: state.log.slice(-14),
  };
}

module.exports = { id: 'dungeon', name: '英雄 vs 地牢主', desc: '一人闯关 · 一人布怪', init, act, view };
