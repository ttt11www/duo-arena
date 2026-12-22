#!/usr/bin/env bash
# Codespaces 启动时自动运行：如果 3000 端口没在监听，就在后台拉起游戏服务。
set -u
cd "$(dirname "$0")/.." || exit 1

port_up() { timeout 1 bash -c 'exec 3<>/dev/tcp/127.0.0.1/3000' >/dev/null 2>&1; }

if port_up; then
  echo "[duo-arena] 服务已在运行：http://127.0.0.1:3000"
else
  nohup node server/index.js > /tmp/duo-arena.log 2>&1 &
  sleep 1
  if port_up; then
    echo "[duo-arena] 已启动：http://127.0.0.1:3000（日志 /tmp/duo-arena.log）"
  else
    echo "[duo-arena] 启动失败，日志末尾："
    tail -n 20 /tmp/duo-arena.log 2>/dev/null
  fi
fi

# 在 Codespace 里尽量把 3000 端口自动设为公开，并打印公网地址
if [ -n "${CODESPACE_NAME:-}" ]; then
  if command -v gh >/dev/null 2>&1; then
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      gh codespace ports visibility 3000:public -c "$CODESPACE_NAME" >/dev/null 2>&1 && break
      sleep 1
    done
  fi
  echo "[duo-arena] 公网地址：https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
fi
