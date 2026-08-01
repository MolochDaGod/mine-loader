import { type ModeDef, type ModeController } from "./types";

// ---------------------------------------------------------------------------
// Survival — manage health, hunger and stamina through a day/night cycle. Days
// are calm; each dusk brings a raid. There is no in-play voxel gathering (the
// build/mine tools are edit-mode only), so foraging is done by *hunting*: every
// kill restores hunger ("food"). Starve or fall and the run ends; survive the
// target number of nights to win.
//
// Uses the bounded controller hooks added for genre modes: setTimeOfDay drives
// the engine's lighting, damagePlayer applies starvation damage. No engine-core
// changes beyond those shared hooks.
// ---------------------------------------------------------------------------

const CYCLE = 80; // seconds per full day/night cycle
const NIGHT_BELOW = 0.32; // daylight factor below this counts as night
const TARGET_NIGHTS = 3;

interface SurvState {
  nights: number;
  wasNight: boolean;
  deadSeen: number;
}

/** Smooth day arc: t in [0,1) -> 0 at midnight, 1 at noon. */
function daylight(t: number): number {
  return Math.max(0, Math.sin(t * Math.PI));
}

export function survivalMode(): ModeDef {
  const s: SurvState = { nights: 0, wasNight: false, deadSeen: 0 };

  return {
    id: "survival",
    label: "Survival",
    description:
      "Endure the day/night cycle: manage hunger & stamina, hunt to eat, and survive the nights.",
    terrain: "wilderness",
    setup(ctl: ModeController) {
      s.nights = 0;
      s.wasNight = false;
      s.deadSeen = 0;
      ctl.startStopwatch();
      ctl.setTimeOfDay(0.5); // begin at noon
      ctl.defineObjective("nights", "Nights survived", TARGET_NIGHTS);
      ctl.defineResource({ key: "health", label: "Health", value: ctl.getHealth(), max: 100, color: "#ff5b6e" });
      ctl.defineResource({ key: "hunger", label: "Hunger", value: 100, max: 100, color: "#f2a64a" });
      ctl.defineResource({ key: "stamina", label: "Stamina", value: 100, max: 100, color: "#4bd16f" });
    },
    update(ctl: ModeController, dt: number) {
      // Clock starts at noon so the first night has to be earned.
      const t = ((ctl.elapsed() + CYCLE * 0.5) % CYCLE) / CYCLE;
      const isNight = daylight(t) < NIGHT_BELOW;
      ctl.setTimeOfDay(t);
      ctl.setResource("health", ctl.getHealth());

      const diff = ctl.difficulty;

      // Stamina regenerates by day, drains by night; exhaustion bites harder.
      ctl.adjustResource("stamina", (isNight ? -(5 + diff * 6) : 9) * dt);
      const exhausted = ctl.getResource("stamina") <= 0;

      // Hunger always falls — faster at night and while exhausted.
      const hungerRate = (1.0 + diff * 0.8) * (isNight ? 1.5 : 1) * (exhausted ? 1.8 : 1);
      ctl.adjustResource("hunger", -hungerRate * dt);
      if (ctl.getResource("hunger") <= 0) ctl.damagePlayer((6 + diff * 6) * dt);

      // Forage by hunting: each fresh kill restores hunger and scores.
      const dead = Math.max(0, ctl.spawner.spawnedTotal - ctl.aliveCreatures());
      if (dead > s.deadSeen) {
        const fresh = dead - s.deadSeen;
        ctl.adjustResource("hunger", fresh * 14);
        ctl.addScore(fresh * 25);
        s.deadSeen = dead;
      }

      // Night/day transitions: raid at dusk, count the night at dawn.
      if (isNight && !s.wasNight) {
        const night = s.nights + 1;
        const p = ctl.playerPos();
        const cx = p ? p.x : 0;
        const cz = p ? p.z : 0;
        ctl.spawner.spawnWave(
          [
            { kind: "stalker", count: 2 + night, cx, cz, spread: 22 },
            { kind: "swarmling", count: 4 + night * 3, cx, cz, spread: 24 },
            // Animated legion raiders join the night assault from night 2 on.
            ...(night >= 2
              ? [{ kind: "invader-soldier", count: 1 + Math.round(night * 0.6), cx, cz, spread: 22 }]
              : []),
            ...(night >= 3
              ? [{ kind: "orc", count: Math.max(1, night - 2), cx, cz, spread: 22 }]
              : []),
          ],
          diff,
        );
        s.wasNight = true;
      } else if (!isNight && s.wasNight) {
        s.nights += 1;
        s.wasNight = false;
        ctl.setObjectiveProgress("nights", s.nights);
        ctl.addScore(200);
      }

      if (ctl.getHealth() <= 0) {
        ctl.lose("You did not survive the night.");
        return;
      }
      if (s.nights >= TARGET_NIGHTS) {
        ctl.completeObjective("nights");
        ctl.win("Dawn breaks — you survived!");
      }
    },
  };
}
