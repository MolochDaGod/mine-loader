import * as THREE from "three";
import type { EffectTrigger } from "@workspace/items";
import { ChunkWorld } from "../core/ChunkWorld";
import { EffectsSystem } from "../effects/EffectsSystem";
import { ItemEffects } from "../effects/ItemEffects";
import type { Hittable } from "../creatures/CreatureSystem";
import { indexHittables } from "../ai/convexColliders";
import type { AnimationSystem, AnimatedCharacter, AttachTransform } from "../animation/AnimationSystem";
import { LimbHitProxies } from "../animation/LimbHitProxies";
import { requireModelUrl, type EquipModelName } from "../assets/modelCatalog";
import type { MeleeProfile } from "./MeleeSystem";
import {
  type CombatStats,
  type DamageInstance,
  type DamageOutcome,
  type DamageType,
  basicInstance,
  defaultCombatStats,
  resolveDamage,
} from "./stats";

// ---------------------------------------------------------------------------
// Combat system — spawnable targets, hitscan shooting, and the effects that go
// with them. Kept separate from the engine loop and the effects internals so a
// new weapon/target type can be added here without touching player physics or
// rendering. Weapons are described by data (fire rate, damage, tracer color),
// leaving clean seams for future weapon mods or a third-person variant.
// ---------------------------------------------------------------------------

interface Target {
  mesh: THREE.Mesh; // visible fallback + raycast hit-proxy
  base: THREE.Vector3;
  hp: number;
  /** Full combat-stat sheet (health + a little armour) so targets exercise the
   *  same block/armour/crit resolution as creatures. `hp` mirrors stats.health
   *  for the existing readers. */
  stats: CombatStats;
  phase: number;
  anim?: AnimatedCharacter; // skinned model, when an AnimationSystem is present
  limbs?: LimbHitProxies; // secondary arm/weapon hit-proxies tracking the live pose
  proxyHidden?: boolean; // capsule material hidden once the model shows
  dying?: number; // seconds left in the death animation before removal
}

// Skinned humanoid target from the Cube World pack (idle + death clips). The
// rig faces +Z (verified from its skeleton) — the same forward axis the engine
// uses — so no yaw correction is needed; the stationary target just plays idle.
// Resolved through the catalog (fail-loud) rather than hardcoding the file path,
// so a missing/renamed asset throws a clear error instead of degrading silently.
const TARGET_MODEL_URL = requireModelUrl("creature-cube-world-zombie");
const TARGET_HEIGHT = 1.9; // voxels — fit to the capsule (0.45 r + 1.0 body) so
// the visible model matches the invisible raycast hit-proxy; ~human height.
const TARGET_DEATH_HOLD = 1.1;

