import { type ModeDef, type ModeController, type ModeTerrain } from "./types";
import { type WaveSpawn } from "./SpawnDirector";

// ---------------------------------------------------------------------------
// Themed arena battles — wave-clear skirmishes staged on the authored
// set-piece battlefields (orc lava arena, pirate stone fortress, stormy
// skull-king, primeval dino basin, frost citadel, dragon spire). Each shares
// the bounded wave loop of PvE Onslaught (clear every wave to win; fall and
// the run ends) but is tuned per theme: its own enemy roster, wave count,
// breather pacing, per-wave rewards, and — for the Skull King's Court and the
// Dragon Spire — a finale wave where the boss himself takes the field with his
// honour guard and an HP bar. Difficulty (chosen on start) scales wave size
// via the SpawnDirector plus the wave count. Pure data + the two lifecycle
// hooks — no engine-core imports; spawns stay capped by the
// SpawnDirector/CreatureSystem exactly as before.
// ---------------------------------------------------------------------------

export const MAX_ARENA_WAVES = 16;

/** Finale set-piece spawned as the last wave (Skull King's Court). */
interface ArenaFinale {
  /** Registered creature kind spawned once as the finale boss. */
  kind: string;
  /** HUD label for the finale boss HP bar. */
  label: string;
  /** HP-bar colour (hex string). */
  hpBarColor: string;
  /** How far ahead of the arena origin (+Z) the boss appears. */
  spawnZ: number;
  /** Honour guard spawned alongside the boss (difficulty-scaled by the director). */
  escort: (diff: number) => WaveSpawn[];
  /** Extra score granted when the finale falls. */
  reward: number;
}

interface ArenaBattleConfig {
  id: string;
  label: string;
  description: string;
  terrain: ModeTerrain;
  /** Waves at difficulty 0 (finale wave included, when present). */
  baseWaves: number;
  /** Extra waves added at max difficulty. */
  diffWaves: number;
  /** Seconds of calm between cleared waves — sets the arena's pacing. */
  breather: number;
  /** Base score per cleared wave... */
  waveReward: number;
  /** ...plus this much more for every later wave. */
  waveRewardRamp: number;
  /** Score granted on victory. */
  winReward: number;
  winMessage: string;
  loseMessage: string;
  /** Themed composition for a 1-based wave number at the given difficulty. */
  composition: (wave: number, diff: number) => WaveSpawn[];
  /** Optional boss finale replacing the last regular wave. */
  finale?: ArenaFinale;
}

interface ArenaState {
  breather: number;
  spawnedThisWave: boolean;
  finaleOut: boolean;
}

/** Total waves for a config at a difficulty in [0,1] (bounded). */
function waveCount(cfg: ArenaBattleConfig, diff: number): number {
  const d = Number.isFinite(diff) ? Math.max(0, Math.min(1, diff)) : 0;
  return Math.min(MAX_ARENA_WAVES, Math.max(1, cfg.baseWaves + Math.round(d * cfg.diffWaves)));
}

/** Score for clearing a given 1-based wave (bounded ramp). */
function waveClearReward(cfg: ArenaBattleConfig, wave: number): number {
  return Math.max(0, Math.round(cfg.waveReward + (wave - 1) * cfg.waveRewardRamp));
}

