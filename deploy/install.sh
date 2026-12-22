#!/usr/bin/env bash
# duo-arena 一键部署脚本（Ubuntu 22.04/24.04，阿里云 ECS/轻量应用服务器）
# 用法（root 或 sudo）：
#   DOMAIN=play.你的域名 EMAIL=你的邮箱 bash install.sh
# 若暂时没有域名/证书，可只传 DOMAIN 不传 EMAIL，脚本仍会用 IP:80 提供服务。
set -euo pipefail

DOMAIN="${DOMAIN:-}"
EMAIL="${EMAIL:-}"
REPO="${REPO:-https://github.com/ttt11www/duo-arena.git}"
APP_DIR="${APP_DIR:-/opt/duo-arena}"
SERVICE="duo-arena"
NODE_MAJOR="${NODE_MAJOR:-20}"

if [ "$(id -u)" -ne 0 ]; then
  echo "请用 root 或 sudo 运行：sudo DOMAIN=play.example.com EMAIL=you@example.com bash install.sh"
  exit 1
fi

if [ -z "$DOMAIN" ]; then
  echo "用法：DOMAIN=play.你的域名 EMAIL=你的邮箱 bash install.sh"
  echo "（没有域名时 DOMAIN 可填服务器公网 IP，EMAIL 可留空）"
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git nginx ca-certificates

CUR_MAJOR=0
if command -v node >/dev/null 2>&1; then
  CUR_MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
fi
if [ "$CUR_MAJOR" -lt 18 ] 2>/dev/null; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi

if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO" "$APP_DIR"
fi

cat > "/etc/systemd/system/${SERVICE}.service" <<EOF
[Unit]
Description=duo-arena (双人联机五合一)
After=network.target

[Service]
WorkingDirectory=${APP_DIR}
ExecStart=$(command -v node) server/index.js
Environment=PORT=3000
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now "${SERVICE}"
systemctl restart "${SERVICE}"

cat > "/etc/nginx/sites-available/${SERVICE}" <<EOF
server {
    listen 80;
    server_name ${DOMAIN};

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

ln -sf "/etc/nginx/sites-available/${SERVICE}" "/etc/nginx/sites-enabled/${SERVICE}"
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

if command -v ufw >/dev/null 2>&1; then
  ufw allow 80/tcp || true
  ufw allow 443/tcp || true
fi

if [ -n "$EMAIL" ]; then
  apt-get install -y certbot python3-certbot-nginx
  # 需要域名已解析到本服务器公网 IP 且 80 端口可从公网访问
  if certbot --nginx -d "${DOMAIN}" -m "${EMAIL}" --agree-tos -n --redirect; then
    echo "HTTPS 已配置：https://${DOMAIN}"
  else
    echo "HTTPS 申请失败（检查域名解析/备案/80端口），当前仍可用 http://${DOMAIN} 访问"
  fi
else
  echo "未提供 EMAIL，跳过 HTTPS 申请；当前地址：http://${DOMAIN}"
fi

echo "部署完成。查看服务状态：systemctl status ${SERVICE}"
echo "本机自检：curl -sS http://127.0.0.1:3000/ | head -5"
