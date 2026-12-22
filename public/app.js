'use strict';
// 双人联机五合一 —— 客户端
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const GAMES = [
  { id: 'card', name: '卡牌对战', icon: '🃏', desc: '英雄 · 法力 · 随从 · 法术' },
  { id: 'monopoly', name: '大富翁', icon: '🎲', desc: '掷骰买地 · 收租破产' },
  { id: 'dungeon', name: '英雄 vs 地牢主', icon: '⚔️', desc: '一人闯关 · 一人布怪' },
  { id: 'catmouse', name: '猫鼠', icon: '🐭', desc: '迷宫追逐 · 抢奶酪' },
  { id: 'setsolve', name: '设局 vs 破局', icon: '🕳️', desc: '暗布陷阱 · 探路闯关' },
];
const gameName = (id) => (GAMES.find((g) => g.id === id) || { name: id }).name;

let ws = null;
let token = localStorage.getItem('da_token') || '';
let myName = localStorage.getItem('da_name') || '';
let current = null;
let ui = {};
let connOk = false;

function send(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  else toast('连接中，请稍候再试');
}

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function setConn(on) {
  connOk = on;
  const el = $('#conn');
  el.textContent = on ? '● 已连接' : '○ 重连中…';
  el.classList.toggle('on', on);
}

