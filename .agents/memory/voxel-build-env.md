---
name: Voxelcraft production build env + asset location
description: Non-obvious requirements for building voxelcraft outside the Replit workflow (Docker/VPS/clean clone)
---

# Voxelcraft production build: env vars + where build inputs must live

The Replit dev workflow injects env that masks two build requirements. Any
out-of-workflow build (Docker image, VPS, fresh `git clone`) must supply them or
the build fails in confusing ways.

## `vite.config.ts` throws without BOTH `BASE_PATH` and `PORT`
- `BASE_PATH` sets Vite `base` (use `/` for a dedicated host). Missing → throws.
- `PORT` is validated at config-load even though it's only used by the dev/preview
  server. A production `vite build` still throws "PORT ... required" without it.
  Pass any value (e.g. `PORT=8080`); it's inert for the build output.

**How to apply:** build the static game with `NODE_ENV=production BASE_PATH=/ PORT=8080 pnpm --filter @workspace/voxelcraft run build`.

## Build inputs must live in the artifact, NOT `attached_assets/`
`attached_assets/` is the Replit raw-asset staging area for offline pipelines
(big GLBs). It is excluded from the Docker build context and can be missing from
the working tree even when tracked in git. Importing from it via the `@assets`
alias creates a latent break: dev mode and `tsc` don't catch it (ambient PNG
module decl), only a real `vite build` does (`ENOENT ... attached_assets/...`).

**Why:** a clean clone / Docker build has no guaranteed `attached_assets`, so any
`@assets/...` import that the bundler must resolve breaks the production build.

**How to apply:** runtime/build-time imported assets belong in
`artifacts/voxelcraft/src/assets/` (alias `@/assets/...`) or `public/assets/`.
Never `import ... from "@assets/..."` for something the production bundle needs.
