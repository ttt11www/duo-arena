# 双人联机 · 五合一

一个 Node.js 程序（零 npm 依赖）集成的 5 个双人联机游戏，手机浏览器可用，支持局域网 / 公网 / 内网穿透远程联机。

## 包含游戏

| 游戏 | 玩法 | 胜负 |
|---|---|---|
| 🃏 卡牌对战 | 费用、随从、嘲讽、冲锋、法术；服务器隐藏双方手牌 | 对方生命归零 |
| 🎲 大富翁 | 20 格、12 块地产、过起点 +200、买地/收租/破产 | 对方破产或 100 回合后净资产高者胜 |
| ⚔️ 英雄 vs 地牢主 | 一人操控英雄走位砍杀，一人消耗能量放怪、埋陷阱、砸流星；非对称实时回合 | 英雄杀光怪物/地牢主，或英雄死亡 |
| 🐱 猫鼠 | 9×9 迷宫、奶酪目标、双方冲刺技能 CD | 猫抓到鼠，或 60 步后鼠胜 |
| 🕵️ 设局 vs 破局 | 设局者暗布 5 个陷阱，破局者 3 血 4 次探测，两局交换角色 | 破局者到终点/死亡，两局胜场多者胜 |

## 运行

需要 Node.js 18+（推荐 20/22）。

```bash
cd duo-arena
node server/index.js
```

或 Windows 直接双击 `start.cmd`。默认端口 `3000`，可用环境变量 `PORT` 修改：

```bash
PORT=8080 node server/index.js
```

启动后电脑浏览器打开 `http://localhost:3000`。

## 手机可用的远程联机方式

1. **同一个 Wi-Fi（最简单）**：电脑查局域网 IP（`ipconfig`，如 `192.168.1.10`），手机访问 `http://192.168.1.10:3000`。双方都连同一个 Wi-Fi。
2. **公网服务器**：把 `duo-arena` 整个目录传到一台有公网 IP 的服务器，`node server/index.js`，用 `http://服务器IP:3000` 访问，注意放行端口。
3. **内网穿透（不租服务器）**：在有 Node 的机器上跑 `npx localtunnel --port 3000`、`cloudflared tunnel --url http://localhost:3000` 或 `ngrok http 3000`，把得到的公网地址发给对方。程序使用 `location.host` 自动适配 `ws/wss`，https 穿透也能连。
4. **异地组网**：Tailscale / ZeroTier 组网后用内网地址访问。

## 电脑不开也能联机：把程序放到云端

服务器就是程序本身，只要它跑在互联网上的一台机器里，手机打开网址就能玩，和家里的电脑没关系。代码已经适配云平台：监听 `0.0.0.0`、读取 `PORT` 环境变量、前端自动按 `https` 走 `wss`。

### 方案零：Cloudflare Workers 免费版（无需服务器、无需绑卡，推荐）

代码已改造成 **Cloudflare Worker + Durable Object** 版本（在 `worker/` 目录），静态页面和 5 个游戏逻辑全部内嵌，账号免费额度即可运行：

- **网页部署（最简单）**：Cloudflare Dashboard → **Workers & Pages** → **Create** → 连接 GitHub 仓库 `ttt11www/duo-arena` → 自动读取根目录 `wrangler.toml` 部署。然后在 Worker 的 **Settings → Domains & Routes** 添加自定义域名（如 `play.你的域名.com`），按提示把域名注册商（阿里云）处的 **DNS 服务器（NS）** 改成 Cloudflare 给出的两个 NS，等生效后即可用 `https://play.你的域名.com` 访问。
- **脚本部署**：设置 `CF_API_TOKEN` 后执行 `node worker/deploy.mjs --hostname play.你的域名.com`，脚本会自动打包、上传、绑定自定义域名并做健康检查（详见 `worker/deploy.mjs` 头部注释）。
- 本地验证 Worker 代码：`node worker/build.mjs && node test/worker-smoke.mjs`。

注意：`*.workers.dev` 默认域名在中国大陆经常无法直连，请使用已接入 Cloudflare 的自定义域名；Cloudflare 免费节点在大陆的访问速度一般，对稳定性要求高时再考虑方案二的香港/海外轻量服务器。

### 方案零点五：GitHub Codespaces（免费额度、免服务器、免绑卡，临时约玩可用）

仓库已带 `.devcontainer/` 配置：Codespace 启动时会自动运行 `node server/index.js` 并转发 3000 端口。

