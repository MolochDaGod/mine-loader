---
name: Voxel Realms game
description: Architecture & invariants for the Voxel Realms voxel game (artifacts/voxelcraft) and its AI NPC chat backend (artifacts/api-server).
---

# Voxel Realms

Minecraft-style voxel explorer. Frontend `artifacts/voxelcraft` (React+Vite+wouter+Tailwind+shadcn, THREE.js). Backend `artifacts/api-server` exposes `POST /api/npc/chat` (Anthropic via `@workspace/integrations-anthropic-ai`, model `claude-sonnet-4-6`).

## Key invariants
- The voxel engine (`src/lib/voxelEngine.ts`) is a hand-ported plain class, NOT React-managed. `VoxelCanvas` constructs it on mount and calls `dispose()` on unmount; imperative calls go through a ref handle.
- `generate()` rebuilds textures/materials each run — it MUST dispose the previous ones first (`disposeAssets()` / `disposeGroup()`), or GPU memory leaks across "Regenerate World".
- Generation uses `renderCancelToken`; check the token before firing `onReady` so a stale run can't flip loading state.
- NPC replies are intentionally short (1-3 sentences) — keep `max_tokens` small (~512), don't inflate it.
- `/api/npc/chat` must stay payload-capped (max messages / per-message chars / total chars) and IP rate-limited — it's an internet-exposed paid-LLM proxy.

## State model
- All game state is client-side. Auth = a localStorage "account" (guest or named). Each player's world saves to a per-username localStorage key, autosaved every 20s by `GameProvider` (`src/hooks/useGame.tsx`). No server-side save.

**Why:** documented after an architect review flagged GPU leaks, incomplete cancellation, and an unbounded LLM proxy.
