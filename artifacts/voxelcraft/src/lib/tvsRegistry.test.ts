import { describe, expect, it } from "vitest";
import {
  TVS_CDN_PREFIX,
  TVS_INVENTORY_STATS,
  TVS_PACKS,
  TVS_UNIT_TO_CATALOG,
  tvsAllyLoadout,
  tvsBrainProfile,
  tvsCatalogKey,
  tvsCharacterCdnKey,
  tvsClassHintFromKey,
  tvsFoeBrain,
  WEAPON_SKILL_BENDER_EFFECT,
} from "./tvsRegistry";
import { effectIdForWeaponSkill } from "./benderSpellVfx";
import { skillKitForStyle } from "./weaponSkills";

describe("TVS Voxel Store registry", () => {
  it("lists all 7 itch packs", () => {
    expect(TVS_PACKS).toHaveLength(7);
    expect(TVS_INVENTORY_STATS.characters).toBe(38);
    expect(TVS_INVENTORY_STATS.environment).toBe(87);
  });

  it("maps every unitId to a short catalog key", () => {
    expect(Object.keys(TVS_UNIT_TO_CATALOG).length).toBe(38);
    expect(tvsCatalogKey("voxel-wizards-wizard")).toBe("wizard");
    expect(tvsCatalogKey("knight_champion")).toBe("knight_champion");
  });

  it("resolves production CDN keys for TVS characters", () => {
    expect(tvsCharacterCdnKey("farm_farmer")).toBe(
      `${TVS_CDN_PREFIX}/voxel-farm/characters/voxel-farm-farmer.glb`,
    );
    expect(tvsCharacterCdnKey("village_barmaid")).toBe(
      `${TVS_CDN_PREFIX}/voxel-village/characters/voxel-village-barmaid.glb`,
    );
    expect(tvsCharacterCdnKey("wizard")).toBe(
      `${TVS_CDN_PREFIX}/voxel-wizards/characters/voxel-wizards-wizard.glb`,
    );
    expect(tvsCharacterCdnKey("box_hero")).toBeNull();
  });

  it("class hints match roster roles", () => {
    expect(tvsClassHintFromKey("wizard")).toBe("magic");
    expect(tvsClassHintFromKey("knight_archer")).toBe("ranged");
    expect(tvsClassHintFromKey("village_barmaid")).toBe("civilian");
    expect(tvsClassHintFromKey("crusader")).toBe("melee");
  });

  it("foe brains assign styles + bender effects", () => {
    const wiz = tvsFoeBrain("wizard");
    expect(wiz.role).toBe("caster");
    expect(wiz.style).toBe("magic");
    expect(wiz.effectId).toBe("fireball");

    const archer = tvsFoeBrain("knight_archer");
    expect(archer.role).toBe("skirmisher");
    expect(archer.style).toBe("bow");
    expect(archer.effectId).toBe("ice_lightning_burst");

    const priest = tvsFoeBrain("priest");
    expect(priest.effectId).toBe("moon_beam");
  });

  it("ally loadouts carry TVS model keys", () => {
    const tank = tvsAllyLoadout("knight_champion", "Bulwark");
    expect(tank.model).toBe("knight_champion");
    expect(tank.weapon.toLowerCase()).toMatch(/hammer|sword/);
  });

  it("weapon skills ship bender effectIds", () => {
    const magic = skillKitForStyle("magic");
    const bolt = magic.find((s) => s.id === "std_bolt");
    expect(bolt?.effectId).toBe("fireball");
    const frost = magic.find((s) => s.id === "combo_frost");
    expect(frost?.effectId).toBe("frost_wave");
    expect(effectIdForWeaponSkill("ult_meteor")).toBe("inferno");
    expect(WEAPON_SKILL_BENDER_EFFECT.std_slash).toBe("getsuga_slash");
  });

  it("brain profiles are complete for pack sample", () => {
    for (const key of [
      "farm_farmer",
      "ranger_hooded",
      "palace_guard",
      "warlock",
      "village_butcher",
    ]) {
      const p = tvsBrainProfile(key);
      expect(p.attackEffectId).toBeTruthy();
      expect(p.foeRole).toBeTruthy();
    }
  });
});
