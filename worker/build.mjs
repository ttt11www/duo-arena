// 生成 worker/worker.js：把 server/games/*.js（CommonJS 风格）和 public/ 静态文件内嵌进模板。
// 用法：node worker/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const gamesDir = path.join(root, 'server', 'games');

const assets = {};
const addAsset = (route, file, type) => {
  assets[route] = [type, fs.readFileSync(path.join(publicDir, file), 'utf8')];
};
addAsset('/', 'index.html', 'text/html; charset=utf-8');
addAsset('/index.html', 'index.html', 'text/html; charset=utf-8');
addAsset('/style.css', 'style.css', 'text/css; charset=utf-8');
addAsset('/app.js', 'app.js', 'application/javascript; charset=utf-8');

const gameFiles = ['card', 'monopoly', 'dungeon', 'catmouse', 'setsolve'];
const gameDefs = gameFiles.map((name) => {
  const src = fs.readFileSync(path.join(gamesDir, name + '.js'), 'utf8');
  return `  ${name}: function (module, exports) {\n${src}\n  },`;
}).join('\n');

const gamesCode = `const GAMES = (() => {
  const defs = {
${gameDefs}
  };
  const out = {};
  for (const k of Object.keys(defs)) {
    const m = { exports: {} };
    defs[k].call(m.exports, m, m.exports);
    out[k] = m.exports;
  }
  return out;
})();`;

const staticCode = `const STATIC = ${JSON.stringify(assets)};`;

let tpl = fs.readFileSync(path.join(root, 'worker', 'worker.template.js'), 'utf8');
if (!tpl.includes('/*__STATIC__*/') || !tpl.includes('/*__GAMES__*/')) {
  throw new Error('template markers missing');
}
tpl = tpl.replace('/*__STATIC__*/', () => staticCode).replace('/*__GAMES__*/', () => gamesCode);
fs.writeFileSync(path.join(root, 'worker', 'worker.js'), tpl);
console.log('worker/worker.js generated:', (tpl.length / 1024).toFixed(1) + ' KB');
