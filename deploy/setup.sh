#!/usr/bin/env bash
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"

sudo install -d -m 0755 -o www-data -g www-data /opt/spottygun-api/server
sudo rsync -a "$SRC/server/" /opt/spottygun-api/server/
sudo rsync -a "$SRC/site/" /var/www/spottygun.site/
sudo chown -R www-data:www-data /var/www/spottygun.site
sudo install -m 0644 -o root -g root "$SRC/deploy/spottygun-api.service" /etc/systemd/system/spottygun-api.service
sudo cp "$SRC/deploy/nginx-spottygun.site.conf" /etc/nginx/sites-available/spottygun.site
sudo nginx -t
sudo systemctl daemon-reload
sudo systemctl enable --now spottygun-api
sudo systemctl restart spottygun-api
sudo systemctl reload nginx
curl -fsS http://127.0.0.1:8787/api/health
curl -fsS https://spottygun.site/api/health
