'use strict';
// Cloudflare Workers 版本（由 worker/build.mjs 生成 worker/worker.js）：
// - 所有 WebSocket 连接路由到同一个 Durable Object（名字固定 global），内存中保存房间状态；
// - 静态文件（index.html / style.css / app.js）内嵌在脚本里，不依赖 Workers Assets。
const STATIC = {"/":["text/html; charset=utf-8","<!doctype html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\" />\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\" />\n<meta name=\"theme-color\" content=\"#0d101c\" />\n<title>双人联机 · 五合一</title>\n<link rel=\"stylesheet\" href=\"style.css\" />\n</head>\n<body>\n<div id=\"app\">\n  <header id=\"topbar\">\n    <div id=\"brand\">⚔ 双人联机 · 五合一</div>\n    <div id=\"conn\" class=\"conn\">连接中…</div>\n  </header>\n  <main>\n    <section id=\"lobby\" class=\"screen\"></section>\n    <section id=\"room\" class=\"screen hidden\"></section>\n    <section id=\"game\" class=\"screen hidden\"></section>\n  </main>\n  <div id=\"toast\" class=\"toast\"></div>\n</div>\n<script src=\"app.js\"></script>\n</body>\n</html>\n"],"/index.html":["text/html; charset=utf-8","<!doctype html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\" />\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\" />\n<meta name=\"theme-color\" content=\"#0d101c\" />\n<title>双人联机 · 五合一</title>\n<link rel=\"stylesheet\" href=\"style.css\" />\n</head>\n<body>\n<div id=\"app\">\n  <header id=\"topbar\">\n    <div id=\"brand\">⚔ 双人联机 · 五合一</div>\n    <div id=\"conn\" class=\"conn\">连接中…</div>\n  </header>\n  <main>\n    <section id=\"lobby\" class=\"screen\"></section>\n    <section id=\"room\" class=\"screen hidden\"></section>\n    <section id=\"game\" class=\"screen hidden\"></section>\n  </main>\n  <div id=\"toast\" class=\"toast\"></div>\n</div>\n<script src=\"app.js\"></script>\n</body>\n</html>\n"],"/style.css":["text/css; charset=utf-8",":root {\n  --bg: #0d101c;\n  --panel: #151a2d;\n  --panel2: #1b2138;\n  --line: #2a3254;\n  --text: #e9ecff;\n  --muted: #8b93b8;\n  --accent: #5b8cff;\n  --accent2: #3d63e0;\n  --gold: #ffcc66;\n  --danger: #ff5c7a;\n  --ok: #4ade80;\n}\n* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }\nhtml, body { margin: 0; padding: 0; background: var(--bg); color: var(--text); }\nbody {\n  font-family: system-ui, -apple-system, \"Segoe UI\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif;\n  font-size: 15px; line-height: 1.45; overscroll-behavior-y: none;\n  background:\n    radial-gradient(1200px 500px at 50% -10%, rgba(91, 140, 255, .18), transparent 60%),\n    var(--bg);\n  min-height: 100vh;\n}\n#app { max-width: 760px; margin: 0 auto; padding: 0 12px 48px; }\n#topbar { display: flex; justify-content: space-between; align-items: center; padding: 12px 2px; position: sticky; top: 0; z-index: 20; background: rgba(13, 16, 28, .88); backdrop-filter: blur(10px); }\n#brand { font-weight: 700; letter-spacing: .5px; }\n.conn { font-size: 12px; color: var(--muted); }\n.conn.on { color: var(--ok); }\n.hidden { display: none !important; }\n.btn {\n  border: 1px solid var(--line); background: var(--panel2); color: var(--text);\n  border-radius: 12px; padding: 10px 14px; min-height: 44px; font-size: 15px; cursor: pointer;\n  touch-action: manipulation;\n}\n.btn:active { transform: scale(.98); }\n.btn.primary { background: linear-gradient(180deg, var(--accent), var(--accent2)); border-color: var(--accent); color: #fff; font-weight: 600; }\n.btn.danger { border-color: rgba(255, 92, 122, .5); color: #ffb3c1; }\n.btn.small { min-height: 36px; padding: 6px 12px; font-size: 13px; }\n.btn:disabled { opacity: .4; }\n.row { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin: 10px 0; }\n.panel { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 12px; margin: 10px 0; }\n.muted { color: var(--muted); font-size: 12px; }\n.section-title { font-size: 13px; color: var(--muted); margin: 16px 4px 8px; }\n\n/* lobby */\n.hero { text-align: center; padding: 14px 0 6px; }\n.hero h1 { font-size: 22px; margin: 6px 0; }\n.hero p { margin: 0; color: var(--muted); font-size: 13px; }\n.field { display: block; margin: 10px 0; font-size: 13px; color: var(--muted); }\n.field input, .field select, #lobby input {\n  width: 100%; margin-top: 6px; padding: 12px; font-size: 16px; color: var(--text);\n  background: var(--panel2); border: 1px solid var(--line); border-radius: 12px; min-height: 46px;\n}\n#lobby .join-row { display: flex; gap: 8px; }\n#lobby .join-row input { flex: 1; margin-top: 0; text-transform: uppercase; letter-spacing: 2px; }\n.game-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }\n.game-card {\n  display: flex; flex-direction: column; gap: 2px; align-items: flex-start; text-align: left;\n  background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 12px;\n  color: var(--text); cursor: pointer; min-height: 92px;\n}\n.game-card:active { transform: scale(.98); }\n.gicon { font-size: 22px; }\n.gname { font-weight: 600; }\n.gdesc { font-size: 12px; color: var(--muted); }\n\n/* room */\n.code { font-size: 40px; font-weight: 800; letter-spacing: 10px; text-align: center; color: var(--accent); margin: 6px 0 2px; }\n.center { text-align: center; }\n.seat { display: flex; align-items: center; gap: 10px; padding: 8px 4px; }\n.seat-no { font-weight: 700; color: var(--gold); width: 30px; }\n.seat.empty .seat-name { color: var(--muted); }\n.dot { width: 9px; height: 9px; border-radius: 50%; margin-left: auto; background: #555; }\n.dot.on { background: var(--ok); }\n.dot.off { background: var(--danger); }\n.row { display: flex; gap: 8px; }\n.row > * { flex: 1; }\n\n/* game */\n.game-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 4px 2px 6px; flex-wrap: wrap; }\n.room-tag { font-size: 11px; color: var(--muted); margin-left: 6px; border: 1px solid var(--line); padding: 1px 6px; border-radius: 8px; }\n.pchip { font-size: 12px; padding: 2px 8px; border-radius: 10px; background: var(--panel2); color: var(--muted); }\n.pchip.me { color: var(--text); border: 1px solid var(--accent); }\n.pchip.off { opacity: .5; }\n.turn-bar { text-align: center; padding: 8px; border-radius: 12px; margin: 6px 0; font-weight: 600; font-size: 14px; }\n.turn-bar.mine { background: rgba(91, 140, 255, .18); border: 1px solid rgba(91, 140, 255, .5); }\n.turn-bar.theirs { background: var(--panel); border: 1px solid var(--line); color: var(--muted); }\n.over-bar { text-align: center; padding: 10px; border-radius: 14px; margin: 8px 0; background: rgba(255, 204, 102, .12); border: 1px solid rgba(255, 204, 102, .5); font-weight: 700; }\n.over-bar .btn { display: block; margin: 8px auto 0; }\n.hint { text-align: center; color: var(--muted); font-size: 12px; padding: 6px; }\n.log-panel { margin-top: 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 10px; max-height: 170px; overflow: auto; }\n.log-title { font-size: 11px; color: var(--muted); margin-bottom: 4px; }\n.log-line { font-size: 12px; color: #c3c9e6; padding: 2px 0; border-bottom: 1px dashed rgba(42, 50, 84, .6); }\n\n/* grids */\n.grid { display: grid; gap: 3px; margin: 8px auto; max-width: 420px; aspect-ratio: 1; }\n.cell {\n  display: flex; align-items: center; justify-content: center; position: relative;\n  background: var(--panel2); border: 1px solid var(--line); border-radius: 8px;\n  color: var(--text); font-size: 14px; padding: 0; cursor: pointer; min-width: 0; min-height: 0;\n}\n.cell.wall { background: #0a0d18; border-color: #141a2e; cursor: default; }\n.cell.hero { background: rgba(91, 140, 255, .35); border-color: var(--accent); }\n.cell.monster { background: rgba(255, 92, 122, .25); border-color: rgba(255, 92, 122, .7); font-size: 18px; }\n.cell.monster.sel { outline: 2px solid var(--gold); }\n.cell.exit { background: rgba(74, 222, 128, .2); border-color: var(--ok); }\n.cell.trap { background: rgba(255, 204, 102, .15); }\n.cell.start { background: rgba(74, 222, 128, .15); border-color: rgba(74, 222, 128, .5); }\n.cell.goal { background: rgba(255, 204, 102, .2); border-color: var(--gold); }\n.cell.solver { background: rgba(91, 140, 255, .35); border-color: var(--accent); }\n.cell.triggered { background: rgba(255, 92, 122, .2); }\n.cell.safe { color: var(--ok); font-size: 12px; }\n.cell.trapknown { font-size: 15px; }\n.cell .mhp { position: absolute; right: 2px; bottom: 0; font-size: 9px; color: #ffd0d8; }\n.grid-7 { grid-template-columns: repeat(7, 1fr); }\n.grid-9 { grid-template-columns: repeat(9, 1fr); }\n\n/* card */\n.pstat { display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--muted); flex-wrap: wrap; }\n.pstat .who { font-weight: 700; color: var(--text); }\n.pstat .hp { color: var(--danger); font-weight: 700; }\n.pstat .mana { color: #7fb0ff; font-weight: 700; }\n.board { display: flex; gap: 6px; flex-wrap: wrap; min-height: 64px; margin: 8px 0; }\n.minion {\n  width: 76px; padding: 6px 4px; background: var(--panel2); border: 1px solid var(--line);\n  border-radius: 10px; text-align: center; font-size: 11px; cursor: pointer;\n}\n.minion.taunt { border-color: var(--gold); }\n.minion.ready { box-shadow: 0 0 0 1px rgba(74, 222, 128, .6); }\n.minion.sel { outline: 2px solid var(--accent); }\n.minion.target { box-shadow: 0 0 0 2px rgba(255, 92, 122, .8); }\n.mname { font-weight: 600; font-size: 12px; }\n.mstats { display: flex; justify-content: space-around; }\n.matk { color: var(--gold); }\n.mhp { color: var(--danger); }\n.mkw { font-size: 10px; color: var(--muted); }\n.empty-hint { color: var(--muted); font-size: 12px; padding: 10px; }\n.hand { display: flex; gap: 6px; overflow-x: auto; padding: 4px 2px 6px; -webkit-overflow-scrolling: touch; }\n.hcard {\n  flex: 0 0 96px; display: flex; flex-direction: column; gap: 2px; text-align: left;\n  background: var(--panel2); border: 1px solid var(--line); border-radius: 10px; padding: 6px;\n  color: var(--text); cursor: pointer; min-height: 84px;\n}\n.hcard.dis { opacity: .45; }\n.hcost { align-self: flex-start; background: var(--accent); color: #fff; border-radius: 8px; padding: 0 6px; font-size: 11px; font-weight: 700; }\n.hname { font-weight: 600; font-size: 12px; }\n.hdesc { font-size: 10px; color: var(--muted); }\n\n/* monopoly */\n.players-row { display: flex; gap: 8px; padding: 0; background: transparent; border: none; }\n.pcard { flex: 1; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 10px; font-size: 12px; }\n.pcard.you { border-color: var(--accent); }\n.pname { font-weight: 700; font-size: 13px; margin-bottom: 2px; }\n.pcash { color: var(--gold); font-weight: 700; font-size: 15px; }\n.pnet { color: var(--muted); }\n.ppos { color: var(--muted); }\n.dice-row { text-align: center; font-weight: 700; color: var(--text); padding: 6px; }\n.mono-board { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }\n.tile { background: var(--panel2); border: 1px solid var(--line); border-radius: 8px; padding: 4px; font-size: 10px; min-height: 62px; display: flex; flex-direction: column; gap: 1px; }\n.tile .tname { font-weight: 600; }\n.tile .tprice { color: var(--muted); }\n.tile.own0 { border-color: #5b8cff; background: rgba(91, 140, 255, .18); }\n.tile.own1 { border-color: #ff5c7a; background: rgba(255, 92, 122, .16); }\n.tile.chance { border-style: dashed; }\n.tile.fate { border-style: dashed; }\n.tile.tax { background: rgba(255, 204, 102, .08); }\n.tile.start { background: rgba(74, 222, 128, .12); }\n.tile .ttokens { margin-top: auto; font-size: 12px; }\n\n/* catmouse / setsolve */\n.dpad { display: grid; grid-template-columns: repeat(3, 56px); gap: 6px; justify-content: center; margin: 10px 0; }\n.dpad .btn { padding: 0; font-size: 10px; color: var(--muted); width: 56px; height: 46px; }\n.dpad .btn b { display: block; font-size: 18px; color: var(--text); }\n.info-row { display: flex; justify-content: center; gap: 12px; font-size: 13px; color: var(--muted); flex-wrap: wrap; padding: 4px; }\n.info-row b { color: var(--text); }\n.badge { display: inline-block; font-size: 11px; padding: 1px 8px; border-radius: 8px; background: var(--panel2); border: 1px solid var(--line); }\n\n.toast {\n  position: fixed; left: 50%; bottom: 28px; transform: translate(-50%, 20px);\n  background: rgba(20, 24, 44, .96); border: 1px solid var(--line); color: var(--text);\n  padding: 10px 16px; border-radius: 12px; font-size: 13px; opacity: 0; pointer-events: none;\n  transition: all .2s; z-index: 40; max-width: 90vw; text-align: center;\n}\n.toast.show { opacity: 1; transform: translate(-50%, 0); }\n"],"/app.js":["application/javascript; charset=utf-8","'use strict';\n// 双人联机五合一 —— 客户端\nconst $ = (s, r = document) => r.querySelector(s);\nconst esc = (s) => String(s).replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\n\nconst GAMES = [\n  { id: 'card', name: '卡牌对战', icon: '🃏', desc: '英雄 · 法力 · 随从 · 法术' },\n  { id: 'monopoly', name: '大富翁', icon: '🎲', desc: '掷骰买地 · 收租破产' },\n  { id: 'dungeon', name: '英雄 vs 地牢主', icon: '⚔️', desc: '一人闯关 · 一人布怪' },\n  { id: 'catmouse', name: '猫鼠', icon: '🐭', desc: '迷宫追逐 · 抢奶酪' },\n  { id: 'setsolve', name: '设局 vs 破局', icon: '🕳️', desc: '暗布陷阱 · 探路闯关' },\n];\nconst gameName = (id) => (GAMES.find((g) => g.id === id) || { name: id }).name;\n\nlet ws = null;\nlet token = localStorage.getItem('da_token') || '';\nlet myName = localStorage.getItem('da_name') || '';\nlet current = null;\nlet ui = {};\nlet connOk = false;\n\nfunction send(obj) {\n  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));\n  else toast('连接中，请稍候再试');\n}\n\nlet toastTimer = null;\nfunction toast(msg) {\n  const el = $('#toast');\n  el.textContent = msg;\n  el.classList.add('show');\n  clearTimeout(toastTimer);\n  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);\n}\n\nfunction setConn(on) {\n  connOk = on;\n  const el = $('#conn');\n  el.textContent = on ? '● 已连接' : '○ 重连中…';\n  el.classList.toggle('on', on);\n}\n\nfunction connect() {\n  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';\n  ws = new WebSocket(`${proto}//${location.host}`);\n  ws.onopen = () => {\n    setConn(true);\n    send({ t: 'hello', token: token || undefined, name: myName || undefined });\n  };\n  ws.onclose = () => {\n    setConn(false);\n    setTimeout(connect, 1200);\n  };\n  ws.onerror = () => { try { ws.close(); } catch (e) {} };\n  ws.onmessage = (ev) => {\n    let msg;\n    try { msg = JSON.parse(ev.data); } catch (e) { return; }\n    handle(msg);\n  };\n}\n\nfunction handle(msg) {\n  switch (msg.t) {\n    case 'welcome':\n      token = msg.token;\n      localStorage.setItem('da_token', token);\n      break;\n    case 'no_room':\n      if (current) { current = null; ui = {}; showScreen('lobby'); }\n      break;\n    case 'error':\n      toast(msg.msg || '出错了');\n      break;\n    case 'lobby':\n      current = msg; ui = {};\n      showScreen('room');\n      renderRoom();\n      break;\n    case 'state':\n      current = msg; ui = {};\n      showScreen('game');\n      renderGame();\n      break;\n  }\n}\n\nfunction showScreen(name) {\n  for (const id of ['lobby', 'room', 'game']) {\n    $('#' + id).classList.toggle('hidden', id !== name);\n  }\n}\n\n/* ================= 大厅 ================= */\nlet lobbyBuilt = false;\nfunction buildLobby() {\n  if (lobbyBuilt) return;\n  lobbyBuilt = true;\n  const lobby = $('#lobby');\n  lobby.innerHTML = `\n    <div class=\"hero\">\n      <h1>双人联机 · 五合一</h1>\n      <p>手机可玩 · 同一房间 · 远程联机</p>\n    </div>\n    <label class=\"field\">昵称\n      <input id=\"nameInput\" maxlength=\"12\" placeholder=\"输入你的昵称\" value=\"${esc(myName)}\" />\n    </label>\n    <div class=\"section-title\">选择游戏并创建房间</div>\n    <div class=\"game-grid\" id=\"gameGrid\"></div>\n    <div class=\"section-title\">加入好友的房间</div>\n    <div class=\"join-row\">\n      <input id=\"codeInput\" maxlength=\"4\" placeholder=\"房间码\" autocapitalize=\"characters\" autocomplete=\"off\" />\n      <button id=\"joinBtn\" class=\"btn primary\">加入</button>\n    </div>\n  `;\n  $('#gameGrid').innerHTML = GAMES.map((g) => `\n    <button class=\"game-card\" data-game=\"${g.id}\">\n      <span class=\"gicon\">${g.icon}</span>\n      <span class=\"gname\">${esc(g.name)}</span>\n      <span class=\"gdesc\">${esc(g.desc)}</span>\n    </button>`).join('');\n  $('#gameGrid').addEventListener('click', (e) => {\n    const btn = e.target.closest('[data-game]');\n    if (!btn) return;\n    send({ t: 'create', game: btn.dataset.game, name: saveName() });\n  });\n  $('#joinBtn').addEventListener('click', () => {\n    const code = ($('#codeInput').value || '').trim().toUpperCase();\n    if (!code) return toast('请输入房间码');\n    send({ t: 'join', code, name: saveName() });\n  });\n  $('#nameInput').addEventListener('input', (e) => {\n    myName = e.target.value.slice(0, 12);\n    localStorage.setItem('da_name', myName);\n  });\n}\n\nfunction saveName() {\n  const el = $('#nameInput');\n  if (el) {\n    myName = (el.value || '').trim().slice(0, 12) || '玩家';\n    localStorage.setItem('da_name', myName);\n  }\n  return myName || '玩家';\n}\n\n/* ================= 房间 ================= */\nfunction renderRoom() {\n  const m = current;\n  if (!m || m.t !== 'lobby') return;\n  const isHost = m.seat === 0;\n  const seats = [0, 1].map((i) => {\n    const p = m.players.find((x) => x.seat === i);\n    return `<div class=\"seat ${p ? '' : 'empty'}\">\n      <span class=\"seat-no\">P${i + 1}</span>\n      <span class=\"seat-name\">${p ? esc(p.name) + (i === m.seat ? '（你）' : '') : '等待加入…'}</span>\n      <span class=\"dot ${p ? (p.connected ? 'on' : 'off') : ''}\"></span>\n    </div>`;\n  }).join('');\n  const g = GAMES.find((x) => x.id === m.game) || GAMES[0];\n  const canStart = m.players.length === 2 && m.players.every((p) => p && p.connected);\n  const gameOpts = GAMES.map((x) => `<option value=\"${x.id}\" ${x.id === m.game ? 'selected' : ''}>${x.name}</option>`).join('');\n  $('#room').innerHTML = `\n    <div class=\"panel center\">\n      <div class=\"muted\">房间码</div>\n      <div class=\"code\">${m.code}</div>\n      <div class=\"muted\">把房间码告诉好友，或直接发送邀请链接</div>\n      <div class=\"row\">\n        <button class=\"btn\" data-r=\"copy-code\">复制房间码</button>\n        <button class=\"btn\" data-r=\"copy-link\">复制邀请链接</button>\n      </div>\n    </div>\n    <div class=\"panel\">${seats}</div>\n    <div class=\"panel\">\n      <label class=\"field\">游戏${isHost ? '' : '（由房主选择）'}\n        <select id=\"gameSelect\" ${isHost ? '' : 'disabled'}>${gameOpts}</select>\n      </label>\n      <p class=\"muted\">${esc(g.desc)}</p>\n      ${isHost ? '' : '<p class=\"muted\">等待房主开始游戏…</p>'}\n    </div>\n    <div class=\"row\">\n      ${isHost ? `<button class=\"btn primary\" data-r=\"start\" ${canStart ? '' : 'disabled'}>开始游戏</button>` : ''}\n      <button class=\"btn danger\" data-r=\"leave\">离开房间</button>\n    </div>\n    <div class=\"hint\">房间 ${m.code} · ${esc(g.name)} · 两名玩家就位后由房主开始</div>\n  `;\n}\n\n$('#room').addEventListener('click', (e) => {\n  const el = e.target.closest('[data-r]');\n  if (!el) return;\n  const m = current;\n  if (!m) return;\n  const r = el.dataset.r;\n  if (r === 'copy-code') {\n    if (navigator.clipboard) navigator.clipboard.writeText(m.code).then(() => toast('已复制房间码'), () => toast(m.code));\n    else toast(m.code);\n  } else if (r === 'copy-link') {\n    const url = `${location.origin}${location.pathname}?room=${m.code}`;\n    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('已复制邀请链接'), () => toast(url));\n    else toast(url);\n  } else if (r === 'start') {\n    send({ t: 'start' });\n  } else if (r === 'leave') {\n    send({ t: 'leave' });\n    current = null;\n    showScreen('lobby');\n  }\n});\n\n$('#room').addEventListener('change', (e) => {\n  if (e.target && e.target.id === 'gameSelect') {\n    send({ t: 'setgame', game: e.target.value });\n  }\n});\n\n/* ================= 游戏通用 ================= */\nfunction turnText(v, seat) {\n  if (v.phase === 'between') return '本局结束，准备交换角色';\n  if (v.turn === null || v.turn === undefined) return '等待中…';\n  if (v.turn === seat) return '轮到你行动';\n  return '等待对手行动';\n}\n\nfunction renderGame() {\n  const m = current;\n  if (!m || m.t !== 'state') return;\n  const v = m.view;\n  const youTurn = v.turn === m.seat && !v.over;\n  let body = '';\n  if (m.game === 'card') body = renderCard(v, m.seat);\n  else if (m.game === 'monopoly') body = renderMonopoly(v, m.seat);\n  else if (m.game === 'dungeon') body = renderDungeon(v, m.seat);\n  else if (m.game === 'catmouse') body = renderCatmouse(v, m.seat);\n  else if (m.game === 'setsolve') body = renderSetsolve(v, m.seat);\n\n  const head = `\n    <div class=\"game-head\">\n      <div><b>${esc(gameName(m.game))}</b><span class=\"room-tag\">房间 ${m.code}</span></div>\n      <div>${m.players.map((p) => `<span class=\"pchip ${p.seat === m.seat ? 'me' : ''} ${p.connected ? '' : 'off'}\">${esc(p.name)}</span>`).join(' ')}</div>\n    </div>`;\n  const turnBar = v.over ? '' : `<div class=\"turn-bar ${youTurn ? 'mine' : 'theirs'}\">${turnText(v, m.seat)}</div>`;\n  const overBar = v.over ? `<div class=\"over-bar\">${v.winner == null ? '🤝 平局' : (v.winner === m.seat ? '🎉 你赢了！' : '💀 你输了')}\n      <div class=\"muted\" style=\"font-weight:400\">${esc(v.reason || '')}</div>\n      <button class=\"btn primary small\" data-a=\"rematch\">再来一局</button>\n    </div>` : '';\n  const logHtml = (v.log || []).slice().reverse().map((l) => `<div class=\"log-line\">${esc(l)}</div>`).join('');\n\n  $('#game').innerHTML = `${head}${turnBar}${overBar}\n    ${body}\n    <div class=\"row\"><button class=\"btn danger small\" data-a=\"leave\">离开房间</button></div>\n    <div class=\"log-panel\"><div class=\"log-title\">对局记录</div>${logHtml}</div>`;\n}\n\n/* ================= 卡牌对战 ================= */\nfunction renderCard(v, seat) {\n  const you = v.you;\n  const opp = v.opp;\n  const youTurn = v.turn === seat && !v.over;\n  const sel = ui.sel;\n  let h = '';\n\n  h += `<div class=\"panel\">\n    <div class=\"pstat\"><span class=\"who\">对手</span><span class=\"hp\">❤ ${opp.hp}</span><span class=\"mana\">💧 ${opp.mana}/${opp.maxMana}</span><span>🖐 手牌 ${opp.handCount}</span><span>🃏 牌库 ${opp.deckCount}</span></div>\n    <div class=\"board\">${opp.board.map((mn, i) => {\n      const tauntBlock = opp.board.some((x) => x.taunt) && !mn.taunt;\n      const tgt = sel != null && youTurn && !tauntBlock;\n      return `<div class=\"minion ${mn.taunt ? 'taunt' : ''} ${tgt ? 'target' : ''}\" data-a=\"card-hit\" data-i=\"${i}\">\n        <div class=\"mname\">${esc(mn.name)}</div>\n        <div class=\"mstats\"><span class=\"matk\">⚔ ${mn.atk}</span><span class=\"mhp\">❤ ${mn.hp}</span></div>\n        ${mn.taunt ? '<div class=\"mkw\">嘲讽</div>' : ''}\n      </div>`;\n    }).join('') || '<div class=\"empty-hint\">对手场上没有随从</div>'}</div>\n    ${sel != null && youTurn && !opp.board.some((x) => x.taunt) ? '<button class=\"btn small\" data-a=\"card-hero\">攻击敌方英雄</button>' : ''}\n  </div>`;\n\n  h += `<div class=\"panel\">\n    <div class=\"pstat\"><span class=\"who\">你</span><span class=\"hp\">❤ ${you.hp}</span><span class=\"mana\">💧 ${you.mana}/${you.maxMana}</span><span>🃏 牌库 ${you.deckCount}</span></div>\n    <div class=\"board\">${you.board.map((mn, i) => `\n      <div class=\"minion ${mn.taunt ? 'taunt' : ''} ${mn.canAttack && youTurn ? 'ready' : ''} ${sel === i ? 'sel' : ''}\" data-a=\"card-sel\" data-i=\"${i}\">\n        <div class=\"mname\">${esc(mn.name)}</div>\n        <div class=\"mstats\"><span class=\"matk\">⚔ ${mn.atk}</span><span class=\"mhp\">❤ ${mn.hp}</span></div>\n        ${mn.taunt ? '<div class=\"mkw\">嘲讽</div>' : ''}\n      </div>`).join('') || '<div class=\"empty-hint\">你还没有随从</div>'}</div>\n    <div class=\"hand\">${you.hand.map((c, i) => `\n      <button class=\"hcard ${c.type} ${c.playable && youTurn ? '' : 'dis'}\" data-a=\"card-play\" data-i=\"${i}\">\n        <div class=\"hcost\">${c.cost}</div>\n        <div class=\"hname\">${esc(c.name)}</div>\n        <div class=\"hdesc\">${c.type === 'minion'\n          ? `⚔ ${c.atk} ❤ ${c.hp}${c.taunt ? ' · 嘲讽' : ''}${c.charge ? ' · 冲锋' : ''}`\n          : esc(c.text)}</div>\n      </button>`).join('')}</div>\n  </div>`;\n\n  h += `<div class=\"row\"><button class=\"btn primary\" data-a=\"card-end\" ${youTurn ? '' : 'disabled'}>结束回合</button></div>`;\n  h += `<div class=\"hint\">点手牌打出；点自己的随从再点对手随从或「攻击敌方英雄」进攻。</div>`;\n  return h;\n}\n\n/* ================= 大富翁 ================= */\nfunction renderMonopoly(v, seat) {\n  const youTurn = v.turn === seat && !v.over;\n  const posOf = { 0: null, 1: null };\n  posOf[v.you.seat] = v.you.pos;\n  posOf[v.opp.seat] = v.opp.pos;\n  let h = '';\n\n  h += `<div class=\"players-row\">\n    ${[['you', v.you], ['opp', v.opp]].map(([k, p]) => `<div class=\"pcard ${k === 'you' ? 'you' : ''}\">\n      <div class=\"pname\">${esc(v.names[p.seat])}${p.seat === seat ? '（你）' : ''}</div>\n      <div class=\"pcash\">💰 ${p.cash}</div>\n      <div class=\"pnet\">总资产 ${p.netWorth} · 地产 ${p.props.length} 处</div>\n      <div class=\"ppos\">位置：${esc(v.board[p.pos].name)}</div>\n    </div>`).join('')}\n  </div>`;\n\n  h += `<div class=\"dice-row\">🎲 ${v.dice ? `${v.dice[0]} + ${v.dice[1]} = ${v.dice[0] + v.dice[1]}` : '—'} · 第 ${v.round} 轮</div>`;\n\n  h += `<div class=\"mono-board\">${v.board.map((t) => {\n    const tokens = [0, 1].filter((s) => posOf[s] === t.i).map((s) => (s === 0 ? '🔵' : '🔴')).join('');\n    const cls = t.owner === 0 ? 'own0' : t.owner === 1 ? 'own1' : '';\n    const price = t.t === 'prop' ? `<div class=\"tprice\">${t.price} / 租${t.rent}</div>` : '';\n    const extra = t.t === 'tax' ? `<div class=\"tprice\">-${t.amount}</div>` : '';\n    return `<div class=\"tile ${t.t} ${cls}\">\n      <div class=\"tname\">${t.i} ${esc(t.name)}</div>${price}${extra}\n      <div class=\"ttokens\">${tokens}</div>\n    </div>`;\n  }).join('')}</div>`;\n\n  if (v.pending) {\n    if (v.pending.mine && v.turn === seat) {\n      const tile = v.board[v.pending.tile];\n      h += `<div class=\"row\">\n        <button class=\"btn primary\" data-a=\"mono-buy\">购买 ${esc(tile.name)}（${tile.price}）</button>\n        <button class=\"btn\" data-a=\"mono-skip\">跳过</button>\n      </div>`;\n    } else {\n      h += '<div class=\"hint\">对手正在决定是否购买地产…</div>';\n    }\n  } else if (youTurn) {\n    h += '<div class=\"row\"><button class=\"btn primary\" data-a=\"mono-roll\">掷骰子</button></div>';\n  } else {\n    h += '<div class=\"hint\">等待对手行动…</div>';\n  }\n  return h;\n}\n\n/* ================= 英雄 vs 地牢主 ================= */\nfunction renderDungeon(v, seat) {\n  const N = v.N;\n  const trapSet = new Set(v.traps.map((t) => t.x + ',' + t.y));\n  let cells = '';\n  for (let y = 0; y < N; y++) {\n    for (let x = 0; x < N; x++) {\n      const key = x + ',' + y;\n      let cls = 'cell';\n      let inner = '';\n      const mon = v.monsters.find((mm) => mm.x === x && mm.y === y);\n      const isHero = v.hero.x === x && v.hero.y === y;\n      if (isHero) { cls += ' hero'; inner = '🦸'; }\n      else if (x === v.exit.x && y === v.exit.y) { cls += ' exit'; inner = '🚪'; }\n      else if (mon) {\n        cls += ' monster' + (ui.selMonster === mon.id ? ' sel' : '');\n        inner = `👹<span class=\"mhp\">${mon.hp}</span>`;\n      } else if (trapSet.has(key)) { cls += ' trap'; inner = '🕳️'; }\n      cells += `<button class=\"${cls}\" data-a=\"dungeon-cell\" data-x=\"${x}\" data-y=\"${y}\">${inner}</button>`;\n    }\n  }\n  const youTurn = v.turn === seat && !v.over;\n  let h = '';\n  h += `<div class=\"info-row\">\n    <span>🦸 英雄 <b>${v.hero.hp}/${v.hero.maxHp}</b></span>\n    <span>⚔ 攻击 <b>${v.hero.atk}</b></span>\n    <span>⚡ 地牢主能量 <b>${v.dm.energy}/${v.dm.maxEnergy}</b></span>\n  </div>`;\n  h += `<div class=\"grid grid-7\">${cells}</div>`;\n\n  if (v.over) return h;\n\n  if (seat === 0) {\n    h += `<div class=\"row\">\n      <button class=\"btn\" data-a=\"dungeon-rest\" ${youTurn ? '' : 'disabled'}>💤 休息 +4</button>\n      <button class=\"btn\" data-a=\"dungeon-scout\" ${youTurn && v.hero.scoutCd === 0 ? '' : 'disabled'}>🔍 侦查${v.hero.scoutCd ? `（${v.hero.scoutCd}）` : ''}</button>\n    </div>`;\n    h += `<div class=\"hint\">${youTurn ? '点相邻格子移动；点相邻怪物攻击（攻击可秒杀）。切记：陷阱是看不见的。' : '等待地牢主行动…'}</div>`;\n  } else {\n    const spawnOn = ui.dmMode === 'spawn';\n    const trapOn = ui.dmMode === 'trap';\n    h += `<div class=\"row\">\n      <button class=\"btn ${spawnOn ? 'primary' : ''}\" data-a=\"dungeon-mode-spawn\">👹 放置怪物（${3}⚡）</button>\n      <button class=\"btn ${trapOn ? 'primary' : ''}\" data-a=\"dungeon-mode-trap\">🕳️ 放置陷阱（${2}⚡）</button>\n    </div>`;\n    h += `<div class=\"row\">\n      <button class=\"btn\" data-a=\"dungeon-mode-off\">取消选择</button>\n      <button class=\"btn primary\" data-a=\"dungeon-end\" ${youTurn ? '' : 'disabled'}>结束回合</button>\n    </div>`;\n    h += `<div class=\"info-row\"><span>怪物 <b>${v.monsters.length}</b>/4</span><span>陷阱 <b>${v.trapCount}</b>/5</span></div>`;\n    h += `<div class=\"hint\">${youTurn\n      ? (ui.dmMode ? '点一个空格放置。' : '点怪物可选中，再点它旁边的空格移动；或使用上方按钮布置。怪物每回合开始时攻击相邻英雄。')\n      : '等待英雄行动…'}</div>`;\n  }\n  return h;\n}\n\n/* ================= 猫鼠 ================= */\nfunction renderCatmouse(v, seat) {\n  const N = v.N;\n  let cells = '';\n  for (let y = 0; y < N; y++) {\n    for (let x = 0; x < N; x++) {\n      const ch = v.walls[y][x];\n      let cls = 'cell';\n      let inner = '';\n      if (ch === '#') { cls += ' wall'; }\n      else {\n        if (x === v.cheese.x && y === v.cheese.y) inner += '🧀';\n        if (x === v.mouse.x && y === v.mouse.y) inner += '🐭';\n        if (x === v.cat.x && y === v.cat.y) inner += '🐱';\n      }\n      cells += `<div class=\"${cls}\">${inner}</div>`;\n    }\n  }\n  const youTurn = v.turn === seat && !v.over;\n  const isMouse = seat === 0;\n  const cd = isMouse ? v.mouse.cd : v.cat.cd;\n  let h = '';\n  h += `<div class=\"info-row\">\n    <span class=\"badge\">${isMouse ? '🐭 你是老鼠' : '🐱 你是猫'}</span>\n    <span>剩余行动 <b>${v.maxMoves - v.moves}</b></span>\n    <span>冲刺冷却 <b>${cd > 0 ? cd + ' 回合' : '就绪'}</b></span>\n  </div>`;\n  h += `<div class=\"grid grid-9\">${cells}</div>`;\n  if (v.over) return h;\n\n  const dirs = [['up', '↑', 0, -1], ['down', '↓', 0, 1], ['left', '←', -1, 0], ['right', '→', 1, 0]];\n  const btn = (d) => `<button class=\"btn\" data-a=\"cm-step\" data-dir=\"${d[0]}\" data-dx=\"${d[2]}\" data-dy=\"${d[3]}\" ${youTurn ? '' : 'disabled'}><b>${d[1]}</b></button>`;\n  h += `<div class=\"dpad\">\n    <span></span>${btn(dirs[0])}<span></span>\n    ${btn(dirs[2])}<span></span>${btn(dirs[3])}\n    <span></span>${btn(dirs[1])}<span></span>\n  </div>`;\n  h += `<div class=\"row\"><button class=\"btn ${ui.dash ? 'primary' : ''}\" data-a=\"cm-dash-toggle\">${ui.dash ? '🚀 冲刺模式：开（再点关闭）' : `🚀 开启冲刺（2 格）${cd > 0 ? ' · 冷却中' : ''}`}</button></div>`;\n  h += `<div class=\"hint\">${isMouse ? '老鼠目标：走到 🧀 就赢。不要踩到猫。' : '猫的目标：走到老鼠所在格抓住它。'}方向键移动；开启冲刺后方向键会走 2 格。</div>`;\n  return h;\n}\n\n/* ================= 设局 vs 破局 ================= */\nfunction renderSetsolve(v, seat) {\n  const N = v.N;\n  const trapSet = new Set(v.traps.map((t) => t.x + ',' + t.y));\n  const scannedMap = new Map(v.scanned.map((s) => [s.x + ',' + s.y, s.trap]));\n  const triggered = new Set(v.triggered.map((t) => t.x + ',' + t.y));\n  let cells = '';\n  for (let y = 0; y < N; y++) {\n    for (let x = 0; x < N; x++) {\n      const key = x + ',' + y;\n      let cls = 'cell';\n      let inner = '';\n      const isStart = x === v.start.x && y === v.start.y;\n      const isGoal = x === v.goal.x && y === v.goal.y;\n      const isSolver = x === v.solverPos.x && y === v.solverPos.y;\n      if (isSolver) { cls += ' solver'; inner = '🧑'; }\n      else if (isGoal) { cls += ' goal'; inner = '终'; }\n      else if (isStart) { cls += ' start'; inner = '起'; }\n      if (!isSolver) {\n        if (trapSet.has(key)) { cls += ' trapknown'; inner = '🕳️'; }\n        else if (triggered.has(key)) { cls += ' triggered'; inner = '💥'; }\n        else if (scannedMap.has(key) && scannedMap.get(key) === false) { cls += ' safe'; inner = '·'; }\n      }\n      cells += `<button class=\"${cls}\" data-a=\"ss-cell\" data-x=\"${x}\" data-y=\"${y}\">${inner}</button>`;\n    }\n  }\n  const phaseText = v.phase === 'place' ? '设局阶段' : v.phase === 'solve' ? '破局阶段' : v.phase === 'between' ? '准备下一局' : '对局结束';\n  let h = '';\n  h += `<div class=\"info-row\">\n    <span class=\"badge\">${phaseText}</span>\n    <span>第 <b>${v.round}</b>/2 局</span>\n    <span>${esc(v.names[0])} <b>${v.scores[0]}</b> : <b>${v.scores[1]}</b> ${esc(v.names[1])}</span>\n  </div>`;\n  h += `<div class=\"info-row\">\n    <span>${v.youAreSetter ? '🧪 你是设局者' : '🧑 你是破局者'}</span>\n    <span>❤ 生命 <b>${v.hp}/${v.maxHp}</b></span>\n    <span>🔎 探测 <b>${v.scans}/${v.maxScans}</b></span>\n    <span>🕳️ 已放置 <b>${v.trapsPlaced}/${v.trapCount}</b></span>\n  </div>`;\n  h += `<div class=\"grid grid-7\">${cells}</div>`;\n\n  if (v.over) return h;\n\n  if (v.phase === 'place') {\n    h += v.youAreSetter\n      ? '<div class=\"hint\">轮到你设局：点一个格子放置陷阱（不能放在起点和终点）。放满 5 个后自动进入破局阶段。</div>'\n      : '<div class=\"hint\">对手正在暗中布置陷阱…（你看不到陷阱位置）</div>';\n  } else if (v.phase === 'solve') {\n    h += `<div class=\"row\"><button class=\"btn ${ui.scanMode ? 'primary' : ''}\" data-a=\"ss-scan-toggle\" ${v.youAreSetter || v.scans <= 0 ? 'disabled' : ''}>🔎 ${ui.scanMode ? '探测模式：开' : '开启探测'}</button></div>`;\n    h += v.youAreSetter\n      ? '<div class=\"hint\">你是设局者，等待对手破局…可在探测记录中看到对手的探测结果。</div>'\n      : `<div class=\"hint\">${ui.scanMode ? '点任意未探测格进行探测（不消耗行动）。' : '点相邻格子移动。踩到陷阱会失去 1 点生命；生命归零则设局者获胜。' }</div>`;\n  } else if (v.phase === 'between') {\n    h += '<div class=\"row\"><button class=\"btn primary\" data-a=\"ss-next\">开始下一局（交换角色）</button></div>';\n  }\n  return h;\n}\n\n/* ================= 事件分发 ================= */\n$('#game').addEventListener('click', (e) => {\n  const el = e.target.closest('[data-a]');\n  if (!el) return;\n  const m = current;\n  if (!m || m.t !== 'state') return;\n  const a = el.dataset.a;\n  const v = m.view;\n  const seat = m.seat;\n\n  if (a === 'leave') {\n    send({ t: 'leave' });\n    current = null;\n    showScreen('lobby');\n    return;\n  }\n  if (a === 'rematch') { send({ t: 'rematch' }); return; }\n\n  const youTurn = v.turn === seat && !v.over;\n  const act = (obj) => send({ t: 'action', a: obj });\n\n  if (a === 'card-play') {\n    if (!youTurn) return toast('还没轮到你');\n    act({ type: 'play', hand: Number(el.dataset.i) });\n  } else if (a === 'card-sel') {\n    if (!youTurn) return;\n    const i = Number(el.dataset.i);\n    ui.sel = ui.sel === i ? null : i;\n    renderGame();\n  } else if (a === 'card-hit') {\n    if (!youTurn || ui.sel == null) return;\n    act({ type: 'attack', from: ui.sel, target: Number(el.dataset.i) });\n  } else if (a === 'card-hero') {\n    if (!youTurn || ui.sel == null) return;\n    act({ type: 'attack', from: ui.sel, target: 'hero' });\n  } else if (a === 'card-end') {\n    if (!youTurn) return;\n    act({ type: 'end' });\n  } else if (a === 'mono-roll') {\n    if (!youTurn) return;\n    act({ type: 'roll' });\n  } else if (a === 'mono-buy') {\n    act({ type: 'buy' });\n  } else if (a === 'mono-skip') {\n    act({ type: 'skip' });\n  } else if (a === 'dungeon-cell') {\n    if (!youTurn) return;\n    const x = Number(el.dataset.x);\n    const y = Number(el.dataset.y);\n    if (seat === 0) {\n      const dist = Math.abs(x - v.hero.x) + Math.abs(y - v.hero.y);\n      const mon = v.monsters.find((mm) => mm.x === x && mm.y === y);\n      if (dist === 1 && mon) act({ type: 'attack', id: mon.id });\n      else if (dist === 1) act({ type: 'move', dx: x - v.hero.x, dy: y - v.hero.y });\n      else toast('只能移动到相邻格，或攻击相邻怪物');\n    } else {\n      if (ui.dmMode === 'spawn') { act({ type: 'spawn', x, y }); return; }\n      if (ui.dmMode === 'trap') { act({ type: 'trap', x, y }); return; }\n      const mon = v.monsters.find((mm) => mm.x === x && mm.y === y);\n      if (mon) {\n        ui.selMonster = ui.selMonster === mon.id ? null : mon.id;\n        renderGame();\n        return;\n      }\n      if (ui.selMonster != null) {\n        const sm = v.monsters.find((mm) => mm.id === ui.selMonster);\n        if (sm && Math.abs(x - sm.x) + Math.abs(y - sm.y) === 1) {\n          act({ type: 'moveMonster', id: sm.id, dx: x - sm.x, dy: y - sm.y });\n          return;\n        }\n      }\n      toast('先点一只怪物，再点它旁边的空格移动；或使用按钮布置');\n    }\n  } else if (a === 'dungeon-rest') {\n    if (youTurn) act({ type: 'rest' });\n  } else if (a === 'dungeon-scout') {\n    if (youTurn) act({ type: 'scout' });\n  } else if (a === 'dungeon-mode-spawn') {\n    ui.dmMode = ui.dmMode === 'spawn' ? null : 'spawn';\n    ui.selMonster = null;\n    renderGame();\n  } else if (a === 'dungeon-mode-trap') {\n    ui.dmMode = ui.dmMode === 'trap' ? null : 'trap';\n    ui.selMonster = null;\n    renderGame();\n  } else if (a === 'dungeon-mode-off') {\n    ui.dmMode = null;\n    ui.selMonster = null;\n    renderGame();\n  } else if (a === 'dungeon-end') {\n    if (youTurn) act({ type: 'endTurn' });\n  } else if (a === 'cm-step') {\n    if (!youTurn) return toast('还没轮到你');\n    const dx = Number(el.dataset.dx);\n    const dy = Number(el.dataset.dy);\n    act(ui.dash ? { type: 'dash', dx, dy } : { type: 'move', dx, dy });\n  } else if (a === 'cm-dash-toggle') {\n    if (!youTurn) return toast('还没轮到你');\n    ui.dash = !ui.dash;\n    renderGame();\n  } else if (a === 'ss-cell') {\n    const x = Number(el.dataset.x);\n    const y = Number(el.dataset.y);\n    if (v.phase === 'place' && v.youAreSetter && v.turn === seat) {\n      act({ type: 'place', x, y });\n    } else if (v.phase === 'solve' && !v.youAreSetter) {\n      if (ui.scanMode) { act({ type: 'scan', x, y }); return; }\n      const p = v.solverPos;\n      if (Math.abs(x - p.x) + Math.abs(y - p.y) === 1) act({ type: 'move', dx: x - p.x, dy: y - p.y });\n      else toast('只能移动到相邻格');\n    }\n  } else if (a === 'ss-scan-toggle') {\n    ui.scanMode = !ui.scanMode;\n    renderGame();\n  } else if (a === 'ss-next') {\n    act({ type: 'next' });\n  }\n});\n\n/* ================= 启动 ================= */\nbuildLobby();\nconst qs = new URLSearchParams(location.search);\nif (qs.get('room')) {\n  const ci = $('#codeInput');\n  if (ci) ci.value = qs.get('room').toUpperCase();\n}\nconnect();\n"]};

const GAMES = (() => {
  const defs = {
  card: function (module, exports) {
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

  },
  monopoly: function (module, exports) {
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

  },
  dungeon: function (module, exports) {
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

  },
  catmouse: function (module, exports) {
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

  },
  setsolve: function (module, exports) {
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

  },
  };
  const out = {};
  for (const k of Object.keys(defs)) {
    const m = { exports: {} };
    defs[k].call(m.exports, m, m.exports);
    out[k] = m.exports;
  }
  return out;
})();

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
