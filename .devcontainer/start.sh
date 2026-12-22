#!/usr/bin/env bash
# Codespaces 启动时自动运行：如果 3000 端口没在监听，就在后台拉起游戏服务。
set -u
cd "$(dirname "$0")/.." || exit 1

port_up() { timeout 1 bash -c 'exec 3<>/dev/tcp/127.0.0.1/3000' >/dev/null 2>&1; }

if port_up; then
  echo "[duo-arena] 服务已在运行：http://127.0.0.1:3000"
  exit 0
fi

nohup node server/index.js > /tmp/duo-arena.log 2>&1 &
sleep 1
if port_up; then
  echo "[duo-arena] 已启动：http://127.0.0.1:3000（日志 /tmp/duo-arena.log）"
else
  echo "[duo-arena] 启动失败，日志末尾："
  tail -n 20 /tmp/duo-arena.log 2>/dev/null
fi
