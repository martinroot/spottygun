# SpottyGun — Music Production Studio

Static site: **https://spottygun.site**

## Structure

- `site/` — the website served by Nginx from `/var/www/spottygun.site`
  - `index.html` — SPA entry (workspace, batch generator, variations, playlist builder, library)
  - `app.js` — application logic
  - `audio-worker.js` — local audio engine / procedural synthesis worker
  - `style.css` — styles
  - `assets/` — covers, hero image, logo
- `deploy/nginx-spottygun.site.conf` — Nginx vhost config (TLS via Let's Encrypt / Certbot)

## Deploy

```bash
rsync -av site/ /var/www/spottygun.site/
sudo nginx -t && sudo systemctl reload nginx
```