/** Build a registered, data-driven themed arena-battle mode. */
function arenaBattleMode(cfg: ArenaBattleConfig): ModeDef {
  const s: ArenaState = { breather: 0, spawnedThisWave: false, finaleOut: false };

  const spawnWave = (ctl: ModeController, n: number): void => {
    const finale = cfg.finale;
    if (finale && n >= ctl.totalWaves) {
      // Finale: the boss takes the field with his honour guard + an HP bar.
      ctl.creatures.spawn(finale.kind, 0, finale.spawnZ);
      const b = ctl.creatures.trackKind(finale.kind);
      const max = b.maxHp || 100;
      ctl.defineResource({ key: "finale", label: finale.label, value: max, max, color: finale.hpBarColor });
      ctl.spawner.spawnWave(finale.escort(ctl.difficulty), ctl.difficulty);
      s.finaleOut = true;
      return;
    }
    ctl.spawner.spawnWave(cfg.composition(n, ctl.difficulty), ctl.difficulty);
  };

  return {
    id: cfg.id,
    label: cfg.label,
    description: cfg.description,
    terrain: cfg.terrain,
    setup(ctl: ModeController) {
      s.breather = 0;
      s.spawnedThisWave = true;
      s.finaleOut = false;
      const waves = waveCount(cfg, ctl.difficulty);
      ctl.setTotalWaves(waves);
      ctl.defineResource({ key: "health", label: "Health", value: ctl.getHealth(), max: 100, color: "#ff5b6e" });
      ctl.defineObjective("waves", "Waves cleared", waves);
      ctl.nextWave();
      spawnWave(ctl, 1);
    },
    update(ctl: ModeController, dt: number) {
      ctl.setResource("health", ctl.getHealth());
      if (ctl.getHealth() <= 0) {
        ctl.lose(cfg.loseMessage);
        return;
      }
      // Keep the finale boss HP bar live while he stands.
      if (s.finaleOut && cfg.finale) {
        ctl.setResource("finale", ctl.creatures.trackKind(cfg.finale.kind).hp);
      }
      // A wave is only "cleared" once nothing is left alive.
      if (ctl.aliveCreatures() > 0) return;

      if (s.spawnedThisWave) {
        ctl.setObjectiveProgress("waves", ctl.wave);
        ctl.addScore(waveClearReward(cfg, ctl.wave));
        if (ctl.wave >= ctl.totalWaves) {
          ctl.completeObjective("waves");
          if (s.finaleOut && cfg.finale) ctl.addScore(cfg.finale.reward);
          ctl.addScore(cfg.winReward);
          ctl.win(cfg.winMessage);
          return;
        }
        s.spawnedThisWave = false;
        s.breather = cfg.breather;
        return;
      }

      s.breather -= dt;
      if (s.breather > 0) return;
      const n = ctl.nextWave();
      s.spawnedThisWave = true;
      spawnWave(ctl, n);
    },
  };
}

/** Orc/horde lava arena — a relentless green-skin horde with short breathers. */
export function orcArenaMode(): ModeDef {
  return arenaBattleMode({
    id: "arena-orc",
    label: "Orc War Pit",
    description:
      "Hold the lava pit against the horde — orc mobs, tusker-demons and war brutes press in fast with barely a breath between waves. Clear every wave to win.",
    terrain: "orc-arena",
    // Horde pacing: the most waves of the three, but each is cheaper meat and
    // the calm between them is the shortest — constant pressure over spikes.
    baseWaves: 7,
    diffWaves: 5,
    breather: 3,
    waveReward: 60,
    waveRewardRamp: 20,
    winReward: 600,
    winMessage: "The war pit falls silent — the horde is broken!",
    loseMessage: "The horde drags you into the lava pit.",
    composition: (wave, diff) => {
      const out: WaveSpawn[] = [
        { kind: "orc", count: 4 + wave },
        { kind: "swarmling", count: 4 + wave * 2 },
      ];
      if (wave >= 3) out.push({ kind: "tusker-demon", count: Math.max(1, Math.round((wave - 2) * (0.5 + diff)) ) });
      if (wave >= 5) out.push({ kind: "brute", count: Math.max(1, Math.round((wave - 4) * (0.5 + diff * 0.5))) });
      return out;
    },
  });
}

