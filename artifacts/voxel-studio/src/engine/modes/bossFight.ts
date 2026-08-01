import * as THREE from "three";
import { type ModeDef, type ModeController } from "./types";
import { type BossDef, totalCores } from "./bosses";

// ---------------------------------------------------------------------------
// Boss Fight — a generic, data-driven boss encounter. One large, multi-phase
// boss is layered on top of the data-driven creature FSM (the boss chases +
// deals contact damage like any aggressive creature; this mode adds the
// boss-only theatrics on top), all parameterised by a `BossDef`:
//   * Phases trigger at evenly-spaced HP thresholds. Each new phase exposes a
//     ring of shootable weak-point "cores" and summons that phase's adds.
//   * Clearing a phase's cores STAGGERS the boss for a big damage chunk — the
//     efficient path to victory (per-shot damage alone is slow).
//   * The boss telegraphs a ground slam (a flash warning at the player's feet),
//     then strikes that area for heavy damage if the player hasn't moved clear.
// Win by breaking the boss; lose if the player falls. New bosses are added by
// registering a `BossDef` in `bosses.ts`, not by editing this file.
// ---------------------------------------------------------------------------

interface BossState {
  phase: number; // highest phase entered (0..phases.length)
  coresSpawned: number;
  nodesPending: boolean; // a phase's cores are out and not yet all cleared
  attackTimer: number;
  telegraph: number; // >0 while a slam is winding up
  slam: THREE.Vector3;
  breathTimer: number; // countdown to the next fire-breath (breath bosses only)
  breathTelegraph: number; // >0 while a breath is winding up
  breathTarget: THREE.Vector3; // locked player position the breath will scorch
}

/** Which phase (1..n) a given HP fraction sits in (n = phase count). */
function phaseFor(frac: number, n: number): number {
  for (let i = 1; i <= n; i++) {
    if (frac > (n - i) / n) return i;
  }
  return n;
}