export interface WeaponDef {
  name: string;
  /** Minimum ms between shots. */
  cooldownMs: number;
  range: number;
  damage: number;
  tracerColor: number;
  impactColor: number;
  muzzleColor: number;
  // --- Optional FPS fields (omitted = sensible defaults; DEFAULT_WEAPON valid) ---
  /** Rounds per magazine. */
  magazine?: number;
  /** Spare rounds carried (not in the magazine). */
  reserve?: number;
  /** Reload duration in ms. */
  reloadMs?: number;
  /** Rays per trigger pull (>1 = shotgun spread). */
  pellets?: number;
  /** Hip-fire cone half-angle in degrees. */
  spreadDeg?: number;
  /** Spread multiplier while aiming down sights (default 0.3). */
  adsSpreadMul?: number;
  /** Extra cone half-angle (degrees) added while moving. */
  moveSpreadDeg?: number;
  /** Upward camera kick per shot, radians. */
  recoilPitch?: number;
  /** Random horizontal camera kick per shot, radians. */
  recoilYaw?: number;
  /** Recoil recovery rate (exponential decay constant per second); omit for the
   *  engine default. Heavier guns settle slower (lower value). */
  recoilRecover?: number;
  /** Hold-to-fire (true) vs semi-auto (false). */
  automatic?: boolean;
  /** Camera FOV while aiming (lower = zoom); omit = no zoom. */
  adsFov?: number;
  // --- Optional combat-stat fields (omitted = no crit / single-target) ---------
  /** Crit chance for this weapon, 0..1 (added to the attacker's own crit). */
  crit?: number;
  /** Crit damage multiplier (>= 1); defaults to the attacker's `critMult`. */
  critMult?: number;
  /** Splash radius in voxels; >0 makes the shot explode and splash nearby foes. */
  area?: number;
  /** Damage type carried by the shot (default "physical"). */
  damageType?: DamageType;
  // --- Optional equip + melee fields ----------------------------------------
  /** Which GLB to show in-hand (lazy-loaded equip model). Omit = fall back to
   *  the toon-shooter gun keyed by name. */
  model?: EquipModelName;
  /** Per-weapon color used for this weapon's combat effects (the swing slash
   *  arc, and the melee impact). Omit = use impactColor. The in-hand model is
   *  left its natural voxel colors (no shared-material tint). */
  tintHex?: number;
  /** Per-weapon grip transform on the hand bone (melee weapons are held very
   *  differently from guns). Omit = the default gun grip. */
  attach?: AttachTransform;
  /** Melee profile. Present marks this a MELEE weapon (swung in an arc, no
   *  hitscan); absent = a ranged/hitscan weapon. */
  melee?: MeleeProfile;
  /** Declarative effect triggers (data-driven VFX): which named effect fires on
   *  fire/shot/impact/melee. Derived from the weapon's colors in `weapons.ts`
   *  and spawned via the bounded ItemEffects processor — so combat names no
   *  effects inline. Omit = no weapon-driven VFX (universal hit feedback still
   *  fires from CombatSystem's own constants). */
  triggers?: EffectTrigger[];
}

export const DEFAULT_WEAPON: WeaponDef = {
  name: "Blaster",
  cooldownMs: 110,
  range: 200,
  damage: 1,
  tracerColor: 0xfff1a8,
  impactColor: 0xffd27a,
  muzzleColor: 0xffe08a,
  triggers: [
    { event: "onFire", effect: "muzzle", color: 0xffe08a },
    { event: "onShot", effect: "tracer", color: 0xfff1a8 },
    { event: "onImpact", effect: "impact", color: 0xffd27a },
  ],
};

// Universal combat-feedback effects (NOT weapon-specific). Kept as data so even
// these spawn through the one bounded ItemEffects processor rather than as
// inline string literals. Colors/text are supplied per-hit via the context.
/** Floating damage number + hit spark (color/text/crit from context). */
const HIT_FEEDBACK: EffectTrigger[] = [
  { event: "onHit", effect: "popup" },
  { event: "onHit", effect: "hit" },
];
/** Extra gold shockwave on a critical hit. */
const CRIT_FEEDBACK: EffectTrigger[] = [
  { event: "onHit", effect: "explode", color: 0xffd23a, scale: 1 },
];
/** The brighter burst that punctuates a kill. */
const KILL_FEEDBACK: EffectTrigger[] = [
  { event: "onHit", effect: "impact", color: 0xff5b7a, count: 22 },
];
/** The melee swing slash arc (color/scale from context so it tracks the weapon
 *  tint + reach the Engine passes in). */
const MELEE_FEEDBACK: EffectTrigger[] = [{ event: "onMelee", effect: "swing" }];
/** The area-splash shockwave (color/scale from context). */
const SPLASH_FEEDBACK: EffectTrigger[] = [{ event: "onImpact", effect: "explode" }];

export interface ShotResult {
  fired: boolean;
  hit: boolean;
  killed: boolean;
}

/** A world-geometry raycast (provided by the physics layer). Returns the
 *  distance along the ray and the hit point, or null when nothing was hit. */
export type WorldRay = (
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDistance: number,
) => { distance: number; point: THREE.Vector3 } | null;