/** Pirate stone fortress — boarding-party sieges in heavier, slower waves. */
export function pirateFortressMode(): ModeDef {
  return arenaBattleMode({
    id: "arena-pirate",
    label: "Pirate Fortress Siege",
    description:
      "Defend the keep from the boarding crew — cutthroat pirates lead every assault, with hired marauder muscle behind them. Fewer, heavier waves with time to reposition. Clear every wave to win.",
    terrain: "pirate-fortress",
    // Siege pacing: fewer, bigger assaults with a long lull to reload and
    // reposition on the walls between them. Pirates lead every wave.
    baseWaves: 5,
    diffWaves: 3,
    breather: 6,
    waveReward: 90,
    waveRewardRamp: 35,
    winReward: 750,
    winMessage: "The last boarding party breaks — the fortress holds!",
    loseMessage: "The boarding crew takes the keep.",
    composition: (wave, diff) => {
      const out: WaveSpawn[] = [
        { kind: "pirate", count: 5 + wave * 2 },
      ];
      if (wave >= 2) out.push({ kind: "invader-soldier", count: 1 + Math.round(wave * (0.5 + diff)) });
      if (wave >= 3) out.push({ kind: "invader-archer", count: Math.max(1, Math.round((wave - 2) * (0.5 + diff))) });
      if (wave >= 4) out.push({ kind: "invader-brute", count: Math.max(1, Math.round((wave - 3) * (0.4 + diff * 0.6))) });
      return out;
    },
  });
}

/** Primeval dino basin — saurian packs in the jungle crater. */
export function dinoBasinMode(): ModeDef {
  return arenaBattleMode({
    id: "arena-dino",
    label: "Primeval Basin",
    description:
      "Survive the jungle crater — saurian packs, snapping crocodiles and the Boulder Tyrant hunt the basin. Clear every wave to win.",
    terrain: "dino-jungle",
    // Pack-hunt pacing: steady mid-length waves; the Boulder Tyrant joins the
    // late packs rather than arriving as a formal finale.
    baseWaves: 6,
    diffWaves: 4,
    breather: 4,
    waveReward: 70,
    waveRewardRamp: 25,
    winReward: 650,
    winMessage: "The basin falls quiet — the packs are broken!",
    loseMessage: "The jungle claims another carcass.",
    composition: (wave, diff) => {
      const out: WaveSpawn[] = [
        { kind: "dino-juvenile", count: 3 + wave },
        { kind: "swarmling", count: 3 + wave },
      ];
      if (wave >= 2) out.push({ kind: "crocodile", count: 1 + Math.round(wave * (0.4 + diff)) });
      if (wave >= 3) out.push({ kind: "dino", count: Math.max(1, Math.round((wave - 2) * (0.5 + diff))) });
      if (wave >= 4) out.push({ kind: "rhino", count: Math.max(1, Math.round((wave - 3) * 0.5)) });
      if (wave >= 5) out.push({ kind: "dino-alpha", count: Math.max(1, Math.round((wave - 4) * 0.4)) });
      return out;
    },
  });
}

/** Frost citadel — frozen keep besieged by wolves, dead and ice-bound brutes. */
export function frostCitadelMode(): ModeDef {
  return arenaBattleMode({
    id: "arena-frost",
    label: "Frost Citadel",
    description:
      "Hold the frozen keep — werewolves, frost-bound skeletons, golems and drakes storm the ice walls. Clear every wave to win.",
    terrain: "frost-citadel",
    // Siege-in-the-snow pacing: heavier assaults with a long lull to man the
    // walls between them, closer to the pirate fortress than the war pit.
    baseWaves: 6,
    diffWaves: 3,
    breather: 5,
    waveReward: 75,
    waveRewardRamp: 28,
    winReward: 700,
    winMessage: "The storm breaks — the citadel stands unbowed!",
    loseMessage: "The ice entombs another defender.",
    composition: (wave, diff) => {
      const out: WaveSpawn[] = [
        { kind: "skeleton", count: 3 + wave },
        { kind: "werewolf", count: 2 + wave },
      ];
      if (wave >= 2) out.push({ kind: "golem", count: 1 + Math.round(wave * (0.4 + diff)) });
      if (wave >= 4) out.push({ kind: "drake", count: Math.max(1, Math.round((wave - 3) * (0.4 + diff))) });
      if (wave >= 5) out.push({ kind: "brute", count: Math.max(1, Math.round((wave - 4) * 0.5)) });
      return out;
    },
  });
}