/** Build a registered, data-driven boss-fight mode from a `BossDef`. */
export function bossFightMode(boss: BossDef): ModeDef {
  const phaseCount = boss.phases.length;
  const TOTAL_CORES = totalCores(boss);

  const s: BossState = {
    phase: 0,
    coresSpawned: 0,
    nodesPending: false,
    attackTimer: 3.5,
    telegraph: 0,
    slam: new THREE.Vector3(),
    breathTimer: boss.breath?.cooldown ?? 0,
    breathTelegraph: 0,
    breathTarget: new THREE.Vector3(),
  };

  /** Draw the breath itself: a spline of flame swept from the boss's maw down
   *  to the locked point (quadratic arc so it reads as a stream, not a line). */
  const breathSpline = (
    ctl: ModeController,
    from: THREE.Vector3,
    to: THREE.Vector3,
    color: number,
  ): void => {
    const maw = from.clone();
    maw.y += 2.2; // approximate maw height above the tracked body position
    const mid = maw.clone().lerp(to, 0.5);
    mid.y += Math.max(3, maw.distanceTo(to) * 0.25); // arc the stream upward
    const curve = new THREE.QuadraticBezierCurve3(maw, mid, to.clone());
    const SEGMENTS = 14;
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      const p = curve.getPoint(t);
      // Dense flame along the spline; heavier puffs toward the impact end.
      ctl.effects.spawn(i >= SEGMENTS - 2 ? "burst" : "flash", {
        position: p,
        color,
        count: i >= SEGMENTS - 2 ? 16 : 4,
      });
    }
  };

  return {
    id: boss.id,
    label: boss.label,
    description: boss.description,
    terrain: "arena",
    setup(ctl: ModeController) {
      s.phase = 0;
      s.coresSpawned = 0;
      s.nodesPending = false;
      s.attackTimer = 3.5;
      s.telegraph = 0;
      s.breathTimer = boss.breath?.cooldown ?? 0;
      s.breathTelegraph = 0;
      ctl.defineObjective("phase", "Boss phase", phaseCount);
      ctl.defineObjective("cores", "Weak-points destroyed", TOTAL_CORES);
      ctl.defineResource({ key: "health", label: "Health", value: ctl.getHealth(), max: 100, color: "#ff5b6e" });
      ctl.creatures.spawn(boss.creatureId, 0, boss.spawnZ);
      const b = ctl.creatures.trackKind(boss.creatureId);
      const max = b.maxHp || 110;
      ctl.defineResource({ key: "boss", label: boss.label, value: max, max, color: boss.hpBarColor });
    },
    update(ctl: ModeController, dt: number) {
      ctl.setResource("health", ctl.getHealth());
      if (ctl.getHealth() <= 0) {
        ctl.lose("The boss has bested you.");
        return;
      }

      const tracked = ctl.creatures.trackKind(boss.creatureId);
      ctl.setResource("boss", tracked.hp);

      if (tracked.count === 0) {
        ctl.completeObjective("phase");
        ctl.addScore(1000);
        ctl.win("The boss falls — victory!");
        return;
      }

      const bossPos = tracked.pos ?? new THREE.Vector3();
      const frac = tracked.maxHp > 0 ? tracked.hp / tracked.maxHp : 1;
      const intended = phaseFor(frac, phaseCount);

      // Enter a new phase: expose weak-point cores + summon this phase's adds.
      if (intended > s.phase) {
        s.phase = intended;
        ctl.setObjectiveProgress("phase", s.phase);
        const phaseDef = boss.phases[s.phase - 1];
        if (phaseDef) {
          ctl.creatures.spawnMany("boss-node", phaseDef.cores, bossPos.x, bossPos.z, 4);
          s.coresSpawned += phaseDef.cores;
          s.nodesPending = phaseDef.cores > 0;
          for (const add of phaseDef.adds) {
            ctl.spawner.spawnAround(add.defId, add.count, bossPos.x, bossPos.z, add.radius, ctl.difficulty);
          }
        }
        ctl.effects.spawn("burst", { position: bossPos.clone(), color: 0xffd24a, count: 24 });
        s.attackTimer = Math.max(1.6, 3.4 - s.phase * 0.5 - ctl.difficulty * 0.6);
      }

      // Track cores destroyed (cumulative) for the HUD objective.
      const nodes = ctl.creatures.trackKind("boss-node");
      const destroyed = Math.min(TOTAL_CORES, Math.max(0, s.coresSpawned - nodes.count));
      ctl.setObjectiveProgress("cores", destroyed);

      // All of a phase's cores cleared -> stagger the boss for a big chunk.
      if (s.nodesPending && nodes.count === 0) {
        s.nodesPending = false;
        const phaseDef = boss.phases[s.phase - 1];
        ctl.creatures.damageKind(boss.creatureId, phaseDef?.staggerDamage ?? 24);
        ctl.addScore(300);
        ctl.effects.spawn("impact", { position: bossPos.clone(), color: 0xff3b5e, count: 26 });
      }

      // Telegraphed ground slam.
      const p = ctl.playerPos();
      if (s.telegraph > 0) {
        s.telegraph -= dt;
        if (s.telegraph <= 0) {
          // Strike: burst at the marked spot; damage the player if still inside.
          ctl.effects.spawn("burst", { position: s.slam.clone(), color: boss.slamColor, count: 28 });
          ctl.effects.spawn("impact", { position: s.slam.clone(), color: 0xffe08a, count: 18 });
          const cur = ctl.playerPos();
          if (cur) {
            const dx = cur.x - s.slam.x;
            const dz = cur.z - s.slam.z;
            if (Math.hypot(dx, dz) <= boss.slamRadius) {
              ctl.damagePlayer(boss.slamDamage + ctl.difficulty * 14 + s.phase * 4);
            }
          }
          s.attackTimer = Math.max(1.6, 3.4 - s.phase * 0.5 - ctl.difficulty * 0.6);
        }
      } else if (p) {
        s.attackTimer -= dt;
        if (s.attackTimer <= 0) {
          s.slam.copy(p);
          s.telegraph = boss.telegraph;
          // Ring of warning flashes marking the danger zone.
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            ctl.effects.spawn("flash", {
              position: new THREE.Vector3(
                s.slam.x + Math.cos(a) * boss.slamRadius,
                s.slam.y,
                s.slam.z + Math.sin(a) * boss.slamRadius,
              ),
              color: boss.slamColor,
            });
          }
        }
      }

      // Fire breath (breath bosses only): lock the player's position, glow a
      // warning at the locked point, then sweep the flame spline down onto it
      // and burn anyone still inside the scorch radius.
      const breath = boss.breath;
      if (breath && p) {
        if (s.breathTelegraph > 0) {
          s.breathTelegraph -= dt;
          // Warning glow pulsing at the locked point during the wind-up.
          ctl.effects.spawn("flash", { position: s.breathTarget.clone(), color: breath.color });
          if (s.breathTelegraph <= 0) {
            breathSpline(ctl, bossPos, s.breathTarget, breath.color);
            ctl.effects.spawn("impact", {
              position: s.breathTarget.clone(),
              color: 0xffd24a,
              count: 20,
            });
            const cur = ctl.playerPos();
            if (cur) {
              const dx = cur.x - s.breathTarget.x;
              const dz = cur.z - s.breathTarget.z;
              if (Math.hypot(dx, dz) <= breath.burnRadius) {
                ctl.damagePlayer(breath.damage + ctl.difficulty * 10 + s.phase * 3);
              }
            }
            s.breathTimer = Math.max(2.4, breath.cooldown - s.phase * 0.6 - ctl.difficulty);
          }
        } else {
          s.breathTimer -= dt;
          const dist = Math.hypot(p.x - bossPos.x, p.z - bossPos.z);
          if (s.breathTimer <= 0 && dist <= breath.range) {
            s.breathTarget.copy(p);
            s.breathTelegraph = breath.telegraph;
          }
        }
      }
    },
  };
}