export class CombatSystem {
  readonly group = new THREE.Group();
  private targets: Target[] = [];
  private raycaster = new THREE.Raycaster();
  private lastShot = 0;
  /** The shooter's offensive stats (attack bonus + crit), layered on top of the
   *  active weapon. Defaults to neutral; the engine can feed RPG/derived stats
   *  via setAttacker() WITHOUT this module importing Engine. */
  private attacker: CombatStats = defaultCombatStats({ maxHealth: 1, health: 1 });
  /** Scratch vectors reused per shot (no per-frame allocation in splash). */
  private readonly _wp = new THREE.Vector3();
  /** The single bounded trigger processor that maps weapon/feedback triggers to
   *  effect spawns. Injected by the Engine (composition root) so every spawn in
   *  the game flows through one layer; defaults to one wrapping `effects` for
   *  standalone construction (tests). */
  private readonly itemEffects: ItemEffects;

  constructor(
    scene: THREE.Scene,
    private effects: EffectsSystem,
    private weapon: WeaponDef = DEFAULT_WEAPON,
    private animation?: AnimationSystem,
    itemEffects?: ItemEffects,
  ) {
    this.group.name = "targets";
    scene.add(this.group);
    this.itemEffects = itemEffects ?? new ItemEffects(effects);
  }

  get count(): number {
    return this.targets.length;
  }