/** Dragon spire — winged broods, then the Elder Wyrm himself. */
export function dragonSpireMode(): ModeDef {
  return arenaBattleMode({
    id: "arena-dragon",
    label: "Dragon Spire",
    description:
      "Raid the obsidian roost — dragon broods, drakes and demons defend the hoard, until the Elder Wyrm himself descends for the finale. Clear every wave to win.",
    terrain: "dragon-spire",
    // Roost pacing: winged broods build toward a true boss finale — the last
    // wave is the Elder Wyrm and his brood guard, worth the biggest purse.
    baseWaves: 5,
    diffWaves: 3,
    breather: 4,
    waveReward: 85,
    waveRewardRamp: 30,
    winReward: 800,
    winMessage: "The Elder Wyrm falls — the hoard is yours!",
    loseMessage: "The roost adds your bones to the hoard.",
    composition: (wave, diff) => {
      const out: WaveSpawn[] = [
        { kind: "mini-dragon", count: 3 + wave },
        { kind: "swarmling", count: 4 + wave * 2 },
      ];
      if (wave >= 2) out.push({ kind: "tusker-demon", count: 1 + Math.round(wave * (0.4 + diff)) });
      if (wave >= 3) out.push({ kind: "drake", count: Math.max(1, Math.round((wave - 2) * (0.4 + diff))) });
      return out;
    },
    finale: {
      kind: "ender-dragon",
      label: "Elder Wyrm",
      hpBarColor: "#ff8a3d",
      spawnZ: 22,
      escort: (diff) => [
        { kind: "mini-dragon", count: 3 + Math.round(diff * 3) },
        { kind: "drake", count: 1 + Math.round(diff * 2) },
      ],
      reward: 550,
    },
  });
}

/** Stormy skull-king arena — undead legions, then the Skull King himself. */
export function skullKingMode(): ModeDef {
  return arenaBattleMode({
    id: "arena-skull-king",
    label: "Skull King's Court",
    description:
      "Survive the storm on the floating decks — skeleton legions and drowned pirates answer the call, until the Skull King himself takes the field for the finale. Clear every wave to win.",
    terrain: "skull-king",
    // Court pacing: undead legions build toward a true boss finale — the last
    // wave is the Skull King and his honour guard, worth the biggest purse.
    baseWaves: 5,
    diffWaves: 3,
    breather: 5,
    waveReward: 80,
    waveRewardRamp: 30,
    winReward: 700,
    winMessage: "The Skull King is cast down — his court is yours!",
    loseMessage: "The court claims another soul for the storm.",
    composition: (wave, diff) => {
      const out: WaveSpawn[] = [
        { kind: "skeleton", count: 4 + wave * 2 },
      ];
      if (wave >= 2) out.push({ kind: "pirate", count: 1 + Math.round(wave * (0.5 + diff)) });
      if (wave >= 3) out.push({ kind: "werewolf", count: Math.max(1, Math.round((wave - 2) * (0.4 + diff))) });
      if (wave >= 4) out.push({ kind: "golem", count: Math.max(1, Math.round((wave - 3) * (0.4 + diff * 0.6))) });
      return out;
    },
    finale: {
      kind: "end-enforcer",
      label: "Skull King",
      hpBarColor: "#b48aff",
      spawnZ: 22,
      escort: (diff) => [
        { kind: "skeleton", count: 4 + Math.round(diff * 4) },
        { kind: "pirate", count: 2 + Math.round(diff * 3) },
      ],
      reward: 500,
    },
  });
}
