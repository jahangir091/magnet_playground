# Deployment Guide — Magnet Playground

This app is a **static site** (HTML, CSS, JavaScript). After `npm run build`, the `dist/` folder is all you need to serve. No Node.js process is required in production.

---

## Option 1: GitHub Pages (easiest, free)

**Live URL example:** `https://jahangir091.github.io/magnet_playground/`

1. Push the repo to GitHub (see README).
2. In the repo: **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Push to `main` — the workflow in `.github/workflows/deploy-pages.yml` builds and deploys automatically.
5. After a minute or two, open the URL shown on the Pages settings screen.

No server setup. SSL is included.

---

## Option 2: VPS with Nginx (DigitalOcean, Linode, AWS EC2, etc.)

### Prerequisites

- A VPS with Ubuntu 22.04+ (or similar Linux)
- A domain pointed to the server’s public IP (A record)
- SSH access

### 1. Install Nginx on the server

```bash
sudo apt update
sudo apt install -y nginx
sudo systemctl enable nginx
sudo systemctl start nginx
```

### 2. Build the app (on your PC or on the server)

**On your PC:**

```bash
npm ci
npm run build
```

Upload the `dist/` folder to the server:

```bash
scp -r dist/* user@YOUR_SERVER_IP:/var/www/magnet-playground/
```

**Or build directly on the server:**

```bash
# Install Node 22 (using NodeSource)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git

git clone https://github.com/jahangir091/magnet_playground.git
cd magnet_playground
npm ci
npm run build
sudo mkdir -p /var/www/magnet-playground
sudo cp -r dist/* /var/www/magnet-playground/
```

### 3. Nginx site configuration

Create `/etc/nginx/sites-available/magnet-playground`:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name yourdomain.com www.yourdomain.com;

    root /var/www/magnet-playground;
    index index.html;

    # SPA / client-side routing — all paths serve index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache static assets
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # Security headers (optional but recommended)
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
}
```

Enable the site:

```bash
sudo ln -s /etc/nginx/sites-available/magnet-playground /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 4. HTTPS with Let’s Encrypt (recommended)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

Certbot updates Nginx for HTTPS and auto-renewal.

### 5. Updating after code changes

```bash
cd magnet_playground
git pull
npm ci
npm run build
sudo cp -r dist/* /var/www/magnet-playground/
```

### Optional: deploy script on the server

Save as `/home/user/deploy-magnet.sh`:

```bash
#!/bin/bash
set -e
cd ~/magnet_playground
git pull origin main
npm ci
npm run build
sudo rsync -a --delete dist/ /var/www/magnet-playground/
echo "Deployed at $(date)"
```

```bash
chmod +x ~/deploy-magnet.sh
```

---

## Option 3: Namecheap

Namecheap offers several hosting products. Pick the one that matches what you have.

### A. Namecheap Shared Hosting (Stellar, etc.)

Best if you already have **cPanel** shared hosting.

1. **Build locally** on your computer:

   ```bash
   npm ci
   npm run build
   ```

2. Log in to **Namecheap → Hosting List → Manage → cPanel**.
3. Open **File Manager** → `public_html` (or a subfolder like `public_html/magnets`).
4. Upload **everything inside** `dist/` (not the `dist` folder itself if you want the site at the root).
   - `index.html`
   - `assets/` folder
5. If the site is in a subfolder, Vite’s `base: './'` in `vite.config.ts` already supports relative paths — no change needed.
6. Visit `https://yourdomain.com` (or `https://yourdomain.com/magnets`).

**`.htaccess` for SPA routing** (if deep links 404):

Create `public_html/.htaccess`:

```apache
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  RewriteRule ^index\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>
```

SSL: In cPanel, use **SSL/TLS Status** or **Let’s Encrypt** (Namecheap often provides free SSL).

### B. Namecheap domain + external VPS

If you only bought the **domain** on Namecheap:

1. Deploy on a VPS using **Option 2** above.
2. In **Namecheap → Domain List → Manage → Advanced DNS**:
   - **A Record** `@` → your VPS IP
   - **A Record** `www` → your VPS IP (or CNAME `www` → `@`)
3. Wait for DNS propagation (up to 24–48 hours, often minutes).
4. Run Certbot on the VPS for HTTPS.

### C. Namecheap EasyWP (WordPress)

EasyWP is WordPress-only — **not** suitable for this React app unless you use a redirect or embed. Prefer shared cPanel or a VPS.

### D. Namecheap Private Email / DNS only

If you only use Namecheap for DNS, point the domain to GitHub Pages or your VPS:

**GitHub Pages:**

| Type  | Host | Value                    |
|-------|------|--------------------------|
| A     | @    | 185.199.108.153          |
| A     | @    | 185.199.109.153          |
| A     | @    | 185.199.110.153          |
| A     | @    | 185.199.111.153          |
| CNAME | www  | jahangir091.github.io    |

Then enable GitHub Pages on the repo (Option 1).

---

## Quick comparison

| Method              | Cost        | Difficulty | Best for                    |
|---------------------|------------|------------|-----------------------------|
| GitHub Pages        | Free       | Easiest    | Demos, portfolios           |
| VPS + Nginx         | ~$5–10/mo  | Medium     | Full control, custom domain |
| Namecheap cPanel    | ~$2–5/mo   | Easy       | Already on shared hosting   |
| Namecheap DNS + VPS | Domain + VPS | Medium   | Domain at Namecheap, app on VPS |

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Blank page after deploy | Open browser DevTools → Console. Check that `assets/` paths load (404 = wrong upload path). |
| 404 on refresh | Add `try_files` (Nginx) or `.htaccess` (Apache). |
| GitHub Pages 404 | Enable Pages source = GitHub Actions; wait for workflow to finish. |
| No sound | Browsers require a click/tap before audio; the app unlocks audio on first pointer down. |

---

## Environment variables

This project needs **no** environment variables for production. It is fully client-side.