function connect() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}`);
  ws.onopen = () => {
    setConn(true);
    send({ t: 'hello', token: token || undefined, name: myName || undefined });
  };
  ws.onclose = () => {
    setConn(false);
    setTimeout(connect, 1200);
  };
  ws.onerror = () => { try { ws.close(); } catch (e) {} };
  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    handle(msg);
  };
}

function handle(msg) {
  switch (msg.t) {
    case 'welcome':
      token = msg.token;
      localStorage.setItem('da_token', token);
      break;
    case 'no_room':
      if (current) { current = null; ui = {}; showScreen('lobby'); }
      break;
    case 'error':
      toast(msg.msg || '出错了');
      break;
    case 'lobby':
      current = msg; ui = {};
      showScreen('room');
      renderRoom();
      break;
    case 'state':
      current = msg; ui = {};
      showScreen('game');
      renderGame();
      break;
  }
}

function showScreen(name) {
  for (const id of ['lobby', 'room', 'game']) {
    $('#' + id).classList.toggle('hidden', id !== name);
  }
}

/* ================= 大厅 ================= */
let lobbyBuilt = false;
function buildLobby() {
  if (lobbyBuilt) return;
  lobbyBuilt = true;
  const lobby = $('#lobby');
  lobby.innerHTML = `
    <div class="hero">
      <h1>双人联机 · 五合一</h1>
      <p>手机可玩 · 同一房间 · 远程联机</p>
    </div>
    <label class="field">昵称
      <input id="nameInput" maxlength="12" placeholder="输入你的昵称" value="${esc(myName)}" />
    </label>
    <div class="section-title">选择游戏并创建房间</div>
    <div class="game-grid" id="gameGrid"></div>
    <div class="section-title">加入好友的房间</div>
    <div class="join-row">
      <input id="codeInput" maxlength="4" placeholder="房间码" autocapitalize="characters" autocomplete="off" />
      <button id="joinBtn" class="btn primary">加入</button>
    </div>
  `;
  $('#gameGrid').innerHTML = GAMES.map((g) => `
    <button class="game-card" data-game="${g.id}">
      <span class="gicon">${g.icon}</span>
      <span class="gname">${esc(g.name)}</span>
      <span class="gdesc">${esc(g.desc)}</span>
    </button>`).join('');
  $('#gameGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-game]');
    if (!btn) return;
    send({ t: 'create', game: btn.dataset.game, name: saveName() });
  });
  $('#joinBtn').addEventListener('click', () => {
    const code = ($('#codeInput').value || '').trim().toUpperCase();
    if (!code) return toast('请输入房间码');
    send({ t: 'join', code, name: saveName() });
  });
  $('#nameInput').addEventListener('input', (e) => {
    myName = e.target.value.slice(0, 12);
    localStorage.setItem('da_name', myName);
  });
}

function saveName() {
  const el = $('#nameInput');
  if (el) {
    myName = (el.value || '').trim().slice(0, 12) || '玩家';
    localStorage.setItem('da_name', myName);
  }
  return myName || '玩家';
}

/* ================= 房间 ================= */
function renderRoom() {
  const m = current;
  if (!m || m.t !== 'lobby') return;
  const isHost = m.seat === 0;
  const seats = [0, 1].map((i) => {
    const p = m.players.find((x) => x.seat === i);
    return `<div class="seat ${p ? '' : 'empty'}">
      <span class="seat-no">P${i + 1}</span>
      <span class="seat-name">${p ? esc(p.name) + (i === m.seat ? '（你）' : '') : '等待加入…'}</span>
      <span class="dot ${p ? (p.connected ? 'on' : 'off') : ''}"></span>
    </div>`;
  }).join('');
  const g = GAMES.find((x) => x.id === m.game) || GAMES[0];
  const canStart = m.players.length === 2 && m.players.every((p) => p && p.connected);
  const gameOpts = GAMES.map((x) => `<option value="${x.id}" ${x.id === m.game ? 'selected' : ''}>${x.name}</option>`).join('');
  $('#room').innerHTML = `
    <div class="panel center">
      <div class="muted">房间码</div>
      <div class="code">${m.code}</div>
      <div class="muted">把房间码告诉好友，或直接发送邀请链接</div>
      <div class="row">
        <button class="btn" data-r="copy-code">复制房间码</button>
        <button class="btn" data-r="copy-link">复制邀请链接</button>
      </div>
    </div>
    <div class="panel">${seats}</div>
    <div class="panel">
      <label class="field">游戏${isHost ? '' : '（由房主选择）'}
        <select id="gameSelect" ${isHost ? '' : 'disabled'}>${gameOpts}</select>
      </label>
      <p class="muted">${esc(g.desc)}</p>
      ${isHost ? '' : '<p class="muted">等待房主开始游戏…</p>'}
    </div>
    <div class="row">
      ${isHost ? `<button class="btn primary" data-r="start" ${canStart ? '' : 'disabled'}>开始游戏</button>` : ''}
      <button class="btn danger" data-r="leave">离开房间</button>
    </div>
    <div class="hint">房间 ${m.code} · ${esc(g.name)} · 两名玩家就位后由房主开始</div>
  `;
}

$('#room').addEventListener('click', (e) => {
  const el = e.target.closest('[data-r]');
  if (!el) return;
  const m = current;
  if (!m) return;
  const r = el.dataset.r;
  if (r === 'copy-code') {
    if (navigator.clipboard) navigator.clipboard.writeText(m.code).then(() => toast('已复制房间码'), () => toast(m.code));
    else toast(m.code);
  } else if (r === 'copy-link') {
    const url = `${location.origin}${location.pathname}?room=${m.code}`;
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('已复制邀请链接'), () => toast(url));
    else toast(url);
  } else if (r === 'start') {
    send({ t: 'start' });
  } else if (r === 'leave') {
    send({ t: 'leave' });
    current = null;
    showScreen('lobby');
  }
});

$('#room').addEventListener('change', (e) => {
  if (e.target && e.target.id === 'gameSelect') {
    send({ t: 'setgame', game: e.target.value });
  }
});

/* ================= 游戏通用 ================= */
function turnText(v, seat) {
  if (v.phase === 'between') return '本局结束，准备交换角色';
  if (v.turn === null || v.turn === undefined) return '等待中…';
  if (v.turn === seat) return '轮到你行动';
  return '等待对手行动';
}

function renderGame() {
  const m = current;
  if (!m || m.t !== 'state') return;
  const v = m.view;
  const youTurn = v.turn === m.seat && !v.over;
  let body = '';
  if (m.game === 'card') body = renderCard(v, m.seat);
  else if (m.game === 'monopoly') body = renderMonopoly(v, m.seat);
  else if (m.game === 'dungeon') body = renderDungeon(v, m.seat);
  else if (m.game === 'catmouse') body = renderCatmouse(v, m.seat);
  else if (m.game === 'setsolve') body = renderSetsolve(v, m.seat);

  const head = `
    <div class="game-head">
      <div><b>${esc(gameName(m.game))}</b><span class="room-tag">房间 ${m.code}</span></div>
      <div>${m.players.map((p) => `<span class="pchip ${p.seat === m.seat ? 'me' : ''} ${p.connected ? '' : 'off'}">${esc(p.name)}</span>`).join(' ')}</div>
    </div>`;
  const turnBar = v.over ? '' : `<div class="turn-bar ${youTurn ? 'mine' : 'theirs'}">${turnText(v, m.seat)}</div>`;
  const overBar = v.over ? `<div class="over-bar">${v.winner == null ? '🤝 平局' : (v.winner === m.seat ? '🎉 你赢了！' : '💀 你输了')}
      <div class="muted" style="font-weight:400">${esc(v.reason || '')}</div>
      <button class="btn primary small" data-a="rematch">再来一局</button>
    </div>` : '';
  const logHtml = (v.log || []).slice().reverse().map((l) => `<div class="log-line">${esc(l)}</div>`).join('');

  $('#game').innerHTML = `${head}${turnBar}${overBar}
    ${body}
    <div class="row"><button class="btn danger small" data-a="leave">离开房间</button></div>
    <div class="log-panel"><div class="log-title">对局记录</div>${logHtml}</div>`;
}

/* ================= 卡牌对战 ================= */
function renderCard(v, seat) {
  const you = v.you;
  const opp = v.opp;
  const youTurn = v.turn === seat && !v.over;
  const sel = ui.sel;
  let h = '';

  h += `<div class="panel">
    <div class="pstat"><span class="who">对手</span><span class="hp">❤ ${opp.hp}</span><span class="mana">💧 ${opp.mana}/${opp.maxMana}</span><span>🖐 手牌 ${opp.handCount}</span><span>🃏 牌库 ${opp.deckCount}</span></div>
    <div class="board">${opp.board.map((mn, i) => {
      const tauntBlock = opp.board.some((x) => x.taunt) && !mn.taunt;
      const tgt = sel != null && youTurn && !tauntBlock;
      return `<div class="minion ${mn.taunt ? 'taunt' : ''} ${tgt ? 'target' : ''}" data-a="card-hit" data-i="${i}">
        <div class="mname">${esc(mn.name)}</div>
        <div class="mstats"><span class="matk">⚔ ${mn.atk}</span><span class="mhp">❤ ${mn.hp}</span></div>
        ${mn.taunt ? '<div class="mkw">嘲讽</div>' : ''}
      </div>`;
    }).join('') || '<div class="empty-hint">对手场上没有随从</div>'}</div>
    ${sel != null && youTurn && !opp.board.some((x) => x.taunt) ? '<button class="btn small" data-a="card-hero">攻击敌方英雄</button>' : ''}
  </div>`;

  h += `<div class="panel">
    <div class="pstat"><span class="who">你</span><span class="hp">❤ ${you.hp}</span><span class="mana">💧 ${you.mana}/${you.maxMana}</span><span>🃏 牌库 ${you.deckCount}</span></div>
    <div class="board">${you.board.map((mn, i) => `
      <div class="minion ${mn.taunt ? 'taunt' : ''} ${mn.canAttack && youTurn ? 'ready' : ''} ${sel === i ? 'sel' : ''}" data-a="card-sel" data-i="${i}">
        <div class="mname">${esc(mn.name)}</div>
        <div class="mstats"><span class="matk">⚔ ${mn.atk}</span><span class="mhp">❤ ${mn.hp}</span></div>
        ${mn.taunt ? '<div class="mkw">嘲讽</div>' : ''}
      </div>`).join('') || '<div class="empty-hint">你还没有随从</div>'}</div>
    <div class="hand">${you.hand.map((c, i) => `
      <button class="hcard ${c.type} ${c.playable && youTurn ? '' : 'dis'}" data-a="card-play" data-i="${i}">
        <div class="hcost">${c.cost}</div>
        <div class="hname">${esc(c.name)}</div>
        <div class="hdesc">${c.type === 'minion'
          ? `⚔ ${c.atk} ❤ ${c.hp}${c.taunt ? ' · 嘲讽' : ''}${c.charge ? ' · 冲锋' : ''}`
          : esc(c.text)}</div>
      </button>`).join('')}</div>
  </div>`;

  h += `<div class="row"><button class="btn primary" data-a="card-end" ${youTurn ? '' : 'disabled'}>结束回合</button></div>`;
  h += `<div class="hint">点手牌打出；点自己的随从再点对手随从或「攻击敌方英雄」进攻。</div>`;
  return h;
}

/* ================= 大富翁 ================= */
function renderMonopoly(v, seat) {
  const youTurn = v.turn === seat && !v.over;
  const posOf = { 0: null, 1: null };
  posOf[v.you.seat] = v.you.pos;
  posOf[v.opp.seat] = v.opp.pos;
  let h = '';

  h += `<div class="players-row">
    ${[['you', v.you], ['opp', v.opp]].map(([k, p]) => `<div class="pcard ${k === 'you' ? 'you' : ''}">
      <div class="pname">${esc(v.names[p.seat])}${p.seat === seat ? '（你）' : ''}</div>
      <div class="pcash">💰 ${p.cash}</div>
      <div class="pnet">总资产 ${p.netWorth} · 地产 ${p.props.length} 处</div>
      <div class="ppos">位置：${esc(v.board[p.pos].name)}</div>
    </div>`).join('')}
  </div>`;

  h += `<div class="dice-row">🎲 ${v.dice ? `${v.dice[0]} + ${v.dice[1]} = ${v.dice[0] + v.dice[1]}` : '—'} · 第 ${v.round} 轮</div>`;

  h += `<div class="mono-board">${v.board.map((t) => {
    const tokens = [0, 1].filter((s) => posOf[s] === t.i).map((s) => (s === 0 ? '🔵' : '🔴')).join('');
    const cls = t.owner === 0 ? 'own0' : t.owner === 1 ? 'own1' : '';
    const price = t.t === 'prop' ? `<div class="tprice">${t.price} / 租${t.rent}</div>` : '';
    const extra = t.t === 'tax' ? `<div class="tprice">-${t.amount}</div>` : '';
    return `<div class="tile ${t.t} ${cls}">
      <div class="tname">${t.i} ${esc(t.name)}</div>${price}${extra}
      <div class="ttokens">${tokens}</div>
    </div>`;
  }).join('')}</div>`;

  if (v.pending) {
    if (v.pending.mine && v.turn === seat) {
      const tile = v.board[v.pending.tile];
      h += `<div class="row">
        <button class="btn primary" data-a="mono-buy">购买 ${esc(tile.name)}（${tile.price}）</button>
        <button class="btn" data-a="mono-skip">跳过</button>
      </div>`;
    } else {
      h += '<div class="hint">对手正在决定是否购买地产…</div>';
    }
  } else if (youTurn) {
    h += '<div class="row"><button class="btn primary" data-a="mono-roll">掷骰子</button></div>';
  } else {
    h += '<div class="hint">等待对手行动…</div>';
  }
  return h;
}

/* ================= 英雄 vs 地牢主 ================= */
function renderDungeon(v, seat) {
  const N = v.N;
  const trapSet = new Set(v.traps.map((t) => t.x + ',' + t.y));
  let cells = '';
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const key = x + ',' + y;
      let cls = 'cell';
      let inner = '';
      const mon = v.monsters.find((mm) => mm.x === x && mm.y === y);
      const isHero = v.hero.x === x && v.hero.y === y;
      if (isHero) { cls += ' hero'; inner = '🦸'; }
      else if (x === v.exit.x && y === v.exit.y) { cls += ' exit'; inner = '🚪'; }
      else if (mon) {
        cls += ' monster' + (ui.selMonster === mon.id ? ' sel' : '');
        inner = `👹<span class="mhp">${mon.hp}</span>`;
      } else if (trapSet.has(key)) { cls += ' trap'; inner = '🕳️'; }
      cells += `<button class="${cls}" data-a="dungeon-cell" data-x="${x}" data-y="${y}">${inner}</button>`;
    }
  }
  const youTurn = v.turn === seat && !v.over;
  let h = '';
  h += `<div class="info-row">
    <span>🦸 英雄 <b>${v.hero.hp}/${v.hero.maxHp}</b></span>
    <span>⚔ 攻击 <b>${v.hero.atk}</b></span>
    <span>⚡ 地牢主能量 <b>${v.dm.energy}/${v.dm.maxEnergy}</b></span>
  </div>`;
  h += `<div class="grid grid-7">${cells}</div>`;

  if (v.over) return h;

  if (seat === 0) {
    h += `<div class="row">
      <button class="btn" data-a="dungeon-rest" ${youTurn ? '' : 'disabled'}>💤 休息 +4</button>
      <button class="btn" data-a="dungeon-scout" ${youTurn && v.hero.scoutCd === 0 ? '' : 'disabled'}>🔍 侦查${v.hero.scoutCd ? `（${v.hero.scoutCd}）` : ''}</button>
    </div>`;
    h += `<div class="hint">${youTurn ? '点相邻格子移动；点相邻怪物攻击（攻击可秒杀）。切记：陷阱是看不见的。' : '等待地牢主行动…'}</div>`;
  } else {
    const spawnOn = ui.dmMode === 'spawn';
    const trapOn = ui.dmMode === 'trap';
    h += `<div class="row">
      <button class="btn ${spawnOn ? 'primary' : ''}" data-a="dungeon-mode-spawn">👹 放置怪物（${3}⚡）</button>
      <button class="btn ${trapOn ? 'primary' : ''}" data-a="dungeon-mode-trap">🕳️ 放置陷阱（${2}⚡）</button>
    </div>`;
    h += `<div class="row">
      <button class="btn" data-a="dungeon-mode-off">取消选择</button>
      <button class="btn primary" data-a="dungeon-end" ${youTurn ? '' : 'disabled'}>结束回合</button>
    </div>`;
    h += `<div class="info-row"><span>怪物 <b>${v.monsters.length}</b>/4</span><span>陷阱 <b>${v.trapCount}</b>/5</span></div>`;
    h += `<div class="hint">${youTurn
      ? (ui.dmMode ? '点一个空格放置。' : '点怪物可选中，再点它旁边的空格移动；或使用上方按钮布置。怪物每回合开始时攻击相邻英雄。')
      : '等待英雄行动…'}</div>`;
  }
  return h;
}

/* ================= 猫鼠 ================= */
function renderCatmouse(v, seat) {
  const N = v.N;
  let cells = '';
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const ch = v.walls[y][x];
      let cls = 'cell';
      let inner = '';
      if (ch === '#') { cls += ' wall'; }
      else {
        if (x === v.cheese.x && y === v.cheese.y) inner += '🧀';
        if (x === v.mouse.x && y === v.mouse.y) inner += '🐭';
        if (x === v.cat.x && y === v.cat.y) inner += '🐱';
      }
      cells += `<div class="${cls}">${inner}</div>`;
    }
  }
  const youTurn = v.turn === seat && !v.over;
  const isMouse = seat === 0;
  const cd = isMouse ? v.mouse.cd : v.cat.cd;
  let h = '';
  h += `<div class="info-row">
    <span class="badge">${isMouse ? '🐭 你是老鼠' : '🐱 你是猫'}</span>
    <span>剩余行动 <b>${v.maxMoves - v.moves}</b></span>
    <span>冲刺冷却 <b>${cd > 0 ? cd + ' 回合' : '就绪'}</b></span>
  </div>`;
  h += `<div class="grid grid-9">${cells}</div>`;
  if (v.over) return h;

  const dirs = [['up', '↑', 0, -1], ['down', '↓', 0, 1], ['left', '←', -1, 0], ['right', '→', 1, 0]];
  const btn = (d) => `<button class="btn" data-a="cm-step" data-dir="${d[0]}" data-dx="${d[2]}" data-dy="${d[3]}" ${youTurn ? '' : 'disabled'}><b>${d[1]}</b></button>`;
  h += `<div class="dpad">
    <span></span>${btn(dirs[0])}<span></span>
    ${btn(dirs[2])}<span></span>${btn(dirs[3])}
    <span></span>${btn(dirs[1])}<span></span>
  </div>`;
  h += `<div class="row"><button class="btn ${ui.dash ? 'primary' : ''}" data-a="cm-dash-toggle">${ui.dash ? '🚀 冲刺模式：开（再点关闭）' : `🚀 开启冲刺（2 格）${cd > 0 ? ' · 冷却中' : ''}`}</button></div>`;
  h += `<div class="hint">${isMouse ? '老鼠目标：走到 🧀 就赢。不要踩到猫。' : '猫的目标：走到老鼠所在格抓住它。'}方向键移动；开启冲刺后方向键会走 2 格。</div>`;
  return h;
}

/* ================= 设局 vs 破局 ================= */
function renderSetsolve(v, seat) {
  const N = v.N;
  const trapSet = new Set(v.traps.map((t) => t.x + ',' + t.y));
  const scannedMap = new Map(v.scanned.map((s) => [s.x + ',' + s.y, s.trap]));
  const triggered = new Set(v.triggered.map((t) => t.x + ',' + t.y));
  let cells = '';
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const key = x + ',' + y;
      let cls = 'cell';
      let inner = '';
      const isStart = x === v.start.x && y === v.start.y;
      const isGoal = x === v.goal.x && y === v.goal.y;
      const isSolver = x === v.solverPos.x && y === v.solverPos.y;
      if (isSolver) { cls += ' solver'; inner = '🧑'; }
      else if (isGoal) { cls += ' goal'; inner = '终'; }
      else if (isStart) { cls += ' start'; inner = '起'; }
      if (!isSolver) {
        if (trapSet.has(key)) { cls += ' trapknown'; inner = '🕳️'; }
        else if (triggered.has(key)) { cls += ' triggered'; inner = '💥'; }
        else if (scannedMap.has(key) && scannedMap.get(key) === false) { cls += ' safe'; inner = '·'; }
      }
      cells += `<button class="${cls}" data-a="ss-cell" data-x="${x}" data-y="${y}">${inner}</button>`;
    }
  }
  const phaseText = v.phase === 'place' ? '设局阶段' : v.phase === 'solve' ? '破局阶段' : v.phase === 'between' ? '准备下一局' : '对局结束';
  let h = '';
  h += `<div class="info-row">
    <span class="badge">${phaseText}</span>
    <span>第 <b>${v.round}</b>/2 局</span>
    <span>${esc(v.names[0])} <b>${v.scores[0]}</b> : <b>${v.scores[1]}</b> ${esc(v.names[1])}</span>
  </div>`;
  h += `<div class="info-row">
    <span>${v.youAreSetter ? '🧪 你是设局者' : '🧑 你是破局者'}</span>
    <span>❤ 生命 <b>${v.hp}/${v.maxHp}</b></span>
    <span>🔎 探测 <b>${v.scans}/${v.maxScans}</b></span>
    <span>🕳️ 已放置 <b>${v.trapsPlaced}/${v.trapCount}</b></span>
  </div>`;
  h += `<div class="grid grid-7">${cells}</div>`;

  if (v.over) return h;

  if (v.phase === 'place') {
    h += v.youAreSetter
      ? '<div class="hint">轮到你设局：点一个格子放置陷阱（不能放在起点和终点）。放满 5 个后自动进入破局阶段。</div>'
      : '<div class="hint">对手正在暗中布置陷阱…（你看不到陷阱位置）</div>';
  } else if (v.phase === 'solve') {
    h += `<div class="row"><button class="btn ${ui.scanMode ? 'primary' : ''}" data-a="ss-scan-toggle" ${v.youAreSetter || v.scans <= 0 ? 'disabled' : ''}>🔎 ${ui.scanMode ? '探测模式：开' : '开启探测'}</button></div>`;
    h += v.youAreSetter
      ? '<div class="hint">你是设局者，等待对手破局…可在探测记录中看到对手的探测结果。</div>'
      : `<div class="hint">${ui.scanMode ? '点任意未探测格进行探测（不消耗行动）。' : '点相邻格子移动。踩到陷阱会失去 1 点生命；生命归零则设局者获胜。' }</div>`;
  } else if (v.phase === 'between') {
    h += '<div class="row"><button class="btn primary" data-a="ss-next">开始下一局（交换角色）</button></div>';
  }
  return h;
}

/* ================= 事件分发 ================= */
$('#game').addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const m = current;
  if (!m || m.t !== 'state') return;
  const a = el.dataset.a;
  const v = m.view;
  const seat = m.seat;

  if (a === 'leave') {
    send({ t: 'leave' });
    current = null;
    showScreen('lobby');
    return;
  }
  if (a === 'rematch') { send({ t: 'rematch' }); return; }

  const youTurn = v.turn === seat && !v.over;
  const act = (obj) => send({ t: 'action', a: obj });

  if (a === 'card-play') {
    if (!youTurn) return toast('还没轮到你');
    act({ type: 'play', hand: Number(el.dataset.i) });
  } else if (a === 'card-sel') {
    if (!youTurn) return;
    const i = Number(el.dataset.i);
    ui.sel = ui.sel === i ? null : i;
    renderGame();
  } else if (a === 'card-hit') {
    if (!youTurn || ui.sel == null) return;
    act({ type: 'attack', from: ui.sel, target: Number(el.dataset.i) });
  } else if (a === 'card-hero') {
    if (!youTurn || ui.sel == null) return;
    act({ type: 'attack', from: ui.sel, target: 'hero' });
  } else if (a === 'card-end') {
    if (!youTurn) return;
    act({ type: 'end' });
  } else if (a === 'mono-roll') {
    if (!youTurn) return;
    act({ type: 'roll' });
  } else if (a === 'mono-buy') {
    act({ type: 'buy' });
  } else if (a === 'mono-skip') {
    act({ type: 'skip' });
  } else if (a === 'dungeon-cell') {
    if (!youTurn) return;
    const x = Number(el.dataset.x);
    const y = Number(el.dataset.y);
    if (seat === 0) {
      const dist = Math.abs(x - v.hero.x) + Math.abs(y - v.hero.y);
      const mon = v.monsters.find((mm) => mm.x === x && mm.y === y);
      if (dist === 1 && mon) act({ type: 'attack', id: mon.id });
      else if (dist === 1) act({ type: 'move', dx: x - v.hero.x, dy: y - v.hero.y });
      else toast('只能移动到相邻格，或攻击相邻怪物');
    } else {
      if (ui.dmMode === 'spawn') { act({ type: 'spawn', x, y }); return; }
      if (ui.dmMode === 'trap') { act({ type: 'trap', x, y }); return; }
      const mon = v.monsters.find((mm) => mm.x === x && mm.y === y);
      if (mon) {
        ui.selMonster = ui.selMonster === mon.id ? null : mon.id;
        renderGame();
        return;
      }
      if (ui.selMonster != null) {
        const sm = v.monsters.find((mm) => mm.id === ui.selMonster);
        if (sm && Math.abs(x - sm.x) + Math.abs(y - sm.y) === 1) {
          act({ type: 'moveMonster', id: sm.id, dx: x - sm.x, dy: y - sm.y });
          return;
        }
      }
      toast('先点一只怪物，再点它旁边的空格移动；或使用按钮布置');
    }
  } else if (a === 'dungeon-rest') {
    if (youTurn) act({ type: 'rest' });
  } else if (a === 'dungeon-scout') {
    if (youTurn) act({ type: 'scout' });
  } else if (a === 'dungeon-mode-spawn') {
    ui.dmMode = ui.dmMode === 'spawn' ? null : 'spawn';
    ui.selMonster = null;
    renderGame();
  } else if (a === 'dungeon-mode-trap') {
    ui.dmMode = ui.dmMode === 'trap' ? null : 'trap';
    ui.selMonster = null;
    renderGame();
  } else if (a === 'dungeon-mode-off') {
    ui.dmMode = null;
    ui.selMonster = null;
    renderGame();
  } else if (a === 'dungeon-end') {
    if (youTurn) act({ type: 'endTurn' });
  } else if (a === 'cm-step') {
    if (!youTurn) return toast('还没轮到你');
    const dx = Number(el.dataset.dx);
    const dy = Number(el.dataset.dy);
    act(ui.dash ? { type: 'dash', dx, dy } : { type: 'move', dx, dy });
  } else if (a === 'cm-dash-toggle') {
    if (!youTurn) return toast('还没轮到你');
    ui.dash = !ui.dash;
    renderGame();
  } else if (a === 'ss-cell') {
    const x = Number(el.dataset.x);
    const y = Number(el.dataset.y);
    if (v.phase === 'place' && v.youAreSetter && v.turn === seat) {
      act({ type: 'place', x, y });
    } else if (v.phase === 'solve' && !v.youAreSetter) {
      if (ui.scanMode) { act({ type: 'scan', x, y }); return; }
      const p = v.solverPos;
      if (Math.abs(x - p.x) + Math.abs(y - p.y) === 1) act({ type: 'move', dx: x - p.x, dy: y - p.y });
      else toast('只能移动到相邻格');
    }
  } else if (a === 'ss-scan-toggle') {
    ui.scanMode = !ui.scanMode;
    renderGame();
  } else if (a === 'ss-next') {
    act({ type: 'next' });
  }
});

/* ================= 启动 ================= */
buildLobby();
const qs = new URLSearchParams(location.search);
if (qs.get('room')) {
  const ci = $('#codeInput');
  if (ci) ci.value = qs.get('room').toUpperCase();
}
connect();
