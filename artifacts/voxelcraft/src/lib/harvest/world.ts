/**
 * Harvest world runtime — instances, damage, drops, respawn, wash-up, animals.
 * Pure (no Three); engine attaches meshes via instanceId.
 */

import type { HarvestDef, HarvestDrop } from "./defs";
import { BLOCK_TO_HARVEST, getHarvestDef, allHarvestDefs } from "./defs";
import {
  type ProfessionBag,
  getProfession,
  grantProfessionXp,
  rewardMultiplier,
  bonusDropChance,
  canUseProfession,
} from "./professions";
import {
  locationIdForCell,
  newAnimalId,
  newScrapId,
  definitionId,
  instanceIdForLocation,
} from "./uuid";
import { HarvestLayer } from "./layers";
import {
  type Vec3,
  type HarvestHitCandidate,
  type ToolSwingQuery,
  resolveToolHit,
  baseSwingDamage,
  toolFamilyFromItem,
  toolMatchesDef,
} from "./toolHit";
import { intentForHit, intentForIdle, intentForRegrow, type HarvestAnimIntent } from "./animation";
import { KIND_BURY_M, worldYForHarvestKind } from "./placement";

export type HarvestInstanceState =
  | "alive"
  | "damaged"
  | "broken"
  | "respawning"
  | "regrowing";

export interface HarvestInstance {
  instanceId: string;
  locationId: string;
  defId: string;
  pos: Vec3;
  yaw: number;
  scale: number;
  health: number;
  state: HarvestInstanceState;
  /** Seconds remaining in broken/respawn wait */
  respawnIn: number;
  /** 0..1 visual regrow progress */
  regrow: number;
  /** World seed used for location id (debug) */
  worldSeed?: number | string;
}

export interface HarvestLootStack {
  id: string;
  name: string;
  emoji: string;
  count: number;
  model?: string;
}

export interface HarvestSwingResult {
  hit: boolean;
  reason?: string;
  instanceId?: string;
  defId?: string;
  damage?: number;
  healthAfter?: number;
  broken?: boolean;
  loot?: HarvestLootStack[];
  professionXp?: number;
  professionId?: string;
  levelsGained?: number;
  professions?: ProfessionBag;
  anim?: HarvestAnimIntent;
  /** For map markers / UI */
  locationId?: string;
}

export interface HarvestWorldSnapshot {
  version: 1;
  instances: HarvestInstance[];
  /** Tide / scrap spawn accumulator */
  scrapTimer: number;
  animalTimer: number;
}

function rollDrops(
  drops: HarvestDrop[],
  mult: number,
  bonusChance: number,
  rand: () => number,
): HarvestLootStack[] {
  const out: HarvestLootStack[] = [];
  for (const d of drops) {
    const chance = Math.min(1, d.chance + bonusChance);
    if (rand() > chance) continue;
    const base =
      d.minQty + Math.floor(rand() * (d.maxQty - d.minQty + 1));
    const count = Math.max(1, Math.round(base * Math.max(0.5, mult)));
    out.push({
      id: d.itemId,
      name: d.name,
      emoji: d.emoji,
      count,
      model: d.model,
    });
  }
  return out;
}