  spawnTarget(x: number, y: number, z: number): void {
    const geo = new THREE.CapsuleGeometry(0.45, 1.0, 6, 12);
    const mat = new THREE.MeshStandardMaterial({
      color: "#ff3b6b",
      emissive: "#5a0d22",
      roughness: 0.5,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    const base = new THREE.Vector3(x + 0.5, y + 1.2, z + 0.5);
    mesh.position.copy(base);
    this.group.add(mesh);
    const t: Target = {
      mesh,
      base,
      hp: 3,
      // A modest armour layer so target dummies visibly exercise mitigation
      // (numbers are reduced and the armour pool drains before health does).
      stats: defaultCombatStats({
        maxHealth: 3,
        health: 3,
        armourHealth: 4,
        armourToughness: 0.3,
      }),
      phase: Math.random() * 6.28,
    };
    if (this.animation) {
      // Skinned model stands in for the capsule (which becomes an invisible but
      // still-raycastable hit-proxy once the model loads — see update()).
      t.anim = this.animation.create({ url: TARGET_MODEL_URL, fitHeight: TARGET_HEIGHT });
      this.group.add(t.anim.group);
      t.anim.play("idle");
    }
    this.targets.push(t);
  }

  /**
   * Hitscan fire from the camera. Returns what happened (for score/ammo).
   *
   * Targets and creatures (dynamic meshes) are tested with a Three raycaster,
   * while world geometry is queried through the physics raycast (`worldRay`)
   * when available — so collision matches the Rapier world rather than the
   * render meshes. The nearer of the two wins. Without a physics ray (before
   * physics finishes booting) it falls back to raycasting the chunk meshes.
   * `extra` lets other subsystems (e.g. creatures) be shot without this system
   * depending on them — each provides its own raycast object + hit handler.
   */
  /** Swap the active weapon (data-driven; see `weapons.ts`). The fire-cadence
   *  gate is reset so the new weapon can fire immediately on switch instead of
   *  inheriting the previous (possibly slower) weapon's cooldown. */
  setWeapon(def: WeaponDef): void {
    this.weapon = def;
    this.lastShot = 0;
  }

  get activeWeapon(): WeaponDef {
    return this.weapon;
  }

  /** Feed the shooter's offensive stats (e.g. an RPG attack/crit bonus derived
   *  from level + equipment). Merged into the per-shot damage on top of the
   *  weapon's own values. Bounded by defaultCombatStats/clampStats. */
  setAttacker(partial: Partial<CombatStats>): void {
    this.attacker = defaultCombatStats({
      ...this.attacker,
      maxHealth: 1,
      health: 1,
      ...partial,
    });
  }

  /** Build the DamageInstance for one shot: weapon base damage + the attacker's
   *  attack bonus, with a single crit roll (weapon crit + attacker crit). */
  private buildInstance(mul = 1): DamageInstance {
    const w = this.weapon;
    const critChance = Math.min(1, Math.max(0, (w.crit ?? 0) + this.attacker.attackCrit));
    const crit = Math.random() < critChance;
    const critMult = Math.max(1, w.critMult ?? this.attacker.critMult);
    const base = Math.max(0, (w.damage + this.attacker.attackDamage) * Math.max(0, mul));
    return {
      amount: crit ? base * critMult : base,
      type: w.damageType ?? "physical",
      crit,
      area: Math.max(0, w.area ?? this.attacker.attackArea),
      source: w.name,
    };
  }

  shoot(
    camera: THREE.Camera,
    world: ChunkWorld,
    extra: Hittable[] = [],
    worldRay?: WorldRay,
    opts?: { spreadRad?: number; muzzle?: THREE.Vector3; origin?: THREE.Vector3 },
  ): ShotResult {
    const now = performance.now();
    if (now - this.lastShot < this.weapon.cooldownMs) {
      return { fired: false, hit: false, killed: false };
    }
    this.lastShot = now;

    // Ray ORIGIN is the camera in first-person (== the eye), but callers can
    // override it (third-person fires from the player's eye-line, not the boom
    // camera floating behind the avatar, so you can't peek/shoot around corners).
    // Direction always follows camera-forward so the crosshair stays truthful.
    const origin = opts?.origin?.clone() ?? camera.getWorldPosition(new THREE.Vector3());
    const base = camera.getWorldDirection(new THREE.Vector3());
    const pellets = Math.max(1, this.weapon.pellets ?? 1);
    const spread = Math.max(0, opts?.spreadRad ?? 0);
    // Visual bullet origin: the gun's muzzle tip (from the first-person
    // viewmodel) when supplied, else a point ahead of the camera. Hitscan rays
    // still START at the camera below so aim stays crosshair-accurate; only the
    // flash + tracers leave the muzzle, so bullets visibly exit the barrel.
    const muzzle =
      opts?.muzzle?.clone() ?? origin.clone().add(base.clone().multiplyScalar(0.6));

    // One muzzle flash for the shot, then one ray (and tracer) per pellet. A
    // single pellet with no spread fires perfectly straight (pistol/sniper).
    this.itemEffects.fire(this.weapon.triggers, "onFire", { position: muzzle.clone() });

    let hit = false;
    let killed = false;
    for (let i = 0; i < pellets; i++) {
      const dir = pellets > 1 || spread > 0 ? this.perturb(base, spread) : base.clone();
      const r = this.fireRay(origin, dir, world, extra, worldRay);
      if (r.hit) hit = true;
      if (r.killed) killed = true;
      this.itemEffects.fire(this.weapon.triggers, "onShot", { from: muzzle.clone(), to: r.end });
    }

    return { fired: true, hit, killed };
  }

  /** One hitscan ray: nearest of entity vs world wins; applies damage/effects.
   *  Returns whether it hit / killed and the tracer end-point. */
  private fireRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    world: ChunkWorld,
    extra: Hittable[],
    worldRay?: WorldRay,
  ): { hit: boolean; killed: boolean; end: THREE.Vector3 } {
    this.raycaster.set(origin, dir);
    this.raycaster.far = this.weapon.range;

    // O(1) uuid -> hittable map for this shot: every hittable object carries a
    // stable THREE uuid, so resolving "which hittable did this ray strike?"
    // becomes a map lookup instead of a linear scan. Additive — owner-based AoE
    // dedupe and limb proxies are untouched.
    const byUuid = indexHittables(extra);

    // Nearest entity hit — targets (torso + limb proxies) plus any extra
    // hittables (creatures).
    const entityObjs: THREE.Object3D[] = [];
    for (const t of this.targets) {
      entityObjs.push(t.mesh);
      if (t.limbs) for (const m of t.limbs.meshes) entityObjs.push(m);
    }
    for (const h of extra) entityObjs.push(h.object);
    const entityHits = this.raycaster.intersectObjects(entityObjs, false);
    const entityDist = entityHits.length ? entityHits[0].distance : Infinity;

    // Nearest world hit (physics raycast, or chunk-mesh fallback).
    let worldDist = Infinity;
    let worldPoint: THREE.Vector3 | null = null;
    if (worldRay) {
      const wr = worldRay(origin, dir, this.weapon.range);
      if (wr) {
        worldDist = wr.distance;
        worldPoint = wr.point;
      }
    } else {
      const wHits = this.raycaster.intersectObjects(world.pickables, false);
      if (wHits.length) {
        worldDist = wHits[0].distance;
        worldPoint = wHits[0].point.clone();
      }
    }

    // One DamageInstance per pellet (each pellet rolls its own crit).
    const instance = this.buildInstance();
    let end = origin.clone().add(dir.clone().multiplyScalar(this.weapon.range * 0.6));
    let hit = false;
    let killed = false;

    if (entityHits.length && entityDist <= worldDist) {
      // A target/creature is the closest thing in the line of fire.
      hit = true;
      const point = entityHits[0].point.clone();
      end = point;
      const obj = entityHits[0].object;
      const t = this.targets.find((tg) => tg.mesh === obj || (tg.limbs?.has(obj) ?? false));
      const ext = t ? undefined : byUuid.get(obj.uuid);
      if (t) {
        if (t.dying === undefined) {
          const outcome = resolveDamage(t.stats, instance);
          t.hp = t.stats.health; // keep the legacy field mirrored
          this.spawnHitEffects(point, outcome);
          if (outcome.lethal) {
            this.killTarget(t);
            this.itemEffects.fire(KILL_FEEDBACK, "onHit", { position: point.clone() });
            killed = true;
          }
          this.applySplash(point, instance, extra, obj, byUuid);
        }
      } else if (ext) {
        const outcome = ext.onHit(point, entityHits[0].instanceId, instance);
        if (outcome) {
          this.spawnHitEffects(point, outcome);
          killed = outcome.lethal;
          this.applySplash(point, instance, extra, obj, byUuid);
        }
      } else {
        this.itemEffects.fire(this.weapon.triggers, "onImpact", { position: point.clone() });
      }
    } else if (worldPoint) {
      hit = true;
      end = worldPoint.clone();
      this.itemEffects.fire(this.weapon.triggers, "onImpact", { position: worldPoint.clone() });
      // A splash shot that hits terrain still explodes (and splashes nearby foes).
      if (instance.area > 0) {
        this.applySplash(worldPoint, instance, extra, null);
      }
    }

    return { hit, killed, end };
  }

  /**
   * Perform one MELEE strike: a horizontal arc sweep in front of the attacker.
   * Every target/creature within `reach` voxels AND within `arcRad` of the
   * forward direction (and within a vertical band of `reach`) takes damage,
   * reusing the same DamageInstance + hit-effect path as hitscan. A swing slash
   * VFX is spawned at arm's length. Simple targets are knocked back a little
   * (creatures expose no push API, so they aren't displaced). Instanced flock
   * meshes are skipped (no per-instance position for an arc test). Returns the
   * hit/killed aggregate. `damageMul` scales the weapon's base damage for the
   * current combo step. Called by the Engine on a MeleeSystem strike event.
   */
  meleeStrike(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    extra: Hittable[],
    opts: {
      reach: number;
      arcRad: number;
      damageMul: number;
      knockback?: number;
      color?: number;
      /** Swing direction — orients the slash-trail VFX so the attack reads. */
      dir?: string;
    },
  ): { hit: boolean; killed: boolean } {
    const reach = Math.max(0.1, opts.reach);
    const color = opts.color ?? this.weapon.tintHex ?? this.weapon.impactColor;
    const knock = Math.max(0, opts.knockback ?? 0);

    const fwd = new THREE.Vector3(forward.x, 0, forward.z);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1);
    fwd.normalize();

    // Swing slash arc at arm's length in front of the attacker, oriented along
    // the swing direction so left/right/overhead/thrust attacks read distinctly.
    this.itemEffects.fire(MELEE_FEEDBACK, "onMelee", {
      position: origin.clone().add(fwd.clone().multiplyScalar(reach * 0.6)),
      color,
      scale: reach,
      dir: opts.dir,
      yaw: Math.atan2(fwd.x, fwd.z),
    });

    const reach2 = reach * reach;
    const cosArc = Math.cos(THREE.MathUtils.clamp(opts.arcRad, 0, Math.PI));
    const horiz = new THREE.Vector3();
    let hit = false;
    let killed = false;
    const seen = new Set<unknown>();

    const inArc = (worldPos: THREE.Vector3): boolean => {
      const d = worldPos.clone().sub(origin);
      if (Math.abs(d.y) > reach) return false;
      horiz.set(d.x, 0, d.z);
      if (horiz.lengthSq() > reach2) return false;
      if (horiz.lengthSq() < 1e-6) return true; // on top of the attacker
      return horiz.normalize().dot(fwd) >= cosArc;
    };

    // Target dummies.
    for (const t of [...this.targets]) {
      if (t.dying !== undefined) continue;
      if (!inArc(t.base)) continue;
      const outcome = resolveDamage(t.stats, this.buildInstance(opts.damageMul));
      t.hp = t.stats.health;
      const point = t.base.clone();
      this.spawnHitEffects(point, outcome);
      hit = true;
      if (knock > 0) {
        const push = t.base.clone().sub(origin);
        push.y = 0;
        if (push.lengthSq() > 1e-6) t.base.add(push.normalize().multiplyScalar(knock * 0.1));
      }
      if (outcome.lethal) {
        this.killTarget(t);
        this.itemEffects.fire(KILL_FEEDBACK, "onHit", { position: point.clone() });
        killed = true;
      }
    }

    // Creatures / extra hittables — dedupe by owner; skip instanced flocks.
    for (const h of extra) {
      if ((h.object as THREE.InstancedMesh).isInstancedMesh) continue;
      const owner = h.owner ?? h.object;
      if (seen.has(owner)) continue;
      h.object.getWorldPosition(this._wp);
      if (!inArc(this._wp)) continue;
      seen.add(owner);
      const outcome = h.onHit(this._wp.clone(), undefined, this.buildInstance(opts.damageMul));
      if (outcome) {
        this.spawnHitEffects(this._wp.clone(), outcome);
        hit = true;
        if (outcome.lethal) killed = true;
      }
    }

    return { hit, killed };
  }

