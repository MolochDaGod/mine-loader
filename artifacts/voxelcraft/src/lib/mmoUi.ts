/**
 * Craftpix RPG & MMO UI 4 + custom HUD art asset map.
 *
 * Runtime textures live under `public/assets/ui/mmo-ui-4/` and
 * `public/assets/ui/hud/`. Source PSDs (HUD.psd, HUD-tight.psd) live under
 * `asset-src/hud/` so they are not shipped in Vercel dist.
 */

const BASE = `${import.meta.env.BASE_URL}assets/ui`;

/** Encode each path segment so folders like "XP Bar" resolve. */
export function mmoAsset(...parts: string[]): string {
  const joined = parts
    .filter(Boolean)
    .map((p) => p.split("/").map(encodeURIComponent).join("/"))
    .join("/");
  return `${BASE}/mmo-ui-4/${joined}`;
}

export function hudAsset(file: string): string {
  return `${BASE}/hud/${encodeURIComponent(file)}`;
}

/** Custom HUD chrome from designer PSDs (exported / cropped pieces). */
export const HUD_ART = {
  /** Metallic lower-center frame piece exported from HUD.psd */
  background: hudAsset("hud-background-1920x1080.png"),
  /** Optional decorative mesh (not mounted by default). */
  objectGlb: hudAsset("hud_minecraft_object.glb"),
} as const;

