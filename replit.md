# Voxel Realms

A Minecraft-style voxel world explorer ("Puter Edition"): a procedural THREE.js voxel terrain engine wrapped in a game UI with AI-driven villager NPCs, quests, inventory, player stats, a day/night cycle, and browser-based save.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (NPC chat backend)
- `pnpm --filter @workspace/voxelcraft run dev` — run the game frontend (Vite)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- Required env: `DATABASE_URL` (scaffold); NPC chat uses the Replit Anthropic AI integration (no key needed)
- Apps run via Replit workflows, not root `pnpm dev`. Restart with the `web` / `API Server` workflows.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + wouter + Tailwind + shadcn/ui; THREE.js (`three`) for the voxel engine
- API: Express 5; AI via `@workspace/integrations-anthropic-ai` (model `claude-sonnet-4-6`)
- Validation: Zod (`zod/v4`); API codegen: Orval (React Query hooks + Zod from OpenAPI)

## Where things live

- `artifacts/voxelcraft/src/lib/voxelEngine.ts` — full voxel terrain engine (noise gen, meshing, sky/TOD, clouds, orbit controls, tile streaming). Source of truth for rendering.
- `artifacts/voxelcraft/src/hooks/useGame.tsx` — `GameProvider` context: player/world/inventory/quests state + localStorage save with 20s autosave.
- `artifacts/voxelcraft/src/lib/{npcs,items,gameTypes,storage}.ts` — game data + persistence helpers.
- `artifacts/voxelcraft/src/components/` — `VoxelCanvas` (engine mount), `HUD`, `InventoryPanel`, `NpcChat`, `QuestLog`, `WorldControls`.
- `artifacts/voxelcraft/src/pages/` — `Login` (guest/named) and `Game`.
- `artifacts/api-server/src/routes/npc.ts` — NPC defs, system prompts, and `POST /api/npc/chat`.

## Architecture decisions

- The game is fully client-state: auth is a localStorage "account" (guest or named), and each player's world saves to a per-username localStorage key. No server-side persistence for game saves.
- The 3D engine is a hand-ported class (not React-managed); `VoxelCanvas` owns its lifecycle (construct on mount, `dispose()` on unmount) and exposes the instance via ref for imperative calls (regenerate, time-of-day, rotate, wireframe).
- WebGL failure is handled gracefully — if context creation/generation throws, the canvas shows a fallback and the rest of the UI keeps working.
- NPC chat is OpenAPI-first: client uses the generated `useChatWithNpc` hook; the server validates with the shared Zod schema, keeps per-NPC system prompts, and caps payload size + rate-limits per IP.

## Product

Players log in (named or guest), spawn into a procedurally generated voxel world, and can: regenerate/resize the world and change time of day, view their HUD (health hearts, hunger, XP bar, level, coordinates), browse a hotbar/backpack inventory, chat with five AI villagers (each with a distinct personality), accept quests from them, and track those quests in a quest log. Progress autosaves to the browser.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Don't bump `max_tokens` for NPC replies back up — replies are meant to be 1-3 sentences (512 is plenty).
- The voxel engine recreates textures/materials on every `generate()`; it now disposes the previous ones first — keep that invariant to avoid GPU memory leaks.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