  /** Spawn the standard "you hit something" feedback from a resolved outcome: a
   *  floating damage number, a hit spark, and a small crit shockwave. Fully
   *  blocked hits show a greyed "0". */
  private spawnHitEffects(point: THREE.Vector3, outcome: DamageOutcome): void {
    const color = outcome.crit ? 0xffd23a : outcome.final > 0 ? 0xffffff : 0x9aa0a6;
    this.itemEffects.fire(HIT_FEEDBACK, "onHit", {
      position: point.clone(),
      text: String(Math.round(outcome.final)),
      color,
      crit: outcome.crit,
    });
    if (outcome.crit) {
      this.itemEffects.fire(CRIT_FEEDBACK, "onHit", { position: point.clone() });
    }
  }

  /** Apply area splash from a shot: half-damage to every non-instanced hittable
   *  within `instance.area` of the impact (excluding the directly-hit object),
   *  plus an expanding shockwave ring scaled to the radius. No-op for
   *  single-target shots (`area <= 0`). Instanced flock meshes are skipped (they
   *  need a per-instance id we don't have for a splash). */
  private applySplash(
    point: THREE.Vector3,
    instance: DamageInstance,
    extra: Hittable[],
    hitObj: THREE.Object3D | null,
    byUuid?: Map<string, Hittable>,
  ): void {
    if (instance.area <= 0) return;
    const r = instance.area;
    const r2 = r * r;
    // Splash carries half the damage, never crits, same type, no further area.
    const splash = basicInstance(instance.amount * 0.5, { type: instance.type });
    // Dedupe by entity identity: one creature exposes several hittables (body +
    // limb proxies), so without this a single blast hits it once per proxy. The
    // directly-hit entity is seeded in so it never takes splash on top of the
    // full hit it already absorbed.
    const seen = new Set<unknown>();
    if (hitObj) {
      const direct = byUuid?.get(hitObj.uuid) ?? extra.find((h) => h.object === hitObj);
      seen.add(direct ? (direct.owner ?? direct.object) : hitObj);
    }
    for (const h of extra) {
      if ((h.object as THREE.InstancedMesh).isInstancedMesh) continue;
      const owner = h.owner ?? h.object;
      if (seen.has(owner)) continue;
      h.object.getWorldPosition(this._wp);
      if (this._wp.distanceToSquared(point) > r2) continue;
      seen.add(owner);
      const outcome = h.onHit(this._wp.clone(), undefined, splash);
      if (outcome) this.spawnHitEffects(this._wp.clone(), outcome);
    }
    this.itemEffects.fire(SPLASH_FEEDBACK, "onImpact", {
      position: point.clone(),
      color: this.weapon.impactColor,
      scale: r,
    });
  }

