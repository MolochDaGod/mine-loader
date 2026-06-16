# syntax=docker/dockerfile:1
#
# Self-hosting image for Voxel Realms (Grudge Realms).
# Three build targets out of one context (the monorepo root):
#   - builder : installs deps, bundles the api-server, builds the static game.
#   - api     : tiny Node runtime that runs the persistent-world server.
#   - web     : Caddy serving the static game + reverse-proxying /api to `api`.
# See SELF_HOSTING.md for how these are wired together by docker-compose.

# ---------- builder ----------
FROM node:24-bookworm-slim AS builder
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@10.26.1 --activate
WORKDIR /app

COPY . .
RUN pnpm install --frozen-lockfile

# The Vite config requires BASE_PATH (served at root here) and reads PORT even
# for a build (it's only used by the dev/preview server, so the value is inert).
ENV NODE_ENV=production
ENV BASE_PATH=/
ENV PORT=8080
RUN pnpm --filter @workspace/api-server run build \
 && pnpm --filter @workspace/voxelcraft run build

# ---------- api (Node persistent-world server) ----------
# The esbuild bundle in dist/ is self-contained (deps inlined, pino transports
# emitted alongside), so the runtime image needs only Node + dist/.
FROM node:24-bookworm-slim AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=builder /app/artifacts/api-server/dist ./dist
EXPOSE 8080
CMD ["node", "--enable-source-maps", "dist/index.mjs"]

# ---------- web (Caddy: static game + /api reverse proxy, automatic HTTPS) ----------
FROM caddy:2-alpine AS web
COPY --from=builder /app/artifacts/voxelcraft/dist/public /srv
COPY infra/Caddyfile /etc/caddy/Caddyfile
