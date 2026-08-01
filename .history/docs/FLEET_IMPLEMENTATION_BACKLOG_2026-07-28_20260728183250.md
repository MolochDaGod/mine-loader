# Fleet Implementation Backlog (2026-07-28)

Purpose: execute the production blueprint with concrete tasks and file-level touchpoints.

Source blueprint:
- Fantasy-Scene-Creator/docs/design/FLEET_GAME_PRODUCTION_BLUEPRINT_2026-07-28.md

---

## Sprint 1: Shared Avatar + Shoulder Combat Baseline

### Task 1.1: Shared avatar resolver contract

Outcome:
- Every deployment can spawn a player with a deterministic fallback to voxel explorer avatar.

Touchpoints:
- artifacts/voxelcraft/src/lib/playerAvatarResolve.ts
- artifacts/voxelcraft/src/lib/modelLibrary.ts
- artifacts/voxelcraft/src/lib/animRetarget.ts
- artifacts/voxelcraft/src/lib/characterAnimator.ts

Acceptance:
- Missing race/model path still spawns explorer avatar.
- Idle/Walk/Run/Attack aliases resolve for explorer + grudge6 + TVS.

### Task 1.2: Shoulder camera profile

Outcome:
- Third-person shoulder camera is available as a production profile in play mode.

Touchpoints:
- artifacts/voxelcraft/src/lib/voxelEngine.ts
- artifacts/voxelcraft/src/components/PlayModeHud.tsx
- artifacts/voxelcraft/src/lib/controls.ts

Acceptance:
- Camera maintains shoulder offset, occlusion handling, and target focus behavior.
- Toggle between third-person and first-person remains stable.

### Task 1.3: Lock/focus target contract parity

Outcome:
- Soft lock cycle and hard focus are standardized.

Touchpoints:
- artifacts/voxelcraft/src/lib/voxelEngine.ts
- artifacts/voxelcraft/src/lib/dangerRoom/*
- artifacts/voxelcraft/src/components/CombatHUD.tsx

Acceptance:
- Tab cycles valid targets.
- RMB focus keeps strafe-oriented facing while active.

---

## Sprint 2: Harvest/Build Server Authority

### Task 2.1: Harvest node authority

Outcome:
- Resource health and break events are authoritative on server runtime.

Touchpoints:
- artifacts/api-server/src/routes/world*.ts
- artifacts/api-server/src/services/world/*
- artifacts/voxelcraft/src/lib/voxelEngine.ts
- artifacts/voxelcraft/src/lib/blockItemDrops.ts

Acceptance:
- Client can request harvest hit; server validates and broadcasts node state change.
- Duplicate drop generation is prevented.

### Task 2.2: Build place/remove authority

Outcome:
- Placement and removal routes are validated server-side with ownership checks.

Touchpoints:
- artifacts/api-server/src/routes/world*.ts
- artifacts/api-server/src/services/world/*
- artifacts/voxelcraft/src/lib/voxelEngine.ts
- artifacts/voxelcraft/src/lib/mapTemplates.ts

Acceptance:
- Invalid edits are rejected.
- Valid edits replicate to all peers and persist.

### Task 2.3: Optional destruction visuals

Outcome:
- Visual fracture/shatter effect can be triggered without moving gameplay authority off server.

Touchpoints:
- artifacts/voxelcraft/src/lib/vfx/*
- artifacts/voxelcraft/src/lib/voxelEngine.ts

Acceptance:
- Visual break effect is client-side only and keyed to server-confirmed break events.

---

## Sprint 3: Forge Publish and Runtime Revision Pull

### Task 3.1: Publish manifest schema

Outcome:
- Runtime can consume signed revision payloads from Forge pipeline.

Touchpoints:
- artifacts/api-server/src/routes/content*.ts
- lib/api-spec/*
- lib/api-zod/*

Acceptance:
- Manifest includes revision id, environment, map references, asset UUID references.

### Task 3.2: Runtime revision activation

Outcome:
- World runtime activates a selected revision and supports rollback.

Touchpoints:
- artifacts/api-server/src/services/world/*
- artifacts/voxelcraft/src/lib/worldFleet.ts
- artifacts/voxelcraft/src/lib/islandSeeds.ts

Acceptance:
- Revision switch is logged and recoverable to previous revision.

---

## Sprint 4: Deployment Hardening (Vercel + Railway + Cloudflare + Puter)

### Task 4.1: Rewrite and env normalization

Touchpoints:
- vercel.json
- railway.toml
- docs/FLEET_DEPLOY.md
- docs/PRODUCTION_DELIVERY.md

Acceptance:
- Same-origin API paths route correctly by environment.
- Healthz and websocket smoke checks pass after deploy.

### Task 4.2: Puter cloud data integration

Touchpoints:
- artifacts/api-server/src/services/account/*
- artifacts/api-server/src/routes/account*.ts
- artifacts/voxelcraft/src/lib/grudgeAuth.ts

Acceptance:
- Account-scoped cloud saves and profile payloads sync to Puter without breaking Railway SSOT.

### Task 4.3: Observability

Touchpoints:
- artifacts/api-server/src/middleware/*
- artifacts/api-server/src/services/telemetry/*
- docs/PIPELINE_VERIFY.md

Acceptance:
- Metrics for auth, avatar fallback, combat resolution errors, harvest/build rejects, and asset-miss events.

---

## Cross-Repo Coordination

warlord-genesis reference systems to import/contracts to mirror:
- shooting/combat feel
- unit/tower behaviors
- animation blending and target lock feel

Forge integration endpoint owner:
- forge.grudge-studio.com publishing lane and revision metadata

Fleet infra owner:
- Cloudflare DNS/Workers
- Railway service topology
- Vercel project rewrites and domain aliases

---

## Release Gate

Ship only when all are true:

- Avatar fallback works in every mode/deployment.
- Shoulder combat profile is stable and testable.
- Harvest/build are authoritative on server and synchronized.
- Forge revision activation and rollback are validated.
- Vercel/Railway/Cloudflare/Puter production runbook is green.