  /**
   * Apply a skill-bar cast's impact at a world point: FULL damage to every
   * target dummy and non-instanced hittable within the AoE radius (single-point
   * casts use a small direct radius so a bolt landing on a foe still connects).
   * Damage is weapon-deployed: the caller passes the cast-time total (skill
   * base + its weapon bonus, snapshotted when the cast FIRED so switching
   * weapons mid-flight can't retune a lob) and this layers the attacker's
   * offensive stats on top. Dedupe is by entity `owner` (one creature exposes several
   * hittables); instanced flock meshes are skipped (no per-instance id for an
   * area test). Spawns the shared shockwave/hit feedback through the same
   * ItemEffects path as gunfire. Returns the hit/killed aggregate for scoring.
   */
  skillImpact(
    point: THREE.Vector3,
    opts: { damage: number; aoe: number; color?: number; type?: DamageType; source?: string },
    extra: Hittable[],
  ): { hit: boolean; killed: boolean } {
    // Single-target bolts still need a touch of radius: the VFX lands at the
    // aim point, which sits ON the surface of whatever was aimed at.
    const r = Math.max(1.2, opts.aoe);
    const r2 = r * r;
    const amount = opts.damage + this.attacker.attackDamage;
    if (amount <= 0) return { hit: false, killed: false };
    const instance = basicInstance(amount, {
      type: opts.type ?? "arcane",
      source: opts.source,
    });
    let hit = false;
    let killed = false;

    // Target dummies.
    for (const t of [...this.targets]) {
      if (t.dying !== undefined) continue;
      if (t.base.distanceToSquared(point) > r2) continue;
      const outcome = resolveDamage(t.stats, instance);
      t.hp = t.stats.health;
      const at = t.base.clone();
      this.spawnHitEffects(at, outcome);
      hit = true;
      if (outcome.lethal) {
        this.killTarget(t);
        this.itemEffects.fire(KILL_FEEDBACK, "onHit", { position: at.clone() });
        killed = true;
      }
    }

    // Creatures / NPCs — dedupe by owner; skip instanced flocks.
    const seen = new Set<unknown>();
    for (const h of extra) {
      if ((h.object as THREE.InstancedMesh).isInstancedMesh) continue;
      const owner = h.owner ?? h.object;
      if (seen.has(owner)) continue;
      h.object.getWorldPosition(this._wp);
      if (this._wp.distanceToSquared(point) > r2) continue;
      seen.add(owner);
      const outcome = h.onHit(this._wp.clone(), undefined, instance);
      if (outcome) {
        this.spawnHitEffects(this._wp.clone(), outcome);
        hit = true;
        if (outcome.lethal) killed = true;
      }
    }

    // AoE casts read as an explosion; point casts keep just the hit feedback.
    if (opts.aoe > 0) {
      this.itemEffects.fire(SPLASH_FEEDBACK, "onImpact", {
        position: point.clone(),
        color: opts.color ?? this.weapon.impactColor,
        scale: opts.aoe,
      });
    }
    return { hit, killed };
  }

