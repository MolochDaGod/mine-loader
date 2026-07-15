# Self-Hosting Voxel Realms on your own Linux VPS

This runs the whole game on a single Linux server you control — no Replit
deployment involved. The Replit setup is untouched; everything here is additive.

> **Grudge fleet (Vercel + Railway + Cloudflare):** see **[README.md](README.md)** and **[docs/FLEET_DEPLOY.md](docs/FLEET_DEPLOY.md)** — preferred production path for [`mine.grudge-studio.com`](https://mine.grudge-studio.com).

## What runs

| Piece | What it is |
| --- | --- |
| **Postgres** | World state (block edits, scenes, progress) + the 250-block catalog. |
| **app** (Node) | The persistent-world server: REST `/api` + the realtime world WebSocket (`/api/world`). Holds the authoritative world **in memory** and flushes it to Postgres. |
| **caddy** | Serves the static game and reverse-proxies `/api` to `app`. Gets HTTPS automatically. |
| **migrate** | One-shot container that creates/updates the database schema, then exits. |

> The block catalog self-seeds on first boot, and world state reloads from
> Postgres after a restart — so the stack is self-healing across reboots/updates.

**Important:** run exactly **one** `app` container. It holds the live world in
memory; running multiple copies would split or lose world state (this is the same
reason the Replit version needs a Reserved VM, not Autoscale).

---

## Option A — Docker Compose (recommended)

### Prerequisites
- A VPS running Linux with **Docker** + the **Docker Compose plugin**.
- Ports **80** and **443** open to the internet.
- A domain name with an **A/AAAA record pointing at the VPS IP** (needed for HTTPS).

### Steps
```bash
# 1. Get the code onto the VPS
git clone <your-repo-url> voxel-realms
cd voxel-realms

# 2. Configure
cp .env.example .env
nano .env        # set DOMAIN, POSTGRES_PASSWORD, and the matching DATABASE_URL

# 3. Build and start everything
docker compose up -d --build

# 4. Watch it come up (migrate runs, then app, then caddy)
docker compose logs -f app caddy
```

Open `https://<your-domain>` — the game loads, and Caddy will have fetched a TLS
certificate automatically on first request.

### Verify the API
```bash
curl https://<your-domain>/api/healthz          # -> {"status":"ok"}
curl "https://<your-domain>/api/blocks?limit=1"  # -> {"blocks":[ ... ]}
```

### Updating to a new version
```bash
git pull
docker compose up -d --build      # rebuilds, re-runs migrate, restarts app+caddy
```

### Backups & restore
```bash
# Backup the database
docker compose exec db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > backup.sql

# Restore
cat backup.sql | docker compose exec -T db psql -U "$POSTGRES_USER" "$POSTGRES_DB"
```

For real production, schedule it. Example `crontab -e` entry (daily at 03:00,
keeping the last 7 days):
```cron
0 3 * * * cd /path/to/voxel-realms && docker compose exec -T db pg_dump -U voxel voxel > "backups/voxel-$(date +\%F).sql" && find backups -name 'voxel-*.sql' -mtime +7 -delete
```

> The `migrate` step runs `drizzle-kit push --force` so deploys are unattended.
> On a fresh database this just creates the schema. On an existing database a
> destructive schema change is applied without a prompt — always have a recent
> backup before deploying a new version.

### Quick local test without a domain (no HTTPS)
Set `DOMAIN=:80` in `.env`, then `docker compose up -d --build` and open
`http://<vps-ip>`.

---

## Option B — Bare metal (no Docker)

Use this if you'd rather run the processes directly.

### Prerequisites
- **Node.js 24** and **pnpm 10** (`corepack enable && corepack prepare pnpm@10.26.1 --activate`).
- **Postgres 16** running locally or reachable via a connection string.
- **Caddy** (or nginx) as the reverse proxy.

### Build
```bash
pnpm install --frozen-lockfile
export DATABASE_URL="postgres://USER:PASS@localhost:5432/voxel"

# Create the schema (one-time, and after any schema change)
pnpm --filter @workspace/db run push

# Bundle the server and build the static game (root base path).
# PORT is required by the Vite config but unused at build time.
NODE_ENV=production pnpm --filter @workspace/api-server run build
NODE_ENV=production BASE_PATH=/ PORT=8080 pnpm --filter @workspace/voxelcraft run build
```

Outputs:
- Server bundle → `artifacts/api-server/dist/index.mjs`
- Static game → `artifacts/voxelcraft/dist/public/`

### Run the world server with systemd
`/etc/systemd/system/voxel-app.service`:
```ini
[Unit]
Description=Voxel Realms world server
After=network.target postgresql.service

[Service]
WorkingDirectory=/opt/voxel-realms/artifacts/api-server
Environment=NODE_ENV=production
Environment=PORT=8080
Environment=DATABASE_URL=postgres://USER:PASS@localhost:5432/voxel
Environment=GRUDGE_API_BASE=https://id.grudge-studio.com
ExecStart=/usr/bin/node --enable-source-maps dist/index.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now voxel-app
```

### Reverse proxy with Caddy
`/etc/caddy/Caddyfile`:
```caddy
voxel.example.com {
        encode zstd gzip
        @api path /api/*
        reverse_proxy @api localhost:8080
        root * /opt/voxel-realms/artifacts/voxelcraft/dist/public
        try_files {path} /index.html
        file_server
}
```
```bash
sudo systemctl reload caddy
```

---

## Environment variables

| Variable | Used by | Required | Default |
| --- | --- | --- | --- |
| `DATABASE_URL` | app, migrate | **yes** | — |
| `PORT` | app | **yes** | `8080` (set in compose) |
| `DOMAIN` | caddy | **yes** (compose) | — |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | db | yes (compose) | `voxel` / — / `voxel` |
| `NODE_ENV` | app | no | `production` |
| `LOG_LEVEL` | app | no | `info` |
| `GRUDGE_API_BASE` | app | no | `https://id.grudge-studio.com` |
| `OBJECT_STORAGE_PUBLIC_URL` | app | no | _(bundled icons)_ |

Grudge ID sign-in talks to the external `GRUDGE_API_BASE` host — there is nothing
auth-related to self-host. The offline "guest" path needs no server at all.

---

## Troubleshooting

| Symptom | First thing to check |
| --- | --- |
| Page loads but API calls fail | `docker compose logs app`; confirm `/api/healthz` returns JSON. |
| No HTTPS / cert errors | DNS A record must point at the VPS **before** first request; ports 80/443 open; `docker compose logs caddy`. |
| `migrate` fails | `DATABASE_URL` host must be `db` (compose) and credentials must match the `POSTGRES_*` values. |
| Codex "Blocks" empty | Check `app` logs for the boot seed line; confirm `GET /api/blocks` returns rows. |
| World resets after restart | Ensure only **one** `app` instance runs and the `pgdata` volume persists. |
