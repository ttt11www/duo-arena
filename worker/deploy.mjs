// 通过 Cloudflare REST API 部署到 Cloudflare Workers（无需 wrangler / npm）。
// 需要环境变量：
//   CF_API_TOKEN          必填，Cloudflare API Token（权限：Account → Workers Scripts:Edit，Zone → Workers Routes:Edit、Zone:Read；还可能需要 Account Settings:Read）
// 可选：
//   CF_ACCOUNT_ID         账号 ID（不填则自动取 token 下的第一个账号）
//   CF_WORKERS_SUBDOMAIN  若账号还没开通 workers.dev 子域名，用这个填（小写字母数字连字符）
//   CF_HOSTNAME           自定义域名，如 play.example.com（需要域名已以 NS 方式接入 Cloudflare 且 zone 状态为 active）
//   CF_ZONE_ID            自定义域名所在 zone 的 ID（不填则按 hostname 自动匹配）
// 用法示例：
//   CF_API_TOKEN=... node worker/deploy.mjs --hostname play.example.com
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT_NAME = 'duo-arena';
const API = 'https://api.cloudflare.com/client/v4';

function arg(name) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : '';
}

const token = process.env.CF_API_TOKEN || '';
if (!token) {
  console.error('缺少 CF_API_TOKEN。请到 Cloudflare Dashboard → My Profile → API Tokens 创建 token，并设置环境变量 CF_API_TOKEN。');
  process.exit(1);
}
const accountArg = arg('account') || process.env.CF_ACCOUNT_ID || '';
const subdomainArg = arg('subdomain') || process.env.CF_WORKERS_SUBDOMAIN || '';
const hostname = arg('hostname') || process.env.CF_HOSTNAME || '';
let zoneId = arg('zone') || process.env.CF_ZONE_ID || '';

async function cf(method, urlPath, body, isForm) {
  const headers = { Authorization: `Bearer ${token}` };
  let payload;
  if (body && isForm) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(API + urlPath, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* ignore */ }
  if (!res.ok || !json || json.success === false) {
    const details = json && json.errors ? JSON.stringify(json.errors) : text.slice(0, 400);
    const err = new Error(`${method} ${urlPath} -> HTTP ${res.status}: ${details}`);
    err.status = res.status;
    err.json = json;
    throw err;
  }
  return json.result;
}

async function main() {
  // 1) 确保静态资源与游戏模块已打包进 worker/worker.js
  execFileSync(process.execPath, [path.join(root, 'worker', 'build.mjs')], { stdio: 'inherit' });
  const code = fs.readFileSync(path.join(root, 'worker', 'worker.js'), 'utf8');
  if (!code.includes('export class Arena')) throw new Error('worker.js 内容异常');

  // 2) 账号
  let accountId = accountArg;
  if (!accountId) {
    const accounts = await cf('GET', '/accounts');
    if (!accounts || !accounts.length) throw new Error('token 下没有账号');
    accountId = accounts[0].id;
    console.log('账号:', accounts[0].name, accountId);
  }

  // 3) 上传脚本（ES module + Durable Object 绑定 + SQLite 存储迁移）
  const metadata = {
    main_module: 'worker.js',
    compatibility_date: '2025-09-01',
    bindings: [{ type: 'durable_object_namespace', name: 'ARENA', class_name: 'Arena' }],
    migrations: { new_tag: 'v1', new_sqlite_classes: ['Arena'] },
  };
  const form = new FormData();
  form.append('metadata', JSON.stringify(metadata));
  form.append('worker.js', new File([code], 'worker.js', { type: 'application/javascript+module' }));
  const uploaded = await cf('PUT', `/accounts/${accountId}/workers/scripts/${SCRIPT_NAME}`, form, true);
  console.log('脚本已上传:', uploaded && uploaded.id ? uploaded.id : SCRIPT_NAME);

  // 4) workers.dev 子域名
  let workerUrl = '';
  try {
    const sub = await cf('GET', `/accounts/${accountId}/workers/subdomain`);
    let name = sub && sub.subdomain;
    if (!name && subdomainArg) {
      const set = await cf('PUT', `/accounts/${accountId}/workers/subdomain`, { subdomain: subdomainArg });
      name = set && set.subdomain;
    }
    if (name) {
      workerUrl = `https://${SCRIPT_NAME}.${name}.workers.dev`;
      try {
        await cf('POST', `/accounts/${accountId}/workers/scripts/${SCRIPT_NAME}/subdomain`, { enabled: true, previews_enabled: false });
      } catch (e) {
        console.warn('开启 workers.dev 路由时返回:', e.message);
      }
      console.log('workers.dev 地址:', workerUrl);
    } else {
      console.warn('账号尚未开通 workers.dev 子域名；可设置 CF_WORKERS_SUBDOMAIN 重新运行，或先在 Dashboard 启用 Workers。');
    }
  } catch (e) {
    console.warn('workers.dev 步骤失败:', e.message);
  }

  // 5) 自定义域名
  let customUrl = '';
  if (hostname) {
    try {
      if (!zoneId) {
        const zones = await cf('GET', '/zones?per_page=50');
        const z = (zones || []).find((x) => hostname === x.name || hostname.endsWith('.' + x.name));
        if (!z) throw new Error(`token 下找不到包含 ${hostname} 的 zone（域名需先接入 Cloudflare）`);
        zoneId = z.id;
        if (z.status !== 'active') {
          console.warn(`zone ${z.name} 状态为 ${z.status}，请到域名注册商把 NS 改为:`, (z.name_servers || []).join(', '));
        }
      }
      const domain = await cf('POST', `/accounts/${accountId}/workers/domains`, {
        environment: 'production', hostname, service: SCRIPT_NAME, zone_id: zoneId,
      });
      customUrl = `https://${hostname}`;
      console.log('自定义域名已绑定:', customUrl, domain && domain.id ? domain.id : '');
    } catch (e) {
      console.warn('自定义域名绑定失败:', e.message);
    }
  }

  // 6) 健康检查
  for (const base of [customUrl, workerUrl].filter(Boolean)) {
    try {
      const res = await fetch(base + '/health');
      const text = await res.text();
      console.log(`检查 ${base}/health -> HTTP ${res.status} ${text}`);
    } catch (e) {
      console.warn(`检查 ${base} 失败:`, e.message);
    }
  }
  console.log('\n完成。把可用地址发给玩家，手机浏览器打开即可。');
}

main().catch((e) => {
  console.error('部署失败:', e.message);
  process.exit(1);
});
