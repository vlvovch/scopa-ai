# Deployment Guide

This guide covers deploying the Scopa app to a VPS with Caddy reverse proxy.

## Prerequisites

- A VPS (e.g., Contabo) with:
  - Node.js 18+ installed
  - Caddy web server installed
  - A domain pointing to your server

## Architecture

```
                    ┌─────────────────────────────────────┐
                    │           Caddy Server              │
                    │                                     │
  HTTPS :443        │   /ws      ──► localhost:3100      │
  ──────────────────►                (WebSocket server)   │
                    │                                     │
                    │   /api/*   ──► localhost:3101      │
                    │                (AI proxy server)    │
                    │                                     │
                    │   /*       ──► /var/www/scopa-ai   │
                    │                (Static files)       │
                    └─────────────────────────────────────┘
```

## Step 1: Create directories on server

SSH into your VPS and run:

```bash
sudo mkdir -p /var/www/scopa-ai
sudo mkdir -p /opt/scopa-server
sudo mkdir -p /opt/scopa-proxy
sudo chown $USER:$USER /var/www/scopa-ai /opt/scopa-server /opt/scopa-proxy
```

## Step 2: Build and upload the frontend

On your local machine:

```bash
# Build with production URLs
VITE_WS_URL=wss://your-domain.com/ws VITE_PROXY_URL=https://your-domain.com npm run build

# Upload (replace YOUR_SERVER_IP): pages and the service worker last
rsync -avz --exclude='*.html' --exclude='/sw.js' dist/ user@YOUR_SERVER_IP:/var/www/scopa-ai/ &&
  rsync -avz dist/ user@YOUR_SERVER_IP:/var/www/scopa-ai/
```

In one pass `index.html` would arrive before the scripts it names, and whoever opens the
site in between would get a page in place of a script.

## Step 3: Build and upload the WebSocket server

Build locally (TypeScript compiler required), then upload compiled files:

```bash
# Build locally
cd scopa-server
npm install
npm run build

# Upload only what's needed for production
rsync -avz dist/ user@YOUR_SERVER_IP:/opt/scopa-server/dist/
rsync -avz package.json package-lock.json user@YOUR_SERVER_IP:/opt/scopa-server/

# SSH to server and install production dependencies only
ssh user@YOUR_SERVER_IP
cd /opt/scopa-server
npm install --production
```

## Step 4: Build and upload the AI proxy server

Build locally, then upload compiled files:

```bash
# Build locally
cd scopa-proxy
npm install
npm run build

# Upload only what's needed for production
rsync -avz dist/ user@YOUR_SERVER_IP:/opt/scopa-proxy/dist/
rsync -avz package.json package-lock.json user@YOUR_SERVER_IP:/opt/scopa-proxy/

# No production dependencies to install (zero runtime deps)
```

## Step 5: Create systemd services

### WebSocket server

Create `/etc/systemd/system/scopa-server.service`:

```ini
[Unit]
Description=Scopa Multiplayer WebSocket Server
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/scopa-server
ExecStart=/usr/bin/node dist/index.js
Restart=on-failure
RestartSec=10
Environment=PORT=3100

[Install]
WantedBy=multi-user.target
```

### AI proxy server

Create `/etc/systemd/system/scopa-proxy.service`:

```ini
[Unit]
Description=Scopa AI Proxy Server
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/scopa-proxy
ExecStart=/usr/bin/node dist/index.js
Restart=on-failure
RestartSec=10
Environment=PORT=3101
# Older clients (iOS app up to 1.0.4) still get Gemini
Environment=GEMINI_API_KEY=your-gemini-api-key-here
Environment=ALLOWED_ORIGIN=https://your-domain.com

[Install]
WantedBy=multi-user.target
```

The Free AI's key (GPT-6.2 Sol since 2026-12-31) is kept out of the unit file,
which every user of the server can read: it sits in `/etc/scopa-proxy.env`
(owner root, mode 600, one line `OPENAI_API_KEY=...`; `OPENROUTER_API_KEY`
instead if the proxy should go through OpenRouter), read through the drop-in
`/etc/systemd/system/scopa-proxy.service.d/openai.conf`:

```ini
[Service]
EnvironmentFile=/etc/scopa-proxy.env
```

The key itself is an OpenAI service-account key of the project "Scopa Free
AI", with a hard monthly spend limit on the key (the project's own spend
limit is only a warning).

Enable and start both services:

```bash
sudo systemctl daemon-reload
sudo systemctl enable scopa-server scopa-proxy
sudo systemctl start scopa-server scopa-proxy
sudo systemctl status scopa-server scopa-proxy
```

## Step 6: Configure Caddy

Add to your `/etc/caddy/Caddyfile`:

