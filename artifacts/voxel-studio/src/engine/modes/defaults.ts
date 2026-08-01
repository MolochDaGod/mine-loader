import { ModeRegistry } from "./ModeRegistry";
import { type ModeDef } from "./types";
import { pveMode } from "./pve";
import { survivalMode } from "./survival";
import { bossFightMode } from "./bossFight";
import { BOSS_DEFS } from "./bosses";
import { rtsMode } from "./rts";
import { mobaMode } from "./moba";
import { rpgMode } from "./rpg";
import {
  orcArenaMode,
  pirateFortressMode,
  skullKingMode,
  dinoBasinMode,
  frostCitadelMode,
  dragonSpireMode,
} from "./arenaBattles";

// ---------------------------------------------------------------------------
// Built-in playable game modes.
// ---------------------------------------------------------------------------
// Each genre is a *registered* ModeDef built only from the bounded
// ModeController surface — none of them import Engine.ts. Modes that need
// per-run state (boss phases/telegraph timers, survival day/night) are factory
// functions that close over state reset in setup(). The RTS/MOBA/RPG genres are
// downstream tasks that register their own ModeDefs here the same way, without
// touching the engine core.
// ---------------------------------------------------------------------------

/** Registry pre-populated with the built-in playable modes. */
export function createDefaultModes(): ModeRegistry {
  const reg = new ModeRegistry();
  const modes: ModeDef[] = [
    pveMode(),
    survivalMode(),
    ...BOSS_DEFS.map((b) => bossFightMode(b)),
    rtsMode(),
    mobaMode(),
    rpgMode(),
    orcArenaMode(),
    pirateFortressMode(),
    skullKingMode(),
    dinoBasinMode(),
    frostCitadelMode(),
    dragonSpireMode(),
  ];
  for (const d of modes) reg.register(d);
  return reg;
}
