/**
 * Craftpix 896711 RPG Game UI (part_3 harvest/build + part_5 class skills).
 * Sliced PNGs vendored under public/assets/ui/rpg-game-ui/.
 * PSD sources: Desktop\MouseWithoutBorders\craftpix-896711-rpg-game-ui (1)\part_3.psd / part_5.psd
 */

const BASE = `${import.meta.env.BASE_URL}assets/ui/rpg-game-ui`;

function p(...parts: string[]): string {
  return `${BASE}/${parts.map((s) => s.split("/").map(encodeURIComponent).join("/")).join("/")}`;
}

/** Part 3 — harvest / build / combat bars */
export const RPG3 = {
  // Action Bar 2 (12 slots + potions + dual globes + XP)
  ab2Main: p("Part_3/Action Bar 2/ab2_main_frame.png"),
  ab2Bonus: p("Part_3/Action Bar 2/ab2_bonus_frame.png"),
  ab2GlobeBorder: p("Part_3/Action Bar 2/ab2_bonus_frame_globe_borders.png"),
  ab2GlobeHp: p("Part_3/Action Bar 2/ab2_bonus_frame_globe_fill_red.png"),
  ab2GlobeMp: p("Part_3/Action Bar 2/ab2_bonus_frame_globe_fill_blue.png"),
  ab2GlobeFx: p("Part_3/Action Bar 2/ab2_bonus_frame_globe_overlay_effects.png"),
  ab2FillHp: p("Part_3/Action Bar 2/ab2_bonus_frame_fill_red.png"),
  ab2FillMp: p("Part_3/Action Bar 2/ab2_bonus_frame_fill_blue.png"),
  ab2XpEmpty: p("Part_3/Action Bar 2/ab2_xp_empty_frame.png"),
  ab2XpFill: p("Part_3/Action Bar 2/ab2_xp_fill.png"),
  ab2Slot: p("Part_3/Action Bar 2/ab2_shurtcut_frame.png"),
  ab2SlotSm: p("Part_3/Action Bar 2/ab2_shurtcut_frame_small.png"),
  ab2PotionL: p("Part_3/Action Bar 2/ab2_potion_frame_left.png"),
  ab2PotionR: p("Part_3/Action Bar 2/ab2_potion_frame_right.png"),
  ab2PotionCtr: p("Part_3/Action Bar 2/ab2_potion_frame_red_counter.png"),

  // Action Bar 3 (12-slot bottom + HP/MP split wings + XP)
  ab3Main: p("Part_3/Action Bar 3/ab3_main_bar.png"),
  ab3Slot: p("Part_3/Action Bar 3/ab3_shortcut.png"),
  ab3HpFill: p("Part_3/Action Bar 3/ab3_stat_fill_red_left.png"),
  ab3MpFill: p("Part_3/Action Bar 3/ab3_stat_fill_blue_right.png"),
  ab3HpOverlay: p("Part_3/Action Bar 3/ab3_stat_overlay_left.png"),
  ab3MpOverlay: p("Part_3/Action Bar 3/ab3_stat_overlay_right.png"),
  ab3XpEmpty: p("Part_3/Action Bar 3/ab3_xp_bar_empty.png"),
  ab3XpFill: p("Part_3/Action Bar 3/ab3_xp_bar_fill.png"),

  // MOBA harvest rack (avatar + 6 tools + gold/profession plate)
  mobaMain: p("Part_3/MOBA - Items & Stats/mis_main_frame.png"),
  mobaLevel: p("Part_3/MOBA - Items & Stats/mis_level_frame.png"),
  mobaAvatar: p("Part_3/MOBA - Items & Stats/mis_avatar_overlay.png"),
  mobaXp: p("Part_3/MOBA - Items & Stats/mis_xp_fill.png"),
  coin: p("Part_3/MOBA - Items & Stats/coin_icon.png"),
  iconDmg: p("Part_3/MOBA - Items & Stats/dmg_icon.png"),
  iconDef: p("Part_3/MOBA - Items & Stats/deff_icon.png"),

  // MOBA radial skill bar (tool + 4 abilities + bars)
  mabFrame: p("Part_3/MOBA - Action Bar/mab_frame.png"),
  mabSlot: p("Part_3/MOBA - Action Bar/mab_shortcut.png"),
  mabHp: p("Part_3/MOBA - Action Bar/mab_fill_red.png"),
  mabStam: p("Part_3/MOBA - Action Bar/mab_fill_yellow.png"),
  mabSkillEmpty: p("Part_3/MOBA - Action Bar/mab_skill_level_empty.png"),
  mabSkillFill: p("Part_3/MOBA - Action Bar/mab_skill_level_fill.png"),

  // Progress / profession
  pbFrame: p("Part_3/Progress Bar/pb_frame.png"),
  pbFill1: p("Part_3/Progress Bar/pb_fill_1.png"),
  pbFill2: p("Part_3/Progress Bar/pb_fill_2.png"),
  pbFill3: p("Part_3/Progress Bar/pb_fill_3.png"),
  pbFill4: p("Part_3/Progress Bar/pb_fill_4.png"),
} as const;