```caddyfile
your-domain.com {
    # WebSocket proxy for /ws path
    handle /ws {
        reverse_proxy localhost:3100
    }

    # AI proxy for /api/* paths
    handle /api/* {
        reverse_proxy localhost:3101
    }

    # Static files for the SPA. The middle entry serves a folder's own
    # index.html when the build has one: the Scopa build writes
    # briscola/index.html, the app page with Briscola's title, description
    # and canonical address, it/index.html, the Italian home page, and
    # it/briscola/index.html, the Italian Briscola page (see "Both games on
    # one origin" below).
    # Compressed here only: /ws and /api have nothing to gain from it.
    handle {
        root * /var/www/scopa-ai
        encode zstd gzip
        file_server
        try_files {path} {path}/index.html /index.html
    }
}
```

Reload Caddy:

```bash
sudo systemctl reload caddy
```

## Step 7: DNS Setup

Add an A record in your DNS provider:
- **Name**: `@` (or subdomain like `scopa-ai`)
- **Type**: A
- **Value**: Your server IP address

Caddy will automatically provision an SSL certificate from Let's Encrypt.

## Both games on one origin (runtime game switch)

Each deployment is still built for one game (`--mode scopa` / `--mode
briscola`) and keeps its own manifest, service-worker scope, `start_url`,
Digital Asset Links and Android TWA launch URL. Since the in-app
Scopa ⇄ Briscola switch, the *other* game ships in each build as a lazily
loaded chunk and is reachable at `/briscola` (Scopa site) or `/scopa`
(Briscola site), so:

- **Static hosting:** the SPA fallback must serve `index.html` for
  `/scopa`, `/briscola` and `/join/*` (the last entry of the `try_files`
  above does).
- **The Briscola page on the Scopa site:** every path that falls back to
  `index.html` carries that page's head, so `/briscola` on the Scopa site
  would tell search engines and link previews "Scopa AI" with the root as
  its canonical address. The Scopa build therefore writes
  `briscola/index.html`, the same app page with Briscola's title,
  description, share card, icons and its own canonical address
  (`scripts/build/gamePageHead.ts`), and the `{path}/index.html` entry of
  `try_files` serves it for `/briscola`. Without that entry nothing breaks:
  the path gets `index.html` as before. Only the Scopa site has such a page;
  it is meant to become the home of both games.
- **The Italian home page:** the Scopa build also writes `it/index.html`,
  served for `/it/` and `/it` by the same `try_files` entry, with no other
  server change: the Scopa page with an Italian title and description,
  `<html lang="it">` and canonical `https://playscopa.net/it/`; the app opens
  in Italian there unless the visitor saved another language. It and the
  home page name each other with hreflang links (`scripts/build/gamePageHead.ts`).
  In the same way `it/briscola/index.html` is the Briscola page in Italian,
  served for `/it/briscola` (canonical `https://playscopa.net/it/briscola`),
  and it and `/briscola` name each other. Both are in `public/sitemap.xml`.
- **Multiplayer:** set **both** `VITE_WS_URL` and `VITE_BRISCOLA_WS_URL`
  for **both** builds. The simplest option needs no proxy change: give each
  build the other server's absolute URL (`VITE_BRISCOLA_WS_URL=wss://briscola.your-domain.com/ws`
  in the Scopa build, `VITE_WS_URL=wss://your-domain.com/ws` in the
  Briscola build) — cross-origin WebSockets are fine, the servers apply no
  origin check. To keep multiplayer same-origin on every alias domain
  instead, add a second `reverse_proxy` route per site and pass a path:

  ```caddyfile
  # Scopa site block
  handle /ws-briscola {
      reverse_proxy localhost:3102
  }
  # Briscola site block
  handle /ws-scopa {
      reverse_proxy localhost:3100
  }
  ```

  then build with `VITE_BRISCOLA_WS_URL=/ws-briscola` (Scopa) and
  `VITE_WS_URL=/ws-scopa` (Briscola); a leading `/` resolves against the
  page's own origin (`wss:` on HTTPS).
- **Free-AI proxy:** unchanged — `VITE_PROXY_URL` stays same-origin per
  domain and the shared proxy serves both games.
- **Room codes** are game-prefixed by the servers (`SCOPA-XXXX`,
  `BRISCOLA-XXXX`); an invitation link opens its game on either site.
