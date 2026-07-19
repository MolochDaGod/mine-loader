# uMMORPG → Mine-Loader: vehicles, seats, interact menus

Unity **uMMORPG** reference (local `Documents/ummorpgdev` — `CustomVehicle` addon path present; scripts may be empty in Backup). Concepts adopted via **gameopen** `three/ummorpg/*` + this Mine-Loader interact layer — not a Mirror port.

## Unity patterns we map

| uMMORPG / Unity concept | Mine-Loader / Grudge web |
|-------------------------|---------------------------|
| `Player` mount / vehicle seat transforms | `vehicleSeats.ts` + boat mount sitY (`raftUpgrade`) |
| Animator: Sit / Row / Steer / Craft loops | `AnimIntent` one-shots + director loco (`animationDirector`) |
| Hand bone props (oar, wheel, tool) | Bip001 `R_hand_container` / held mesh (`skeletonSockets`) |
| Vehicle Rigidbody + input axes | `updateBoat` throttle/turn + water bob |
| `Interactable` / Npc options UI | **RMB context menu** in Harvest mode (`InteractContextMenu`) |
| Crafting stations with craft time | `workbenchJobs.ts` timed tasks (lumber/ore/mystic/cook/craft) |
| Player inventory ↔ container | Open chest / view inventory actions |
| Mount equipment slots | Deck surfaces: place items + build chest on deck |
| NPC profession AI | `unitOrders.ts` auto-harvest + auto-profession RTS orders |

## Seats & hand motion

```text
Vehicle / station
  └─ seat (sit root)     → play Sit / Seated
  └─ control (oar|wheel|workbench|harvest)
       → loop Row / Steer / Craft / Swing
       → optional attach prop to R_hand_container
```

| Control kind | Anim candidates | Hand prop |
|--------------|-----------------|-----------|
| `oar` | Row, Paddle, Sit | oar mesh |
| `wheel` | Steer, Sit | wheel (or none) |
| `workbench` | Craft, Work, Idle | hammer/tool |
| `harvest` | Axe/Pickaxe swing | tool from hotbar |

## Build decks

A **deck** is a horizontal placeable zone (raft deck, dock, building floor pad):

- Accepts **items** (prop instances) and **built chests**
- Inventory space is a small container bag bound to the deck id
- Context actions: *Place held item*, *Build chest*, *View deck storage*, *Move item*

Implemented as `DeckSurface` in `lib/interact/deckSurface.ts` + scene props tagged `userData.deckId`.

## Harvest-mode RMB menu

When HUD mode = **Harvest / Build**:

1. RMB (bound **Aim** by default) raycasts interactables in front of the player.
2. If a target hits → open dropdown (no ADS).
3. If no target → fall through to normal aim (combat ADS).

| Target | Example actions |
|--------|-----------------|
| Chest | Open chest, Move, View inventory |
| Raft / boat | Board, View deck, Build chest on deck, Upgrade raft |
| Harvest node | Harvest, Assign unit auto-harvest, Inspect |
| Workbench / forge | Open forge, Start lumber/ore/mystic/cook/craft job |
| Building / prop | View inventory, Move item, Inspect |
| Ore/log pile | Start refinery task (timed) |

**Combat mode:** RMB stays ADS / lock behavior (no context menu).

## Timed refinery / station jobs

Jobs run over time (seconds), grant profession XP, and can be assigned to **RTS units**:

| Job family | Profession | Input → output (concept) |
|------------|------------|---------------------------|
| lumber | woodcutting | logs → planks |
| ore | mining | ore → ingots |
| mystic | herbalism | herbs → essence |
| cooking | farming | raw → food |
| crafting | building | mats → kit |

See `workbenchJobs.ts`. Progress ticks in Play (`tickWorkbenchJobs`).

## RTS auto-harvest / auto-professions

Units (allies / villager NPCs) can receive orders:

- `auto_harvest` — swing nearest harvest node matching profession tool
- `auto_profession` — claim free workbench job of preferred family
- `guard` / `follow` — unchanged ally brain

Order queue: `unitOrders.ts`. Engine applies lightweight steering toward target pos each play tick (extend ally AI).

## Code map

| Module | Path |
|--------|------|
| Context action catalog | `artifacts/voxelcraft/src/lib/interact/contextActions.ts` |
| Workbench jobs | `…/interact/workbenchJobs.ts` |
| Decks | `…/interact/deckSurface.ts` |
| Seats / anim intents | `…/interact/vehicleSeats.ts` |
| Unit orders | `…/interact/unitOrders.ts` |
| RMB UI | `components/play/InteractContextMenu.tsx` |
| Engine hook | `voxelEngine` `tryHarvestContextMenu` / `onInteractMenu` |
| Practices (skills/sockets) | gameopen `docs/UMMORPG_ENGINE_PRACTICES.md` |

## Never

- Port Mirror networking verbatim
- Hard-code uMMORPG asset GUIDs
- Permanent Sit clip that kills locomotion (always return to idle/walk)
