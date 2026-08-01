import { type ModeDef, type ModeController } from "./types";
import { type StrategyActionView } from "../strategy/types";

// ---------------------------------------------------------------------------
// RTS Skirmish — a top-down base-vs-base scenario driven entirely through the
// bounded `strategy` ModeController accessor (no Engine.ts imports). The player
// trains workers/soldiers/archers from an action bar, harvests minerals with
// right-click, and destroys the enemy base to win. A simple opponent AI banks a
// passive income, trains soldiers, and attack-moves them at the player base.
// Per-run state lives in the closure so restart() resets cleanly.
// ---------------------------------------------------------------------------

const PLAYER_BASE = { x: -46, z: -46 };
const ENEMY_BASE = { x: 46, z: 46 };

const COST = { worker: 50, soldier: 80, archer: 95 } as const;
const START_MINERALS = 150;
const TRAIN_SPREAD = 4; // spawn ring radius around a base

// enemy economy / aggression tuning (scaled by difficulty 0..1)
const ENEMY_INCOME = 7; // minerals / second baseline
const ENEMY_TRAIN_EVERY = 6; // seconds between enemy unit trains baseline
const ENEMY_PUSH_EVERY = 4; // seconds between enemy attack-move pulses

interface RtsState {
  enemyUnits: number[];
  income: number; // fractional minerals accumulator
  trainCd: number;
  pushCd: number;
}

function ringSpawn(
  ctl: ModeController,
  team: "player" | "enemy",
  kind: string,
  base: { x: number; z: number },
  i: number,
): number {
  const a = (i % 8) * (Math.PI / 4);
  const x = base.x + Math.cos(a) * TRAIN_SPREAD;
  const z = base.z + Math.sin(a) * TRAIN_SPREAD;
  return ctl.strategy.spawnUnit(team, kind, x, z);
}

export function rtsMode(): ModeDef {
  const s: RtsState = { enemyUnits: [], income: 0, trainCd: 0, pushCd: 0 };

  function actions(ctl: ModeController): StrategyActionView[] {
    const bank = ctl.strategy.resourcesOf("player");
    return [
      { id: "train:worker", label: "Worker", hotkey: "1", cost: COST.worker, enabled: bank >= COST.worker },
      { id: "train:soldier", label: "Soldier", hotkey: "2", cost: COST.soldier, enabled: bank >= COST.soldier },
      { id: "train:archer", label: "Archer", hotkey: "3", cost: COST.archer, enabled: bank >= COST.archer },
    ];
  }

  return {
    id: "rts-skirmish",
    label: "RTS Skirmish",
    description:
      "Top-down base battle: train an army, harvest minerals (right-click them with workers), and raze the enemy base.",
    view: "strategy",
    terrain: "flat",
    setup(ctl: ModeController) {
      s.enemyUnits = [];
      s.income = 0;
      s.trainCd = ENEMY_TRAIN_EVERY;
      s.pushCd = ENEMY_PUSH_EVERY;

      ctl.strategy.begin();

      // bases + mineral nodes
      ctl.strategy.spawnStructure("player", "base", PLAYER_BASE.x, PLAYER_BASE.z);
      ctl.strategy.spawnStructure("enemy", "base", ENEMY_BASE.x, ENEMY_BASE.z);
      ctl.strategy.spawnStructure("neutral", "minerals", PLAYER_BASE.x + 8, PLAYER_BASE.z + 2);
      ctl.strategy.spawnStructure("neutral", "minerals", PLAYER_BASE.x + 2, PLAYER_BASE.z + 8);
      ctl.strategy.spawnStructure("neutral", "minerals", ENEMY_BASE.x - 8, ENEMY_BASE.z - 2);
      ctl.strategy.spawnStructure("neutral", "minerals", 0, 0);

      // starting forces
      ctl.strategy.addResource("player", START_MINERALS);
      for (let i = 0; i < 3; i++) ringSpawn(ctl, "player", "worker", PLAYER_BASE, i);
      ringSpawn(ctl, "player", "soldier", PLAYER_BASE, 5);
      const eStart = 2 + Math.round(ctl.difficulty * 3);
      for (let i = 0; i < eStart; i++) {
        const id = ringSpawn(ctl, "enemy", "soldier", ENEMY_BASE, i);
        if (id >= 0) s.enemyUnits.push(id);
      }

      ctl.defineResource({ key: "minerals", label: "Minerals", value: START_MINERALS, max: 1000, color: "#53e0c8" });
      ctl.defineResource({ key: "army", label: "Army", value: 4, max: 50, color: "#9bdc8a" });
      ctl.defineObjective("base", "Destroy the enemy base", 1);
      ctl.setActions(actions(ctl));
      ctl.centerCamera(PLAYER_BASE.x, PLAYER_BASE.z);
    },
    update(ctl: ModeController, dt: number) {
      const st = ctl.strategy;

      // resolve player action-bar / hotkey triggers
      for (const id of ctl.consumeActions()) {
        const kind = id.startsWith("train:") ? id.slice(6) : "";
        const price = COST[kind as keyof typeof COST];
        if (!price) continue;
        if (!st.spendResource("player", price)) continue;
        ringSpawn(ctl, "player", kind, PLAYER_BASE, st.unitCount("player"));
      }

      // enemy passive economy
      s.income += ENEMY_INCOME * (0.6 + ctl.difficulty) * dt;
      if (s.income >= 1) {
        const whole = Math.floor(s.income);
        st.addResource("enemy", whole);
        s.income -= whole;
      }

      // enemy training
      s.trainCd -= dt;
      if (s.trainCd <= 0) {
        s.trainCd = Math.max(2, ENEMY_TRAIN_EVERY - ctl.difficulty * 3);
        const kind = Math.random() < 0.3 ? "archer" : "soldier";
        const price = COST[kind as keyof typeof COST];
        if (st.spendResource("enemy", price)) {
          const id = ringSpawn(ctl, "enemy", kind, ENEMY_BASE, st.unitCount("enemy"));
          if (id >= 0) s.enemyUnits.push(id);
        }
      }

      // enemy attack pulses toward the player base
      s.pushCd -= dt;
      if (s.pushCd <= 0) {
        s.pushCd = ENEMY_PUSH_EVERY;
        if (s.enemyUnits.length > 64) s.enemyUnits = s.enemyUnits.slice(-64);
        for (const id of s.enemyUnits) st.orderAttackMove(id, PLAYER_BASE.x, PLAYER_BASE.z);
      }

      // HUD
      ctl.setResource("minerals", st.resourcesOf("player"));
      ctl.setResource("army", st.unitCount("player"));
      ctl.setActions(actions(ctl));

      // win / lose
      if (st.structureCount("enemy", "base") === 0) {
        ctl.completeObjective("base");
        ctl.addScore(1000);
        ctl.win("Enemy base destroyed — the skirmish is yours!");
        return;
      }
      if (st.structureCount("player", "base") === 0) {
        ctl.lose("Your base was overrun.");
      }
    },
  };
}