1. 打开 [codespaces.new/ttt11www/duo-arena](https://codespaces.new/ttt11www/duo-arena) 创建 Codespace（免费账号每月 120 核时，2 核机器大约 60 小时）。
2. 等 1~2 分钟初始化完成；如果没有自动启动，在终端执行 `bash .devcontainer/start.sh`。
3. 启动脚本会自动尝试把 3000 端口设为 Public，并在终端打印 `[duo-arena] 公网地址：https://<codespace-name>-3000.app.github.dev`。如果没自动成功，在 **Ports（端口）** 面板找到 3000 → 右键 → **Port Visibility → Public**（也可在终端执行 `gh codespace ports visibility 3000:public -c "$CODESPACE_NAME"`）。
4. 复制 3000 端口的 `https://<codespace-name>-3000.app.github.dev` 地址发给对方，手机浏览器打开即可；电脑可以完全关机。
5. 玩完在 https://github.com/codespaces 点 **Stop** 节省额度；约 30 分钟无操作会自动停止，下次 **Resume** 后确认 3000 端口仍是 Public。

注意：Codespace 停止后地址打不开，玩之前先 Resume；公开端口意味着拿到网址的人都能访问，房间码仍能防止陌生人进入对局。

### 方案一：Render 免费 Web Service（零成本，推荐先试）

1. 把 `duo-arena` 整个文件夹推到一个 GitHub 仓库（私有仓库也可以）。
2. 登录 [Render](https://render.com/)，点 **New → Web Service**，连接该仓库。
3. 配置：
   - Language / Runtime：Node
   - Build Command：留空或 `echo no build needed`
   - Start Command：`node server/index.js`
   - Instance Type：Free
4. 部署完成后得到一个 `https://xxxx.onrender.com` 地址，两个手机浏览器打开即可，房间码玩法不变。
5. 也可用仓库根目录的 `render.yaml`，在 Render 里选 **New → Blueprint** 自动按配置创建。

注意：Render 免费实例 15 分钟无流量会休眠，冷启动首次打开大约等 30~60 秒；对局数据在内存，实例休眠/重启后会清空，正在对局时建议双方保持在线。免费额度政策可能调整，以平台页面为准。

### 方案二：永久免费/低价云主机自己跑

- **Oracle Cloud Always Free**：免费 ARM 云主机（需信用卡验证，资源可能紧张），可以长期开机。
- **轻量 VPS**：年付几十元人民币的 1 核 1G 机器足够跑这个程序，用 `nohup node server/index.js &` 或 systemd/pm2 常驻，记得在防火墙放行端口（建议配 Nginx + HTTPS）。
- 上传项目后进入目录执行 `node server/index.js` 即可。

### 方案三：用一台闲置手机当服务器（不想买云主机）

安卓手机装 Termux，在里面装 Node 并运行本项目，再用 `cloudflared tunnel --url http://localhost:3000` 得到公网地址，另一台手机通过公网地址访问。缺点：作为服务器的那台手机要一直开着并保持联网。

三种方案的共同点：**手机端不需要任何额外 App，浏览器打开公网地址即可**；家里电脑可以完全关机。

## 联机流程

1. 玩家 A 选游戏 → 创建房间 → 得到 4 位房间码。
2. 玩家 B 输入房间码加入。
3. A 点「开始游戏」。断线后凭 token 自动回座，刷新页面可重连。
4. 对局结束点「再来一局」，双方都确认后重开同一游戏。

## 目录结构

```
duo-arena/
├─ server/
│  ├─ index.js          # HTTP 静态服务 + WebSocket 房间/权威状态
│  ├─ ws.js             # 手写 RFC6455 WebSocket（零依赖）
│  └─ games/            # 5 个游戏的权威逻辑（服务端校验）
├─ public/              # 手机端页面（HTML/CSS/JS，直接由服务器托管）
├─ worker/              # Cloudflare Workers 版（worker.template.js / build.mjs / worker.js / deploy.mjs）
├─ wrangler.toml        # Cloudflare Workers 配置（Durable Object 绑定 + SQLite 迁移）
└─ test/
   ├─ smoke.js          # 冒烟测试：两个客户端跑通 5 个游戏
   └─ worker-smoke.mjs  # Worker 版冒烟测试
```

## 测试

```bash
node test/smoke.js
```

会自动开一个 3999 端口的临时服务，两个 WebSocket 客户端依次跑通卡牌、大富翁、英雄vs地牢主、猫鼠、设局vs破局，输出 `ALL SMOKE TESTS PASSED`。

Worker 版：`node worker/build.mjs` 先打包，再 `node test/worker-smoke.mjs` 用模拟的 WebSocket 驱动 Worker 逻辑，检查静态资源、房间、隐藏手牌、断线重连、离开判负。

## 说明与限制

- 权威逻辑全在服务端，客户端只发动作；手牌、暗置陷阱对对手隐藏。
- 网络传输为单 WebSocket 推送完整状态快照；当前按回合制/回合内动作设计，5 款都可用手机触控操作。
- 对局状态保存在内存；服务器重启后房间清空。