  /** Perturb a unit direction within a cone of `spreadRad` half-angle, sampled
   *  uniformly over the cone's solid angle (sqrt for even area distribution). */
  private perturb(dir: THREE.Vector3, spreadRad: number): THREE.Vector3 {
    if (spreadRad <= 0) return dir.clone();
    const w = dir.clone().normalize();
    const theta = spreadRad * Math.sqrt(Math.random());
    const phi = Math.random() * Math.PI * 2;
    // Build an orthonormal basis around w.
    const ref = Math.abs(w.x) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const t1 = new THREE.Vector3().crossVectors(w, ref).normalize();
    const t2 = new THREE.Vector3().crossVectors(w, t1);
    return w
      .multiplyScalar(Math.cos(theta))
      .add(t1.multiplyScalar(Math.sin(theta) * Math.cos(phi)))
      .add(t2.multiplyScalar(Math.sin(theta) * Math.sin(phi)))
      .normalize();
  }

  /** Begin a target's death: play the die clip (if any) then remove it after a
   *  hold; otherwise remove immediately. The capsule proxy hides at once so it
   *  can't be shot again mid-death. */
  private killTarget(t: Target): void {
    if (t.anim && t.anim.has("die")) {
      const d = t.anim.play("die", { loop: false, clampWhenFinished: true, fade: 0.12 });
      t.dying = d > 0 ? Math.min(TARGET_DEATH_HOLD, d + 0.2) : TARGET_DEATH_HOLD;
      t.mesh.visible = false; // drop the hit-proxy from raycasts
      t.limbs?.dispose(); // drop the limb proxies too while the death plays out
      return;
    }
    this.removeTarget(t);
  }

