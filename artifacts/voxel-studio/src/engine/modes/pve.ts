import { type ModeDef, type ModeController } from "./types";
import { type WaveSpawn } from "./SpawnDirector";

// ---------------------------------------------------------------------------
// PvE Onslaught — escalating, mixed-enemy waves with a short breather between
// each. Clear every wave to win; fall and the run ends. Difficulty (chosen when
// the mode starts) scales both wave size (via the SpawnDirector) and the number
// of waves. Pure data + the two lifecycle hooks — no engine-core changes.
// ---------------------------------------------------------------------------

const BASE_WAVES = 6;
const MAX_WAVES = 20;
const BREATHER = 4; // seconds of calm between cleared waves

interface PveState {
  breather: number;
  /** True while the current wave's spawns are still being fought. */
  spawnedThisWave: boolean;
}

/** Mixed composition for a 1-based wave number; brutes join from wave 3 on.
 *  The animated invader legion reinforces the wildlife: soldiers from wave 2,
 *  archers from wave 4, an armoured invader-brute + cavalry in the later waves. */
function composition(wave: number, diff: number): WaveSpawn[] {
  const out: WaveSpawn[] = [
    { kind: "stalker", count: 2 + wave },
    { kind: "swarmling", count: 5 + wave * 3 },
  ];
  if (wave >= 2) out.push({ kind: "invader-soldier", count: 1 + Math.round(wave * (0.5 + diff)) });
  if (wave >= 3) {
    out.push({ kind: "brute", count: Math.max(1, Math.round((wave - 2) * (0.5 + diff))) });
  }
  if (wave >= 4) out.push({ kind: "invader-archer", count: Math.max(1, Math.round((wave - 3) * (0.4 + diff))) });
  if (wave >= 5) out.push({ kind: "invader-brute", count: Math.max(1, Math.round((wave - 4) * 0.5)) });
  if (wave >= 6) out.push({ kind: "invader-rider", count: Math.max(1, Math.round((wave - 5) * 0.5)) });
  return out;
}

export function pveMode(): ModeDef {
  const s: PveState = { breather: 0, spawnedThisWave: false };

  return {
    id: "pve-onslaught",
    label: "PvE Onslaught",
    description:
      "Survive escalating waves of stalkers, swarms and brutes. Clear them all to win.",
    terrain: "arena",
    setup(ctl: ModeController) {
      s.breather = 0;
      s.spawnedThisWave = true;
      const waves = Math.min(MAX_WAVES, BASE_WAVES + Math.round(ctl.difficulty * 4));
      ctl.setTotalWaves(waves);
      ctl.defineResource({ key: "health", label: "Health", value: ctl.getHealth(), max: 100, color: "#ff5b6e" });
      ctl.defineObjective("waves", "Waves cleared", waves);
      ctl.nextWave();
      ctl.spawner.spawnWave(composition(1, ctl.difficulty), ctl.difficulty);
    },
    update(ctl: ModeController, dt: number) {
      ctl.setResource("health", ctl.getHealth());
      if (ctl.getHealth() <= 0) {
        ctl.lose("You were overrun.");
        return;
      }
      // A wave is only "cleared" once nothing is left alive.
      if (ctl.aliveCreatures() > 0) return;

      if (s.spawnedThisWave) {
        // Just cleared the active wave: bank progress, then breathe.
        ctl.setObjectiveProgress("waves", ctl.wave);
        if (ctl.wave >= ctl.totalWaves) {
          ctl.completeObjective("waves");
          ctl.addScore(500);
          ctl.win("Every wave cleared — the onslaught is broken!");
          return;
        }
        s.spawnedThisWave = false;
        s.breather = BREATHER;
        return;
      }

      // Breather between waves, then commit the next wave.
      s.breather -= dt;
      if (s.breather > 0) return;
      const n = ctl.nextWave();
      s.spawnedThisWave = true;
      ctl.spawner.spawnWave(composition(n, ctl.difficulty), ctl.difficulty);
    },
  };
}