/** Part 5 — class / weapon skill tree (spell list + talent nodes) */
export const RPG5 = {
  spellActionBar: p("Part_5/Spell Container/action_bar.png"),
  spellRowBg: p("Part_5/Spell Container/spell_row_background.png"),
  spellIconBg: p("Part_5/Spell Container/spell_row_icon_bg.png"),
  spellIconOverlay: p("Part_5/Spell Container/spell_row_icon_overlay.png"),
  ribbonGreen: p("Part_5/Spell Container/spell_row_ribbon_GREEN.png"),
  ribbonOrange: p("Part_5/Spell Container/spell_row_ribbon_ORANGE.png"),
  ribbonRed: p("Part_5/Spell Container/spell_row_ribbon_RED.png"),
  ribbonGray: p("Part_5/Spell Container/spell_row_ribbon_GRAY.png"),
  rankText: p("Part_5/Spell Container/spell_rank_text.png"),
  rank: (n: number) =>
    p(`Part_5/Spell Container/spell_rank_${Math.min(10, Math.max(1, n))}.png`),
  headerClose: p("Part_5/Spell Container/c_header_close.png"),
  headerCloseHover: p("Part_5/Spell Container/c_header_close-HOVER.png"),
  headerIconBorder: p("Part_5/Spell Container/c_header_icon_border.png"),
  talentBar: p("Part_5/Talents/action_bar.png"),
  talentFrame: p("Part_5/Talents/talents_spell_frame.png"),
  talentOverlay: p("Part_5/Talents/talents_spell_overlay.png"),
  talentPoints: p("Part_5/Talents/talents_points_frame.png"),
  talentArrow: (n: number) =>
    p(`Part_5/Talents/talents_arrow_${String(Math.min(10, Math.max(1, n))).padStart(2, "0")}.png`),
  tooltip: p("Part_5/tooltip_frame_bg.png"),
  scrollBar: p("Part_5/Scroll Bar/scroll_bar.png"),
} as const;

export const RPG1 = {
  topBar: p("Part_1/Top-Game-Bar/tgb_frame.png"),
  avatarFrame: p("Part_1/Top-Game-Bar/tgb_avatar_frame.png"),
  coin: p("Part_1/Top-Game-Bar/tgb_currency_coin.png"),
  crystal: p("Part_1/Top-Game-Bar/tgb_currency_crystal.png"),
  levelEmpty: p("Part_1/Top-Game-Bar/tgb_level_empty_bar.png"),
  levelFill: p("Part_1/Top-Game-Bar/tgb_level_fill_bar.png"),
  ufFrame: p("Part_1/Unitframes/uf_frame.png"),
  ufFillGreen: p("Part_1/Unitframes/uf_fill_green.png"),
  ufFillOrange: p("Part_1/Unitframes/uf_fill_orange.png"),
  ufAvatar: p("Part_1/Unitframes/uf_avatar_overlay.png"),
  ufLevel: p("Part_1/Unitframes/uf_level_frame.png"),
} as const;

export const RPG_RES = {
  coin: p("Resources/coin.png"),
  crystal: p("Resources/crystal.png"),
  swords: p("Resources/swords.png"),
  potionRed: p("Potions/potion_red.png"),
  potionBlue: p("Potions/potion_blue.png"),
  potionGreen: p("Potions/potion_green.png"),
} as const;

/** Play HUD layout modes (part_3 harvest vs combat 12-bar). */
export type PlayHudMode = "harvest" | "combat";