  private removeTarget(t: Target): void {
    this.group.remove(t.mesh);
    t.mesh.geometry.dispose();
    (t.mesh.material as THREE.Material).dispose();
    t.limbs?.dispose();
    if (t.anim) this.animation?.remove(t.anim);
    this.targets = this.targets.filter((x) => x !== t);
  }

  /** Idle bob/spin animation for live targets (capsule fallback only); skinned
   *  targets stand and play their idle clip, then play out a death animation. */
  update(dt: number): void {
    for (const t of [...this.targets]) {
      if (t.dying !== undefined) {
        t.dying -= dt;
        if (t.anim) t.anim.group.position.set(t.base.x, t.base.y - 1.2, t.base.z);
        if (t.dying <= 0) this.removeTarget(t);
        continue;
      }
      if (t.anim) {
        // Reveal the model + hide the capsule proxy once it has loaded.
        if (!t.proxyHidden && t.anim.ready) {
          (t.mesh.material as THREE.MeshStandardMaterial).visible = false;
          t.proxyHidden = true;
        }
        // Place feet on the ground (base is at the capsule center, ~1.2 up).
        t.anim.group.position.set(t.base.x, t.base.y - 1.2, t.base.z);
        // Secondary arm/weapon hit-proxies tracking the live animated limbs, so
        // shots landing on an outstretched arm register (no phantom hitbox when
        // tucked). Built once the model is ready; updated to the current pose.
        if (t.anim.ready) {
          if (!t.limbs) t.limbs = new LimbHitProxies(this.group, t.anim);
          t.limbs.ensure();
          t.limbs.update();
        }
        continue;
      }
      t.phase += dt * 2;
      t.mesh.position.y = t.base.y + Math.sin(t.phase) * 0.25;
      t.mesh.rotation.y += dt * 0.8;
    }
  }

  clear(): void {
    for (const t of [...this.targets]) this.removeTarget(t);
    this.targets = [];
  }

  dispose(): void {
    this.clear();
  }
}