- **Deploy guard:** the deploy script must refuse to upload a bundle that
  is missing either production WebSocket URL (grep every `assets/*.js`,
  the other game's URL lives in its lazy chunk) or whose `manifest.json`
  names the wrong game for its docroot. `local/contabo.sh` does both
  before any `rsync`.
- **Download cost:** the service worker precaches the other game's chunk
  at install, so the app-cache payload grows by roughly 100–180 KB raw
  per build (see the size table in the switch report). Since 2026-12-27
  playscopa.net sends text files compressed (`encode zstd gzip`), which cuts
  the JS/CSS transfer to a bit more than a quarter; playbriscola.com does not yet, so
  its precache and first-visit costs are the raw sizes.

## The 3D test version at /3d

`npm run build:3d` (`vite build --mode 3d`, settings in `.env.3d`) writes
`dist-3d/`: the Scopa site's build for a folder of the live site, opening
with the 3D table (`docs/table3d.md`). It goes into the folder `3d` of the
Scopa docroot:

```bash
npm run build:3d
sh scripts/upload-3d.sh user@YOUR_SERVER_IP:/var/www/scopa-ai
```

The script sends the pages last and deletes nothing. A plain `rsync` sends
`index.html` before its scripts; a script asked for in between is answered with
the live `index.html`. A live service worker from before 2026-12-30 kept that answer
until `VITE_STATIC_CACHE_VER` was raised (for the live site's own `/assets/`: until the
next deploy); `public/sw.js` no longer stores a page in place of a file.

- **No change to Caddy:** the `{path}/index.html` entry of `try_files` serves
  `/3d`, `/3d/scopa` and `/3d/briscola`, for which the build writes pages. Any
  other path below `/3d` gets the live version, so invitations have the form
  `/3d/?join=CODE` there (`src/platform/sitePath.ts`).
- **Deploying the live version must keep the folder:** a deploy with
  `rsync --delete` removes `3d/` unless it has `--exclude=/3d`.
- **It leaves the live version alone:** no service worker, no manifest, no App
  Store banner, `noindex` (`scripts/build/testVersionHtml.ts`), no analytics.
  Somebody who has the live version's service worker keeps it; it stores the
  files of `/3d` in its static cache (until `VITE_STATIC_CACHE_VER` is raised),
  and offline `/3d` opens the live version.
- **Shared with the live version:** the browser's storage (same origin), so
  settings, API keys, statistics and a saved game are the same in both. The
  live version ignores the settings of the 3D table, and that `/3d` opens in 3D
  is not saved as the player's choice (`settingsToStore`). Online games use the
  live servers: a player at `/3d` and one on the live version can meet.
- **Taking it down:** delete the folder `3d` on the server, at the latest when
  the live version gets the 3D table itself: from then on both would write
  `tableView` into the same storage, and a visit to `/3d` would undo a 3D
  choice made on the live site.

## When the live sites get the 3D table

Every web build contains it, so an ordinary deploy is the release. Around it:

1. **The game servers** (`scopa-server` and `briscola-server`, "WebSocket server" under
   Updating the App below). The online fixes of 2026-12-30 are partly theirs, and a deploy
   of the sites does not touch them. Either side works with the other still being old. A
   restart ends the matches being played (the rooms are only in memory), and with players
   connected it can take a minute and a half: look first who is there,
   `ss -Htn state established '( sport = :3100 )' | wc -l` (3102 for Briscola). The
   packages on the server stay as they are.
2. **Before the deploy, Caddy** (both sites, in the block that has `root` and serves the
   files; not tried yet, so `caddy validate` first). Every reload of Caddy interrupts the
   online matches for some seconds, so this too when nobody plays. Today a missing file under `/assets/` is answered with
   `index.html`, status 200 and a year of caching, and the new kinds of files (`.voice`,
   `.music`, `.pack`, `.webp`) have no caching at all. Everything under `/assets/` has its
   hash in the name:

   ```caddyfile
   encode zstd gzip            # playbriscola.com does not have it yet

   # In place of the @static matcher and its header line that are there now (the
   # rules for sw.js and manifest.json stay): only files that exist are kept for a year
   @static {
       path /assets/* *.js *.css *.png *.jpg *.svg *.woff2 *.ogg *.mp3
       not path /sw.js
       file {
           root /var/www/scopa-ai   # needed where the rule stands outside the block with `root`:
           try_files {path}         # without it no file is found, and nothing is kept
       }
   }
   header @static Cache-Control "public, max-age=31536000, immutable"

   # In place of the try_files line: a missing file under /assets/ is a 404
   @page {
       not path /assets/*
       file {path} {path}/index.html /index.html
   }
   rewrite @page {file_match.relative}
   ```

3. **Deploy** both sites.
4. **After it, `/3d`** (playscopa.net): send its visitors to the live version, then delete
   the folder `3d`. An invitation keeps its `?join=`:

   ```caddyfile
   redir /3d/briscola* "/briscola?table=3d&{query}" 302
   redir /3d/scopa* "/scopa?table=3d&{query}" 302
   redir /3d* "/?table=3d&{query}" 302
   ```

5. **Look:** `curl -sI https://playscopa.net/assets/no-such-file.js` says 404, a voice and a
   script under `/assets/` say `immutable`, `/3d` leads to the 3D table.

## Verification

1. Visit `https://your-domain.com` - should load the game
2. Create a multiplayer room - should connect via WebSocket
3. Select "Free AI" opponent and start a game - should play against GPT-6.2 Sol (the proxy's log says which upstream answers named models)
4. Check server logs: `sudo journalctl -u scopa-server -f` / `sudo journalctl -u scopa-proxy -f`

## Updating the App

### Frontend only

```bash
# Local: rebuild and upload
VITE_WS_URL=wss://your-domain.com/ws VITE_PROXY_URL=https://your-domain.com npm run build
rsync -avz --exclude='*.html' --exclude='/sw.js' dist/ user@YOUR_SERVER_IP:/var/www/scopa-ai/ &&
  rsync -avz dist/ user@YOUR_SERVER_IP:/var/www/scopa-ai/
```

### WebSocket server

```bash
# Build locally
cd scopa-server
npm run build

# Upload and restart
rsync -avz dist/ user@YOUR_SERVER_IP:/opt/scopa-server/dist/
ssh user@YOUR_SERVER_IP "sudo systemctl restart scopa-server"
```

The same for `briscola-server`, with its own folder and service.

### AI proxy server

```bash
# Build locally
cd scopa-proxy
npm run build

# Upload and restart
rsync -avz dist/ user@YOUR_SERVER_IP:/opt/scopa-proxy/dist/
ssh user@YOUR_SERVER_IP "sudo systemctl restart scopa-proxy"
```

A new Free AI model goes out in this order: first the proxy, with its key
(`OPENAI_API_KEY` or `OPENROUTER_API_KEY` in the unit) and the model in
`FREE_AI_MODELS` (`scopa-proxy/src/chat.ts`), then the sites. A site that
names a model the proxy does not know gets a 400; with no key for it, a 502
("The free AI is not available right now"), never Gemini in its place: each
client reaches the recipient its data notice names. Requests without a model
(iOS 1.0.4, pages still in a browser's cache) keep going to Gemini, so keep
`GEMINI_API_KEY` until those are gone.

## Troubleshooting

### WebSocket connection fails

1. Check if the server is running:
   ```bash
   sudo systemctl status scopa-server
   ```

2. Check server logs:
   ```bash
   sudo journalctl -u scopa-server -f
   ```

3. Verify Caddy is proxying correctly:
   ```bash
   curl -i https://your-domain.com/ws
   ```

### Static files not loading

1. Check file permissions:
   ```bash
   ls -la /var/www/scopa-ai/
   ```

2. Check Caddy logs:
   ```bash
   sudo journalctl -u caddy -f
   ```

### SSL certificate issues

Caddy handles SSL automatically. If there are issues:

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl restart caddy
```

## Environment Variables

### Frontend (build-time)

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_WS_URL` | Scopa WebSocket server URL — needed by **both** builds (falls back to `ws://localhost:8080` if unset). Absolute `wss://…` URL, or a same-origin path such as `/ws-scopa` | `wss://your-domain.com/ws` |
| `VITE_BRISCOLA_WS_URL` | Briscola WebSocket server URL — needed by **both** builds (falls back to `ws://localhost:8081` if unset). Absolute `wss://…` URL, or a same-origin path such as `/ws-briscola` | `wss://briscola.your-domain.com/ws` |
| `VITE_PROXY_URL` | AI proxy server URL | `https://your-domain.com` |

### WebSocket Server (runtime)

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | WebSocket server port | `3100` |

### AI Proxy Server (runtime)

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | AI proxy server port | `3101` |
| `OPENAI_API_KEY` | OpenAI key for the Free AI's named model (GPT-6.2 Sol); used first | — |
| `OPENROUTER_API_KEY` | The same through OpenRouter, when there is no OpenAI key (the data notice must then name OpenRouter too) | — |
| `GEMINI_API_KEY` | Google Gemini API key, for requests that name no model (iOS app up to 1.0.4) | (needed while such clients exist) |
| `GAME_SPEND_CAP_USD` | What one game may cost at list prices before the proxy refuses it for the day (a whole game costs about $0.25, a long one up to about $1); with at most 2 requests of a game at once and requests up to 128 KB (`scopa-proxy/src/limits.ts`) | `2` |
| `GLOBAL_GAMES_PER_DAY` | Free AI games a day for all players together | `60` |
| `ALLOWED_ORIGIN` | CORS allowed origin | `*` |