/** Curated MMO UI 4 keys used by the chrome components. */
export const MMO = {
  // Action bar
  slotBg: mmoAsset("Action-Bar/Slots/ActionBar_Slot_Background.png"),
  slotHover: mmoAsset("Action-Bar/Slots/ActionBar_Slot_Hover.png"),
  slotPress: mmoAsset("Action-Bar/Slots/ActionBar_Slot_Press.png"),
  slotOverlay: mmoAsset("Action-Bar/Slots/ActionBar_Slot_Overlay.png"),
  slotExtra: mmoAsset("Action-Bar/Slots/ActionBar_Extra_Slot_Background.png"),
  globeBg: mmoAsset("Action-Bar/Globes/ActionBar_Globe_Background.png"),
  globeHp: mmoAsset("Action-Bar/Globes/ActionBar_Globe_Fill_Red.png"),
  globeMp: mmoAsset("Action-Bar/Globes/ActionBar_Globe_Fill_Blue.png"),
  globeEmpty: mmoAsset("Action-Bar/Globes/ActionBar_Globe_Fill_Empty.png"),
  xpBg: mmoAsset("Action-Bar/XP-Bar/ActionBar_XP_Background.png"),
  xpFill: mmoAsset("Action-Bar/XP-Bar/ActionBar_XP_Fill.png"),
  barMain: mmoAsset("Action-Bar/ActionBar_Main_Background.png"),
  abBtnBg: mmoAsset("Action-Bar/Buttons/ActionBar_Buttons_Background.png"),
  abBtnHover: mmoAsset("Action-Bar/Buttons/ActionBar_Buttons_Hover.png"),
  abBtnPress: mmoAsset("Action-Bar/Buttons/ActionBar_Buttons_Press.png"),
  iconBook: mmoAsset("Action-Bar/Buttons/ActionBar_Buttons_Icon_Book.png"),
  iconFlame: mmoAsset("Action-Bar/Buttons/ActionBar_Buttons_Icon_Flame.png"),
  iconProfile: mmoAsset("Action-Bar/Buttons/ActionBar_Buttons_Icon_Profile.png"),
  iconSettings: mmoAsset("Action-Bar/Buttons/ActionBar_Buttons_Icon_Settings.png"),

  // Windows / modal
  windowBg: mmoAsset("Window/Window_Background.png"),
  windowHeader: mmoAsset("Window/Window_Header_Background.png"),
  windowClose: mmoAsset("Window/Window_CloseBtn_Background.png"),
  windowCloseHover: mmoAsset("Window/Window_CloseBtn_Hover.png"),
  modalBg: mmoAsset("Modal-Box/ModalBox_Background.png"),
  modalClose: mmoAsset("Modal-Box/ModalBox_CloseButton_Background.png"),

  // Inventory
  invSlot: mmoAsset("Inventory/Inventory_Slot_Background.png"),

  // Unit frames
  hpFill: mmoAsset("Unit-Frames/Main/Bars/UnitFrame_HP_Fill_Red.png"),
  mpFill: mmoAsset("Unit-Frames/Main/Bars/UnitFrame_MP_Fill_Green.png"),
  hungerFill: mmoAsset("Unit-Frames/Main/Bars/UnitFrame_MP_Fill_Brown.png"),
  avatarOverlay: mmoAsset("Unit-Frames/Main/Avatar/UnitFrame_Avatar_Overlay.png"),
  avatarMask: mmoAsset("Unit-Frames/Main/Avatar/UnitFrame_Avatar_Mask.png"),
  avatarExample: mmoAsset("Unit-Frames/Main/Avatar/UnitFrame_Avatar_Example.png"),
  levelBg: mmoAsset("Unit-Frames/Main/Level/UnitFrame_Level_Background.png"),

  // Character
  charExample: mmoAsset("Character-Window/CharacterWindow_Character_Example.png"),
  charSep: mmoAsset("Character-Window/CharacterWindow_Stats_Separator.png"),
  charSelectBar: mmoAsset("Character-Select/CharacterSelect_BottomBar_Middle.png"),
  charGlow: mmoAsset("Character-Select/CharacterSelect_Glow.png"),

  // Spell book / skill tree
  spellBg: mmoAsset("Spell-Book/SpellBook_Spell_Background.png"),
  talentSlot: mmoAsset("Spell-Book/Slots/Talents/SpellBook_Talent_Slot_Background.png"),
  talentSpecial: mmoAsset(
    "Spell-Book/Slots/Talents/SpellBook_Talent_Slot_Background_Special.png",
  ),
  talentGlow: mmoAsset("Spell-Book/Slots/Talents/SpellBook_Talent_Slot_Glow.png"),
  talentOverlay: mmoAsset("Spell-Book/Slots/Talents/SpellBook_Talent_Slot_Overlay.png"),
  talentPoints: mmoAsset("Spell-Book/Slots/Talents/SpellBook_Talent_Slot_PointBox.png"),

  // Game menu / buttons
  gameMenuBg: mmoAsset("Game-Menu/GameMenu_Background.png"),
  menuBtn: mmoAsset("Game-Menu/GameMenu_Button_Foreground_Yellow.png"),
  menuBtnHover: mmoAsset("Game-Menu/GameMenu_Button_Hover_Yellow.png"),
  btnMed: mmoAsset("Buttons/Rectangular/Medium/Button_RM_Background.png"),
  btnMedRed: mmoAsset("Buttons/Rectangular/Medium/Button_RM_Foreground_Red.png"),
  btnMedHover: mmoAsset("Buttons/Rectangular/Medium/Button_RM_Hover_Red.png"),
  btnLarge: mmoAsset("Buttons/Rectangular/Large/Button_RL_Background.png"),
  btnLargeYellow: mmoAsset("Buttons/Rectangular/Large/Button_RL_Background_Yellow.png"),
  btnLargeHover: mmoAsset("Buttons/Rectangular/Large/Button_RL_Hover_Yellow.png"),

  // Quest / map / tooltip
  questBg: mmoAsset("Quest-Tracker/QuestTracker_Background.png"),
  questBtn: mmoAsset("Quest-Tracker/QuestTracker_Button_Background.png"),
  questTick: mmoAsset("Quest-Tracker/QuestTracker_Objective_Tickbox.png"),
  questCheck: mmoAsset("Quest-Tracker/QuestTracker_Objective_Tickbox_Check.png"),
  minimapBg: mmoAsset("Minimap/Minimap_Background.png"),
  minimapOverlay: mmoAsset("Minimap/Minimap_Overlay.png"),
  tooltipBg: mmoAsset("Tooltip/Tooltip_Background.png"),

  // Icons
  iconSword: mmoAsset("Icons-128x128/Icon_Sword_128.png"),
  iconShield: mmoAsset("Icons-128x128/Icon_Shield_128.png"),
  iconFire: mmoAsset("Icons-128x128/Icon_Fireball_128.png"),
  iconLeaf: mmoAsset("Icons-128x128/Icon_Leafs_128.png"),
  iconArrows: mmoAsset("Icons-128x128/Icon_Arrows_128.png"),
  iconDeath: mmoAsset("Icons-128x128/Icon_Deathkiss_128.png"),
} as const;

export type MmoKey = keyof typeof MMO;
