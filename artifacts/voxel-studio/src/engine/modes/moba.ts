import { type ModeDef, type ModeController } from "./types";
import { type StrategyActionView } from "../strategy/types";

// ---------------------------------------------------------------------------
// MOBA Lane — a single-lane hero battle driven through the bounded `strategy`
// ModeController accessor (no Engine.ts imports). The player controls a hero
// (left-click select, right-click move/attack) backed by periodic friendly
// minion waves; both teams' minions auto-advance down the lane and fight, towers
// guard each side, and destroying the enemy core wins. Three cooldown abilities
// (hotkeys 1/2/3) summon reinforcements. Per-run state lives in the closure.
// ---------------------------------------------------------------------------

const PLAYER_CORE = { x: -50, z: -50 };
const ENEMY_CORE = { x: 50, z: 50 };

// lane waypoints (player -> enemy); minions are ordered along these.
const LANE: { x: number; z: number }[] = [
  { x: -20, z: -20 },
  { x: 0, z: 0 },
  { x: 20, z: 20 },
];

const WAVE_EVERY = 14; // seconds between minion waves
const WAVE_SIZE = 4;

const ABILITY_CD = { 1: 12, 2: 10, 3: 18 } as const;

interface MobaState {
  waveCd: number;
  cd: Record<1 | 2 | 3, number>;
  enemyMinions: number[];
}

function laneTarget(team: "player" | "enemy"): { x: number; z: number } {
  return team === "player" ? ENEMY_CORE : PLAYER_CORE;
}

function spawnWave(ctl: ModeController, team: "player" | "enemy", st: MobaState): void {
  const core = team === "player" ? PLAYER_CORE : ENEMY_CORE;
  const tgt = laneTarget(team);
  for (let i = 0; i < WAVE_SIZE; i++) {
    const ox = (i - WAVE_SIZE / 2) * 1.3;
    const id = ctl.strategy.spawnUnit(team, "minion", core.x + ox, core.z + ox);
    if (id < 0) continue;
    ctl.strategy.orderAttackMove(id, tgt.x, tgt.z);
    if (team === "enemy") st.enemyMinions.push(id);
  }
}

export function mobaMode(): ModeDef {
  const s: MobaState = { waveCd: 0, cd: { 1: 0, 2: 0, 3: 0 }, enemyMinions: [] };

  function actions(): StrategyActionView[] {
    return [
      { id: "ability:1", label: "Summon", hotkey: "1", enabled: s.cd[1] <= 0, ready: 1 - s.cd[1] / ABILITY_CD[1] },
      { id: "ability:2", label: "Conjure", hotkey: "2", enabled: s.cd[2] <= 0, ready: 1 - s.cd[2] / ABILITY_CD[2] },
      { id: "ability:3", label: "Siege", hotkey: "3", enabled: s.cd[3] <= 0, ready: 1 - s.cd[3] / ABILITY_CD[3] },
    ];
  }

  return {
    id: "moba-lane",
    label: "MOBA Lane",
    description:
      "Command a hero down a single lane: ride your minion waves, push through towers, and shatter the enemy core.",
    view: "strategy",
    terrain: "flat",
    setup(ctl: ModeController) {
      s.waveCd = 2;
      s.cd = { 1: 0, 2: 0, 3: 0 };
      s.enemyMinions = [];

      ctl.strategy.begin();

      // cores
      ctl.strategy.spawnStructure("player", "core", PLAYER_CORE.x, PLAYER_CORE.z);
      ctl.strategy.spawnStructure("enemy", "core", ENEMY_CORE.x, ENEMY_CORE.z);
      // lane towers (one per side, set back from mid)
      ctl.strategy.spawnStructure("player", "tower", -24, -24);
      ctl.strategy.spawnStructure("enemy", "tower", 24, 24);

      // hero near the player core
      const heroId = ctl.strategy.spawnUnit("player", "hero", PLAYER_CORE.x + 5, PLAYER_CORE.z + 5);
      if (heroId >= 0) ctl.strategy.setHero(heroId, "player");

      ctl.defineResource({ key: "hero", label: "Hero", value: 320, max: 320, color: "#ffd54a" });
      ctl.defineObjective("core", "Destroy the enemy core", 1);
      ctl.setActions(actions());
      ctl.centerCamera(PLAYER_CORE.x + 5, PLAYER_CORE.z + 5);
    },
    update(ctl: ModeController, dt: number) {
      const st = ctl.strategy;

      for (const k of [1, 2, 3] as const) s.cd[k] = Math.max(0, s.cd[k] - dt);

      // abilities
      for (const id of ctl.consumeActions()) {
        const hero = st.heroView();
        if (id === "ability:1" && s.cd[1] <= 0 && hero) {
          s.cd[1] = ABILITY_CD[1];
          ctl.effects.spawn("burst", { position: hero.pos, color: 0x6cf2c0, count: 14 });
          for (let i = 0; i < 2; i++) {
            const mid = st.spawnUnit("player", "minion", hero.pos.x + i, hero.pos.z + i);
            if (mid >= 0) st.orderAttackMove(mid, ENEMY_CORE.x, ENEMY_CORE.z);
          }
        } else if (id === "ability:2" && s.cd[2] <= 0 && hero) {
          s.cd[2] = ABILITY_CD[2];
          ctl.effects.spawn("flash", { position: hero.pos, color: 0x7fd0ff });
          const cid = st.spawnUnit("player", "caster", hero.pos.x, hero.pos.z + 1.5);
          if (cid >= 0) st.orderAttackMove(cid, ENEMY_CORE.x, ENEMY_CORE.z);
        } else if (id === "ability:3" && s.cd[3] <= 0) {
          s.cd[3] = ABILITY_CD[3];
          spawnWave(ctl, "player", s);
          spawnWave(ctl, "player", s);
        }
      }

      // periodic minion waves from both cores
      s.waveCd -= dt;
      if (s.waveCd <= 0) {
        s.waveCd = WAVE_EVERY;
        spawnWave(ctl, "player", s);
        spawnWave(ctl, "enemy", s);
        if (s.enemyMinions.length > 80) s.enemyMinions = s.enemyMinions.slice(-80);
      }

      // HUD: hero status (0 while dead / respawning)
      const hero = st.heroView();
      ctl.setResource("hero", hero ? hero.hp : 0);
      ctl.setActions(actions());

      // win / lose
      if (st.structureCount("enemy", "core") === 0) {
        ctl.completeObjective("core");
        ctl.addScore(1200);
        ctl.win("Enemy core shattered — victory!");
        return;
      }
      if (st.structureCount("player", "core") === 0) {
        ctl.lose("Your core has fallen.");
      }
    },
  };
}
