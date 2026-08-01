import type { StructureDef, UnitDef } from "./types";

// ---------------------------------------------------------------------------
// Strategy unit/structure registries — data-driven, like blocks/creatures.
// ---------------------------------------------------------------------------
// New unit or structure kinds are added by registering a def here; the
// StrategySystem and the RTS/MOBA modes look kinds up by id and never hardcode
// stats inline. Keeping the catalog small and bounded keeps balance legible.
// ---------------------------------------------------------------------------

export class UnitRegistry {
  private defs = new Map<string, UnitDef>();
  register(def: UnitDef): void {
    this.defs.set(def.id.toLowerCase(), def);
  }
  get(id: string): UnitDef | undefined {
    return this.defs.get(id.toLowerCase());
  }
}

export class StructureRegistry {
  private defs = new Map<string, StructureDef>();
  register(def: StructureDef): void {
    this.defs.set(def.id.toLowerCase(), def);
  }
  get(id: string): StructureDef | undefined {
    return this.defs.get(id.toLowerCase());
  }
}

/** Built-in unit catalog shared by the RTS + MOBA scenarios. */
export function createDefaultUnits(): UnitRegistry {
  const reg = new UnitRegistry();
  const units: UnitDef[] = [
    {
      id: "worker",
      label: "Worker",
      role: "worker",
      maxHp: 40,
      speed: 4.2,
      radius: 0.35,
      height: 1.2,
      attackRange: 1.1,
      attackDamage: 3,
      attackCooldown: 1.0,
      aggroRange: 0,
      color: 0xe2c275,
      model: "pirateMob",
      harvester: true,
    },
    {
      id: "soldier",
      label: "Soldier",
      role: "fighter",
      maxHp: 90,
      speed: 4.6,
      radius: 0.4,
      height: 1.5,
      attackRange: 1.4,
      attackDamage: 10,
      attackCooldown: 0.8,
      aggroRange: 9,
      color: 0xcfd6e2,
      model: "invaderlingSoldier",
    },
    {
      id: "archer",
      label: "Archer",
      role: "ranged",
      maxHp: 55,
      speed: 4.4,
      radius: 0.36,
      height: 1.4,
      attackRange: 9,
      attackDamage: 8,
      attackCooldown: 1.1,
      aggroRange: 11,
      color: 0x9bdc8a,
      model: "invaderlingArchers",
      ranged: true,
    },
    {
      id: "hero",
      label: "Hero",
      role: "hero",
      maxHp: 320,
      speed: 5.4,
      radius: 0.5,
      height: 1.9,
      attackRange: 2.2,
      attackDamage: 18,
      attackCooldown: 0.7,
      aggroRange: 7,
      color: 0xffd54a,
      model: "invaderlingRider",
    },
    {
      id: "minion",
      label: "Minion",
      role: "fighter",
      maxHp: 50,
      speed: 3.8,
      radius: 0.32,
      height: 1.1,
      attackRange: 1.3,
      attackDamage: 6,
      attackCooldown: 0.9,
      aggroRange: 7,
      color: 0xb7a4e8,
      model: "invaderlingSoldier",
    },
    {
      id: "caster",
      label: "Caster",
      role: "ranged",
      maxHp: 40,
      speed: 3.6,
      radius: 0.3,
      height: 1.1,
      attackRange: 7.5,
      attackDamage: 7,
      attackCooldown: 1.2,
      aggroRange: 8,
      color: 0x7fd0ff,
      model: "orc",
      ranged: true,
    },
  ];
  for (const u of units) reg.register(u);
  return reg;
}

/** Built-in structure catalog shared by the RTS + MOBA scenarios. */
export function createDefaultStructures(): StructureRegistry {
  const reg = new StructureRegistry();
  const structs: StructureDef[] = [
    {
      id: "base",
      label: "Base",
      role: "base",
      maxHp: 900,
      half: 2,
      height: 4,
      color: 0x4a9eff,
    },
    {
      id: "tower",
      label: "Tower",
      role: "tower",
      maxHp: 480,
      half: 1,
      height: 6,
      color: 0xc0c8d6,
      attackRange: 11,
      attackDamage: 22,
      attackCooldown: 1.0,
    },
    {
      id: "core",
      label: "Core",
      role: "core",
      maxHp: 1200,
      half: 2,
      height: 5,
      color: 0xff5b7a,
    },
    {
      id: "minerals",
      label: "Minerals",
      role: "resource",
      maxHp: 1,
      half: 1,
      height: 1.5,
      color: 0x53e0c8,
      amount: 1500,
    },
  ];
  for (const s of structs) reg.register(s);
  return reg;
}
