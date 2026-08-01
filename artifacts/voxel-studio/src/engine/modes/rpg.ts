import * as THREE from "three";
import { type ModeDef, type ModeController } from "./types";

// ---------------------------------------------------------------------------
// RPG Quest — a third-person adventure layered on the same data-driven systems
// as the other modes. This ModeDef owns only the ENGINE-side concerns:
//   * starts in third-person (via ModeDef.camera) for exploration,
//   * spawns talkable quest-giver NPCs (elder/guard/merchant) + chest containers
//     via the bounded ModeController surface,
//   * seeds a stalker threat and, once the region is culled, summons a warlord
//     (the "boss" creature) to finish the run,
//   * drives the objective/HUD + win (warlord down) / lose (player falls).
//
// PROGRESSION (quests/XP/level/loot rewards) lives in React (rpg/useRpg.ts),
// fed by the RpgEvent stream the engine emits. The two layers only ever meet
// through that bounded event stream — this mode never touches the game-ui state
// and, like every mode, never imports Engine.ts.
// ---------------------------------------------------------------------------

const CULL_TARGET = 5; // stalkers to clear before the warlord appears
const BOSS_MAX_HP = 220; // displayed boss bar ceiling (creature hp is the truth)

interface RpgState {
  phase: "cull" | "boss" | "done";
  killed: number;
  bossSpawned: boolean;
  // Live stalker count captured right after the cull wave spawns, so progress
  // is measured against THIS mode's threat — not the ambient world wildlife.
  stalkerBaseline: number;
  // How many boss-phase reinforcement waves have been sent (HP-fraction gated).
  reinforced: number;
}

export function rpgMode(): ModeDef {
  const s: RpgState = {
    phase: "cull",
    killed: 0,
    bossSpawned: false,
    stalkerBaseline: 0,
    reinforced: 0,
  };

  return {
    id: "rpg",
    label: "RPG Quest",
    description:
      "Explore in third-person, take quests from the townsfolk, loot the fallen, and end the warlord's raid.",
    camera: "thirdPerson",
    setup(ctl: ModeController) {
      s.phase = "cull";
      s.killed = 0;
      s.bossSpawned = false;
      s.stalkerBaseline = 0;
      s.reinforced = 0;

      // Spatial RPG layer: floating loot + chests + walk-over pickup go live.
      ctl.rpg.begin();

      // Quest-givers around the spawn so the player can talk and accept quests.
      ctl.clearNpcs();
      ctl.spawnNpc("elder", -4, -3);
      ctl.spawnNpc("guard", 5, -2);
      ctl.spawnNpc("merchant", 0, 6);
      // Town specialists: the raid chain + crafting tutorial quest-givers.
      ctl.spawnNpc("innkeeper", -7, 3);
      ctl.spawnNpc("trainer", 8, 4);
      ctl.spawnNpc("apothecary", 3, 9);

      // A couple of starter chests to discover.
      ctl.rpg.placeContainer(8, 8, [
        { itemId: "health_potion", qty: 2, color: "#e5484d", chance: 1 },
        { itemId: "gold_coin", qty: 30, color: "#f2c14e", chance: 1 },
      ]);
      ctl.rpg.placeContainer(-10, 6, [
        { itemId: "leather_cap", qty: 1, color: "#8a5a34", chance: 1 },
        { itemId: "gold_coin", qty: 18, color: "#f2c14e", chance: 1 },
      ]);

      // The raiders' hidden cache, out past the gate — target of the innkeeper's
      // seek-and-destroy chain and a shard source for the forge tutorial.
      ctl.rpg.placeContainer(24, -26, [
        { itemId: "iron_shard", qty: 4, color: "#9aa3ad", chance: 1 },
        { itemId: "herb", qty: 3, color: "#8fd18a", chance: 1 },
        { itemId: "gold_coin", qty: 45, color: "#f2c14e", chance: 1 },
      ]);

      // The brute raid party camped outside town — the innkeeper's raid quest
      // (and the forge tutorial's iron shards) come from these.
      ctl.spawner.spawnWave(
        [{ kind: "brute", count: 3, cx: 18, cz: -20, spread: 10 }],
        ctl.difficulty,
      );

      ctl.defineObjective("cull", "Clear the stalkers", CULL_TARGET);
      ctl.defineObjective("warlord", "Defeat the warlord", 1);
      ctl.defineResource({
        key: "health",
        label: "Health",
        value: ctl.getHealth(),
        max: 100,
        color: "#ff5b6e",
      });

      // Seed the initial stalker threat spread around the town, then capture
      // the current live stalker count as the cull baseline. Progress is
      // measured as (baseline - live), so ambient world stalkers don't skew it
      // and killing any stalker counts toward clearing the threat.
      ctl.spawner.spawnWave([{ kind: "stalker", count: CULL_TARGET, cx: 0, cz: -18, spread: 16 }], ctl.difficulty);
      s.stalkerBaseline = ctl.creatures.trackKind("stalker").count;
    },
    update(ctl: ModeController, dt: number) {
      void dt;
      ctl.setResource("health", ctl.getHealth());

      if (ctl.getHealth() <= 0) {
        ctl.rpg.end();
        s.phase = "done";
        ctl.lose("You have fallen. The warlord's raid continues.");
        return;
      }

      if (s.phase === "cull") {
        // Stalker kills = how far the live stalker count has dropped below the
        // baseline captured at spawn. Independent of ambient world creatures.
        const liveStalkers = ctl.creatures.trackKind("stalker").count;
        const dead = Math.max(0, s.stalkerBaseline - liveStalkers);
        s.killed = Math.min(CULL_TARGET, dead);
        ctl.setObjectiveProgress("cull", s.killed);
        if (s.killed >= CULL_TARGET) {
          ctl.completeObjective("cull");
          // Summon the warlord at the far edge and switch to the boss phase.
          const p = ctl.playerPos();
          const bx = p ? p.x : 0;
          const bz = (p ? p.z : 0) - 22;
          ctl.creatures.spawn("boss", bx, bz);
          ctl.spawner.spawnAround("swarmling", 4, bx, bz, 10, ctl.difficulty);
          ctl.effects.spawn("burst", { position: new THREE.Vector3(bx, 2, bz), color: 0xffd24a, count: 24 });
          ctl.defineResource({ key: "boss", label: "Warlord", value: BOSS_MAX_HP, max: BOSS_MAX_HP, color: "#ff3b5e" });
          s.bossSpawned = true;
          s.phase = "boss";
        }
        return;
      }

      if (s.phase === "boss") {
        const boss = ctl.creatures.trackKind("boss");
        ctl.setResource("boss", boss.hp);
        // Reinforce with a small swarm as the warlord weakens, at two HP
        // thresholds (once each) — gated on the boss's own HP, not kill counts.
        const frac = boss.maxHp > 0 ? boss.hp / boss.maxHp : 1;
        const wantWaves = frac < 0.33 ? 2 : frac < 0.66 ? 1 : 0;
        if (wantWaves > s.reinforced) {
          const bp = boss.pos;
          if (bp) ctl.spawner.spawnAround("swarmling", 3, bp.x, bp.z, 10, ctl.difficulty);
          s.reinforced = wantWaves;
        }
        if (s.bossSpawned && boss.count === 0) {
          ctl.completeObjective("warlord");
          ctl.addScore(500);
          ctl.rpg.end();
          s.phase = "done";
          ctl.win("The warlord falls — the town is safe!");
        }
      }
    },
    teardown(ctl: ModeController) {
      // Tear down spatial RPG state + quest-givers when the mode stops.
      ctl.rpg.end();
      ctl.clearNpcs();
    },
  };
}
