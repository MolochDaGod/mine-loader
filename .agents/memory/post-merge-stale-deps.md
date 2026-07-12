---
name: Stale dev servers after dependency-update merges
description: "Cannot find module …/.pnpm/<pkg>@<old-ver>/…" after a task merge — fix is reinstall + workflow restart
---

Rule: after a merge that changes `pnpm-lock.yaml`, long-running dev workflows (vite, api-server) keep resolving modules from the OLD `.pnpm` store paths, which the new install prunes — producing `Cannot find module '/…/node_modules/.pnpm/<pkg>@<old-version>/…'` (often a vite chunk via the tailwind ESM loader).

**Why:** the post-merge script runs `pnpm install --frozen-lockfile`, which removes superseded store directories while the already-running processes still hold references to them. The error names a version that no longer matches `node_modules/.pnpm` — that mismatch is the tell.

**How to apply:** don't debug the module graph. Run `pnpm install --frozen-lockfile` (repairs anything half-pruned), then restart the affected workflows. Verify with `/api/healthz` + a preview load.
