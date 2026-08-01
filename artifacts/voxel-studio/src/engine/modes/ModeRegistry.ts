import { type ModeDef } from "./types";

// ---------------------------------------------------------------------------
// Mode registry — data-driven game modes, mirroring the block/generator/tool/
// creature registries. New modes are added by registering a ModeDef, never by
// editing the engine or GameModeSystem (which is generic over these defs).
// Keep ids stable.
// ---------------------------------------------------------------------------

export class ModeRegistry {
  private map = new Map<string, ModeDef>();

  register(def: ModeDef): void {
    this.map.set(def.id.toLowerCase(), def);
  }

  get(id: string): ModeDef | undefined {
    return this.map.get(id.toLowerCase());
  }

  has(id: string): boolean {
    return this.map.has(id.toLowerCase());
  }

  list(): ModeDef[] {
    return [...this.map.values()];
  }
}