export class HarvestWorld {
  private instances = new Map<string, HarvestInstance>();
  private scrapTimer = 0;
  private animalTimer = 0;
  private rand: () => number;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
  }

  clear(): void {
    this.instances.clear();
    this.scrapTimer = 0;
    this.animalTimer = 0;
  }

  get(instanceId: string): HarvestInstance | undefined {
    return this.instances.get(instanceId);
  }

  all(): HarvestInstance[] {
    return [...this.instances.values()];
  }

  alive(): HarvestInstance[] {
    return this.all().filter(
      (i) => i.state === "alive" || i.state === "damaged" || i.state === "regrowing",
    );
  }

  /**
   * Nearest harvestable node for auto-harvest / unit orders.
   * Prefer exact instanceId when still swingable; else nearest within maxDist.
   * filterDefId matches defId substring (e.g. "oak" / "hrvd_oak_tree").
   */
  nearestAlive(
    x: number,
    z: number,
    maxDist: number,
    opts?: { instanceId?: string; filterDefId?: string },
  ): HarvestInstance | null {
    const maxSq = maxDist * maxDist;
    if (opts?.instanceId) {
      const pinned = this.instances.get(opts.instanceId);
      if (
        pinned &&
        (pinned.state === "alive" ||
          pinned.state === "damaged" ||
          (pinned.state === "regrowing" && pinned.regrow >= 0.99))
      ) {
        const d =
          (pinned.pos.x - x) * (pinned.pos.x - x) +
          (pinned.pos.z - z) * (pinned.pos.z - z);
        if (d <= maxSq) return pinned;
      }
    }
    const filter = opts?.filterDefId?.toLowerCase();
    let best: HarvestInstance | null = null;
    let bestD = maxSq;
    for (const inst of this.alive()) {
      if (inst.regrow < 0.99 && inst.state === "regrowing") continue;
      if (filter) {
        const id = inst.defId.toLowerCase();
        if (!id.includes(filter) && id !== filter) continue;
      }
      const d =
        (inst.pos.x - x) * (inst.pos.x - x) +
        (inst.pos.z - z) * (inst.pos.z - z);
      if (d < bestD) {
        bestD = d;
        best = inst;
      }
    }
    return best;
  }

  spawnFromDef(
    def: HarvestDef,
    pos: Vec3,
    opts?: {
      yaw?: number;
      scale?: number;
      worldSeed?: number | string;
      locationId?: string;
      instanceId?: string;
    },
  ): HarvestInstance {
    const locationId =
      opts?.locationId ??
      locationIdForCell(opts?.worldSeed ?? 0, pos.x, pos.y, pos.z, def.slug);
    const inst: HarvestInstance = {
      instanceId:
        opts?.instanceId ?? instanceIdForLocation(locationId, 0),
      locationId,
      defId: def.id,
      pos: { ...pos },
      yaw: opts?.yaw ?? 0,
      scale: opts?.scale ?? 1,
      health: def.maxHealth,
      state: "alive",
      respawnIn: 0,
      regrow: 1,
      worldSeed: opts?.worldSeed,
    };
    this.instances.set(inst.instanceId, inst);
    return inst;
  }

  /**
   * Snap every instance onto a terrain sample (same field as player feet).
   * Trees/ore bury; fish sit in the water column; animals keep feet on ground.
   */
  snapToTerrain(
    sample: (x: number, z: number) => number | null,
    waterLevel: number,
  ): void {
    for (const inst of this.instances.values()) {
      const def = getHarvestDef(inst.defId);
      if (!def) continue;
      const gy = sample(inst.pos.x, inst.pos.z);
      if (gy == null) continue;
      const y = worldYForHarvestKind(def.kind, gy, waterLevel);
      if (y == null) continue;
      inst.pos.y = y;
    }
  }

  /** Seed a starter ring of harvestables around origin (play bootstrap). */
  seedDefaultField(worldSeed: number, radius = 24): HarvestInstance[] {
    const defs = allHarvestDefs().filter((d) => d.kind !== "animal");
    // Prefer stylised rock / woods pack harvest seeds for island bootstraps
    const rockPriority = [
      "rock_chunk",
      "mossy_rock_chunk",
      "woods_boulder",
      "woods_grass_bush",
      "stone_node",
    ];
    const preferred = rockPriority
      .map((s) => getHarvestDef(s))
      .filter((d): d is NonNullable<typeof d> => !!d);
    const pool = preferred.length ? [...preferred, ...defs] : defs;
    const out: HarvestInstance[] = [];
    const count = 18;
    for (let i = 0; i < count; i++) {
      const def = pool[i % pool.length]!;
      const ang = (i / count) * Math.PI * 2 + (worldSeed % 7) * 0.1;
      const r = 6 + (i % 5) * (radius / 6);
      const pos = {
        x: Math.cos(ang) * r,
        y: 0,
        z: Math.sin(ang) * r,
      };
      out.push(
        this.spawnFromDef(def, pos, {
          worldSeed,
          yaw: ang,
        }),
      );
    }
    // a few animals
    const boar = getHarvestDef("wild_boar");
    if (boar) {
      for (let i = 0; i < 3; i++) {
        out.push(
          this.spawnFromDef(boar, {
            x: (i - 1) * 8,
            y: 0,
            z: -radius * 0.4,
          }, { worldSeed, instanceId: newAnimalId() }),
        );
      }
    }
    return out;
  }

  /** Spawn scrap on a beach line (wash-up). */
  spawnWashUp(worldSeed: number, beachZ = 20, count = 4): HarvestInstance[] {
    const scrap = getHarvestDef("beach_scrap");
    if (!scrap) return [];
    const out: HarvestInstance[] = [];
    for (let i = 0; i < count; i++) {
      const x = (i - count / 2) * 3.5 + (worldSeed % 5);
      out.push(
        this.spawnFromDef(
          scrap,
          { x, y: 0.1, z: beachZ + (i % 2) },
          { worldSeed, instanceId: newScrapId() },
        ),
      );
    }
    return out;
  }

  candidatesForHit(): HarvestHitCandidate[] {
    const list: HarvestHitCandidate[] = [];
    for (const inst of this.alive()) {
      const def = getHarvestDef(inst.defId);
      if (!def) continue;
      if (inst.regrow < 0.99 && inst.state === "regrowing") continue;
      const off = def.collider.offset ?? { x: 0, y: 0, z: 0 };
      const he = def.collider.halfExtents;
      list.push({
        instanceId: inst.instanceId,
        defId: inst.defId,
        center: {
          x: inst.pos.x + off.x,
          y: inst.pos.y + off.y * inst.scale,
          z: inst.pos.z + off.z,
        },
        halfExtents: {
          x: he.x * inst.scale,
          y: he.y * inst.scale,
          z: he.z * inst.scale,
        },
        layer: def.collider.layer || HarvestLayer.HARVESTABLE,
        yaw: inst.yaw,
      });
    }
    return list;
  }

  /**
   * Apply a tool swing. Returns loot + profession updates for Game to apply.
   */
  applySwing(opts: {
    origin: Vec3;
    direction: Vec3;
    reach?: number;
    arcDot?: number;
    toolItemId: string;
    toolModel?: string;
    toolKind?: string;
    professions: ProfessionBag;
    worldHour?: number;
  }): HarvestSwingResult {
    const tool = toolFamilyFromItem(
      opts.toolItemId,
      opts.toolModel,
      opts.toolKind,
    );
    const query: ToolSwingQuery = {
      origin: opts.origin,
      direction: opts.direction,
      reach: opts.reach ?? 4.5,
      arcDot: opts.arcDot ?? 0.42,
      toolFamily: tool,
    };
    const hit = resolveToolHit(query, this.candidatesForHit());
    if (!hit) return { hit: false, reason: "miss" };

    const inst = this.instances.get(hit.instanceId);
    const def = inst ? getHarvestDef(inst.defId) : undefined;
    if (!inst || !def) return { hit: false, reason: "missing" };

    if (def.timeRestriction && opts.worldHour != null) {
      const { start, end } = def.timeRestriction;
      const h = opts.worldHour;
      const ok =
        start < end ? h >= start && h < end : h >= start || h < end;
      if (!ok) return { hit: false, reason: "time_gate", instanceId: inst.instanceId, defId: def.id };
    }

    if (!canUseProfession(opts.professions, def.profession, def.skillLevel)) {
      return {
        hit: false,
        reason: "skill_gate",
        instanceId: inst.instanceId,
        defId: def.id,
        locationId: inst.locationId,
      };
    }

    if (!toolMatchesDef(tool, def) && def.requiredTool !== "hand") {
      return {
        hit: false,
        reason: "wrong_tool",
        instanceId: inst.instanceId,
        defId: def.id,
      };
    }

    const prof = getProfession(opts.professions, def.profession);
    const mult = rewardMultiplier(prof.level, def.skillLevel);
    if (mult <= 0) {
      return { hit: false, reason: "skill_gate", instanceId: inst.instanceId };
    }

    let dmg = baseSwingDamage(tool, def);
    dmg = Math.round(dmg * (0.85 + hit.alignment * 0.35));
    // Profession over-level: slight damage bonus
    dmg = Math.round(dmg * (1 + Math.min(0.4, (prof.level - def.skillLevel) * 0.02)));

    inst.health = Math.max(0, inst.health - dmg);
    inst.state = inst.health <= 0 ? "broken" : "damaged";

    const willBreak = inst.health <= 0;
    let loot: HarvestLootStack[] = [];
    let professions = opts.professions;
    let professionXp = 0;
    let levelsGained = 0;

    if (willBreak) {
      if (def.persistent) {
        // fishing-style: cooldown only
        inst.health = def.maxHealth;
        inst.state = "respawning";
        inst.respawnIn = def.respawnSec;
        inst.regrow = 0;
      } else {
        inst.state = "broken";
        inst.respawnIn = def.respawnSec;
        inst.regrow = 0;
      }
      loot = rollDrops(
        def.drops,
        mult,
        bonusDropChance(prof.level, def.skillLevel),
        this.rand,
      );
      professionXp = Math.round(def.experience * mult);
      const g = grantProfessionXp(opts.professions, def.profession, professionXp);
      professions = g.bag;
      levelsGained = g.levelsGained;
      if (def.remainderSlug && def.remainderSlug !== def.slug) {
        const rem = getHarvestDef(def.remainderSlug);
        if (rem) {
          const surfaceY = inst.pos.y + (KIND_BURY_M[def.kind] ?? 0);
          const y =
            worldYForHarvestKind(rem.kind, surfaceY, surfaceY - 10) ?? surfaceY;
          this.spawnFromDef(rem, { ...inst.pos, y }, {
            yaw: inst.yaw,
            scale: def.remainderScale ?? 0.42,
            worldSeed: inst.worldSeed,
          });
        }
      }
    }

    const hitIndex = Math.max(0, def.maxHealth - inst.health);
    const anim = intentForHit(def, hit, {
      remainingHealth: inst.health,
      maxHealth: def.maxHealth,
      willBreak,
      instanceId: inst.instanceId,
      locationId: inst.locationId,
      hitIndex,
    });

    return {
      hit: true,
      instanceId: inst.instanceId,
      defId: def.id,
      locationId: inst.locationId,
      damage: dmg,
      healthAfter: inst.health,
      broken: willBreak,
      loot,
      professionXp,
      professionId: def.profession,
      levelsGained,
      professions,
      anim,
    };
  }

  /** Map a mined voxel type into a virtual harvest resolve (drops + XP). */
  resolveBlockMine(
    blockType: string,
    professions: ProfessionBag,
    toolItemId: string,
    toolModel?: string,
  ): HarvestSwingResult {
    const slug = BLOCK_TO_HARVEST[blockType];
    if (!slug) return { hit: false, reason: "not_harvest_block" };
    const def = getHarvestDef(slug);
    if (!def) return { hit: false, reason: "missing_def" };
    const tool = toolFamilyFromItem(toolItemId, toolModel);
    if (!toolMatchesDef(tool, def) && def.requiredTool !== "hand" && def.requiredTool !== "any") {
      // still allow block break but no profession bonus
    }
    const prof = getProfession(professions, def.profession);
    const mult = Math.max(0.5, rewardMultiplier(Math.max(prof.level, def.skillLevel), def.skillLevel) || 0.75);
    const loot = rollDrops(def.drops, mult, bonusDropChance(prof.level, def.skillLevel), this.rand);
    const professionXp = Math.round(def.experience * 0.65 * mult);
    const g = grantProfessionXp(professions, def.profession, professionXp);
    return {
      hit: true,
      defId: def.id,
      broken: true,
      loot,
      professionXp,
      professionId: def.profession,
      levelsGained: g.levelsGained,
      professions: g.bag,
      damage: def.maxHealth,
      healthAfter: 0,
    };
  }

  /**
   * Tick respawn / regrow / wash-up / animal timers.
   * Returns events for VFX / mesh restore.
   */
  update(dt: number, opts?: { worldSeed?: number; enableWashUp?: boolean }): {
    regrown: string[];
    respawned: string[];
    scrapSpawned: string[];
    intents: { instanceId: string; anim: HarvestAnimIntent }[];
  } {
    const regrown: string[] = [];
    const respawned: string[] = [];
    const scrapSpawned: string[] = [];
    const intents: { instanceId: string; anim: HarvestAnimIntent }[] = [];

    for (const inst of this.instances.values()) {
      const def = getHarvestDef(inst.defId);
      if (!def) continue;

      if (inst.state === "broken" || inst.state === "respawning") {
        inst.respawnIn -= dt;
        if (inst.respawnIn <= 0) {
          if (def.regrowStages && def.regrowStages.length > 0 && !def.persistent) {
            inst.state = "regrowing";
            inst.regrow = 0;
            inst.health = 1;
            intents.push({
              instanceId: inst.instanceId,
              anim: intentForRegrow(def, 0),
            });
          } else {
            inst.state = "alive";
            inst.health = def.maxHealth;
            inst.regrow = 1;
            respawned.push(inst.instanceId);
            intents.push({
              instanceId: inst.instanceId,
              anim: intentForIdle(def),
            });
          }
        }
      } else if (inst.state === "regrowing") {
        // full regrow over 25% of respawn time
        // Stages map to leaf canopy (plant_generation_only_leaves) + moss on rocks
        const growT = Math.max(8, def.respawnSec * 0.25);
        const prev = inst.regrow;
        inst.regrow = Math.min(1, inst.regrow + dt / growT);
        inst.health = Math.max(1, Math.round(def.maxHealth * inst.regrow));
        // Emit regrow intent when crossing defined stages (leaf spawn bands)
        if (def.regrowStages?.length) {
          for (const stage of def.regrowStages) {
            if (prev < stage && inst.regrow >= stage && stage < 0.999) {
              intents.push({
                instanceId: inst.instanceId,
                anim: intentForRegrow(def, stage),
              });
            }
          }
        }
        if (inst.regrow >= 0.999) {
          inst.state = "alive";
          inst.health = def.maxHealth;
          inst.regrow = 1;
          regrown.push(inst.instanceId);
          intents.push({
            instanceId: inst.instanceId,
            anim: intentForIdle(def),
          });
        }
      }
    }

    // Wash-up scrap every ~3 minutes
    if (opts?.enableWashUp !== false) {
      this.scrapTimer += dt;
      if (this.scrapTimer >= 180) {
        this.scrapTimer = 0;
        const spawned = this.spawnWashUp(opts?.worldSeed ?? 1, 22, 2);
        for (const s of spawned) scrapSpawned.push(s.instanceId);
      }
    }

    // Animal soft-respawn if count low
    this.animalTimer += dt;
    if (this.animalTimer >= 120) {
      this.animalTimer = 0;
      const boars = this.alive().filter((i) => i.defId.includes("wild_boar") || getHarvestDef(i.defId)?.slug === "wild_boar");
      const def = getHarvestDef("wild_boar");
      if (def && boars.length < 2) {
        const inst = this.spawnFromDef(
          def,
          {
            x: (this.rand() - 0.5) * 30,
            y: 0,
            z: (this.rand() - 0.5) * 30,
          },
          { worldSeed: opts?.worldSeed, instanceId: newAnimalId() },
        );
        respawned.push(inst.instanceId);
      }
    }

    return { regrown, respawned, scrapSpawned, intents };
  }

  toSnapshot(): HarvestWorldSnapshot {
    return {
      version: 1,
      instances: this.all().map((i) => ({ ...i, pos: { ...i.pos } })),
      scrapTimer: this.scrapTimer,
      animalTimer: this.animalTimer,
    };
  }

  loadSnapshot(snap: HarvestWorldSnapshot | null | undefined): void {
    this.clear();
    if (!snap || snap.version !== 1) return;
    this.scrapTimer = snap.scrapTimer ?? 0;
    this.animalTimer = snap.animalTimer ?? 0;
    for (const raw of snap.instances ?? []) {
      if (!raw?.instanceId || !raw.defId) continue;
      this.instances.set(raw.instanceId, {
        instanceId: raw.instanceId,
        locationId: raw.locationId || locationIdForCell(0, raw.pos?.x ?? 0, raw.pos?.y ?? 0, raw.pos?.z ?? 0),
        defId: raw.defId.startsWith("hrvd_") ? raw.defId : definitionId(raw.defId),
        pos: {
          x: Number(raw.pos?.x) || 0,
          y: Number(raw.pos?.y) || 0,
          z: Number(raw.pos?.z) || 0,
        },
        yaw: Number(raw.yaw) || 0,
        scale: Number(raw.scale) || 1,
        health: Number(raw.health) || 1,
        state: raw.state || "alive",
        respawnIn: Number(raw.respawnIn) || 0,
        regrow: Number(raw.regrow) || 1,
        worldSeed: raw.worldSeed,
      });
    }
  }
}

/** Singleton convenience for play session (tests can `new HarvestWorld`). */
let _session: HarvestWorld | null = null;
export function getHarvestSession(): HarvestWorld {
  if (!_session) _session = new HarvestWorld();
  return _session;
}
export function resetHarvestSession(): void {
  _session = null;
}
