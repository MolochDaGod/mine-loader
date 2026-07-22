import { useEffect, useMemo, useState } from "react";
import { useGame } from "@/hooks/useGame";
import { useModelIcon } from "@/lib/modelIcon";
import type { InventoryItem } from "@/lib/gameTypes";
import { RPG3, RPG_RES, type PlayHudMode } from "@/lib/rpgGameUi";
import {
  HARVEST_ABILITY_META,
  classSkillSlots,
  combatBarSlots,
  consumableSlots,
  goldAmount,
  harvestToolRack,
  isRealItem,
  professionLevels,
} from "@/lib/harvestLoadout";
import type { CombatState } from "@/lib/voxelEngine";
import { skillKitForStyle } from "@/lib/weaponSkills";
import { resolvePlayerAvatar } from "@/lib/playerAvatarResolve";
import {
  guestExplorerCharacter,
  GUEST_EXPLORER_ID,
} from "@/lib/fleetCharacters";
import "./play-hud.css";

function SlotFace({
  item,
  frame,
  active,
  index,
  onClick,
  title,
  className = "",
}: {
  item?: InventoryItem;
  frame: string;
  active?: boolean;
  index?: number;
  onClick?: () => void;
  title?: string;
  className?: string;
}) {
  const live = item && isRealItem(item) ? item : undefined;
  const icon = useModelIcon(live?.model);
  return (
    <button
      type="button"
      title={title ?? live?.name}
      onClick={onClick}
      className={`ph-slot ${active ? "ph-slot--active" : ""} ${className}`}
      style={{ backgroundImage: `url(${frame})` }}
    >
      {typeof index === "number" && (
        <span className="ph-slot__idx">{index + 1}</span>
      )}
      {live &&
        (icon ? (
          <img src={icon} alt="" className="icon" draggable={false} />
        ) : (
          <span className="emoji">{live.emoji}</span>
        ))}
      {live && live.count > 1 && (
        <span className="ph-slot__count">{live.count}</span>
      )}
    </button>
  );
}

/**
 * Production play HUD from craftpix-896711 part_3.psd:
 * - harvest/build: MOBA rack (avatar, 6 tools, gold, professions) + skill cluster
 * - combat: 12-slot AB3 bar, XP under, HP/mana wings, class L + consumables R
 */
export function PlayModeHud({
  combat,
  onHudModeChange,
}: {
  combat: CombatState | null;
  /** Notify engine so RMB routes to context menu (harvest) vs ADS (combat). */
  onHudModeChange?: (mode: PlayHudMode) => void;
}) {
  const {
    player,
    inventory,
    heldSlot,
    setHeldSlot,
    fleetCharacters,
    account,
    professions,
  } = useGame();
  const [hudMode, setHudMode] = useState<PlayHudMode>("harvest");
  const [autoHarvest, setAutoHarvest] = useState(false);

  // Sync from engine Hold-Q (combat.hudMode) so HUD matches engine routing
  useEffect(() => {
    if (combat?.hudMode && combat.hudMode !== hudMode) {
      setHudMode(combat.hudMode);
    }
    // Only react to engine snapshot; local toggle still drives setMode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combat?.hudMode]);

  const setMode = (m: PlayHudMode) => {
    setHudMode(m);
    onHudModeChange?.(m);
  };

  const tools = useMemo(() => harvestToolRack(inventory), [inventory]);
  const pots = useMemo(() => consumableSlots(inventory, 3), [inventory]);
  const gold = useMemo(() => goldAmount(inventory), [inventory]);
  const profs = useMemo(
    () => professionLevels(player.level, professions),
    [player.level, professions],
  );
  const combatSlots = useMemo(() => combatBarSlots(inventory), [inventory]);
  const classSlots = useMemo(() => classSkillSlots(inventory), [inventory]);
  const equipTool = inventory[heldSlot];

  const hero =
    fleetCharacters.find((c) => c.id === account?.characterId) ??
    (account?.characterId === GUEST_EXPLORER_ID
      ? guestExplorerCharacter(account?.username)
      : null) ??
    guestExplorerCharacter(account?.username || player.name);
  const avatarPlan = useMemo(() => resolvePlayerAvatar(hero), [hero]);
  const skillKit = useMemo(
    () => skillKitForStyle(avatarPlan.weaponStyle),
    [avatarPlan.weaponStyle],
  );
  const stamina = combat?.stamina ?? 100;
  const maxStamina = combat?.maxStamina ?? 100;
  const mana = combat?.mana ?? 0;
  const maxMana = combat?.maxMana ?? 100;
  const hpPct = Math.min(
    100,
    (player.health / Math.max(1, player.maxHealth)) * 100,
  );
  const stamPct = Math.min(100, (stamina / Math.max(1, maxStamina)) * 100);
  const manaPct = Math.min(100, (mana / Math.max(1, maxMana)) * 100);
  const xpPct = Math.min(
    100,
    (player.xp / Math.max(1, player.xpToNext)) * 100,
  );

  const equipToolFromRack = (it: InventoryItem) => {
    if (!isRealItem(it)) return;
    // Prefer an existing hotbar index for this tool; else slot 0 via inventory swap
    const idx = inventory.findIndex((x) => x.id === it.id);
    if (idx >= 0 && idx < 9) setHeldSlot(idx);
    else setHeldSlot(0);
  };

  return (
    <div className="ph-root">
      <div className="ph-mode-toggle">
        <button
          type="button"
          className={hudMode === "harvest" ? "active" : ""}
          onClick={() => setMode("harvest")}
          title="RMB on assets: context menu (open, harvest, jobs, decks)"
        >
          Harvest / Build
        </button>
        <button
          type="button"
          className={hudMode === "combat" ? "active" : ""}
          onClick={() => setMode("combat")}
          title="RMB: aim / ADS · combat skills"
        >
          Combat
        </button>
      </div>

      {hudMode === "harvest" ? (
        <>
          {/* Left: avatar + 6 harvest tools + gold + professions (part_3 MOBA plate) */}
          <div className="ph-harvest-rack">
            <div
              className="ph-harvest-rack__frame"
              style={{ backgroundImage: `url(${RPG3.mobaMain})` }}
            >
              <div className="ph-harvest-rack__avatar">
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    backgroundImage: `url(${RPG3.mobaAvatar})`,
                    backgroundSize: "contain",
                    backgroundPosition: "center",
                    backgroundRepeat: "no-repeat",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 28,
                  }}
                  title={hero?.name || player.name}
                >
                  ⛏️
                </div>
              </div>
              <div className="ph-harvest-rack__tools">
                {tools.map((t, i) => (
                  <SlotFace
                    key={`t${i}`}
                    item={t}
                    frame={RPG3.mabSlot}
                    active={isRealItem(t) && equipTool?.id === t.id}
                    onClick={() => equipToolFromRack(t)}
                    title={
                      isRealItem(t)
                        ? t.name
                        : `Tool slot ${i + 1}`
                    }
                  />
                ))}
              </div>
              <div className="ph-harvest-rack__gold">
                <img src={RPG3.coin} alt="" />
                <span>{gold}</span>
              </div>
              <div className="ph-harvest-rack__profs">
                <span>
                  <em style={{ fontStyle: "normal", opacity: 0.7 }}>Mine</em>
                  <b>Lv {profs.mining}</b>
                </span>
                <span>
                  <em style={{ fontStyle: "normal", opacity: 0.7 }}>Wood</em>
                  <b>Lv {profs.woodcutting}</b>
                </span>
                <span>
                  <em style={{ fontStyle: "normal", opacity: 0.7 }}>Farm</em>
                  <b>Lv {profs.farming}</b>
                </span>
                <span>
                  <em style={{ fontStyle: "normal", opacity: 0.7 }}>Build</em>
                  <b>Lv {profs.building}</b>
                </span>
              </div>
            </div>
          </div>

          {/* Right/bottom: HP + stamina, tool + abilities, consumables (part_3 MOBA action) */}
          <div className="ph-harvest-bar">
            <div
              className="ph-harvest-bar__frame"
              style={{ backgroundImage: `url(${RPG3.mabFrame})` }}
            >
              <div className="ph-harvest-bar__skills">
                {/* 1 equipped tool */}
                <SlotFace
                  item={equipTool}
                  frame={RPG3.mabSlot}
                  active
                  index={0}
                  title={equipTool?.name ?? "Equipped tool"}
                />
                {/* 2–5 abilities / passives / auto */}
                {HARVEST_ABILITY_META.map((a, i) => {
                  const isAuto = a.id === "ability_auto";
                  return (
                    <SlotFace
                      key={a.id}
                      frame={RPG3.mabSlot}
                      index={i + 1}
                      active={isAuto && autoHarvest}
                      title={`${a.name}: ${a.blurb}`}
                      onClick={() => {
                        if (isAuto) setAutoHarvest((v) => !v);
                      }}
                      item={{
                        id: a.id,
                        name: a.name,
                        emoji: a.emoji,
                        count: 1,
                      }}
                    />
                  );
                })}
              </div>
              <div className="ph-harvest-bar__pots">
                {pots.map((c, i) => (
                  <SlotFace
                    key={`p${i}`}
                    item={c}
                    frame={RPG3.ab2SlotSm}
                    className="ph-slot--sm"
                    title={isRealItem(c) ? c.name : "Consumable"}
                  />
                ))}
              </div>
              <div className="ph-harvest-bar__meters">
                <div className="ph-meter">
                  <div
                    className="ph-meter__fill"
                    style={{
                      width: `${hpPct}%`,
                      backgroundImage: `url(${RPG3.mabHp})`,
                      backgroundColor: "#a32",
                    }}
                  />
                  <div className="ph-meter__label">
                    HP {Math.round(player.health)}/{player.maxHealth}
                  </div>
                </div>
                <div className="ph-meter">
                  <div
                    className="ph-meter__fill"
                    style={{
                      width: `${stamPct}%`,
                      backgroundImage: `url(${RPG3.mabStam})`,
                      backgroundColor: "#ca3",
                    }}
                  />
                  <div className="ph-meter__label">
                    STA {Math.round(stamina)}/{Math.round(maxStamina)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Top-left class skills */}
          <div className="ph-combat-top-left" title="Class / weapon skills">
            {classSlots.map((s, i) => (
              <SlotFace
                key={`cls${i}`}
                item={s}
                frame={RPG3.ab3Slot}
                onClick={() => {
                  if (!isRealItem(s)) return;
                  const idx = inventory.findIndex((x) => x.id === s.id);
                  if (idx >= 0 && idx < 9) setHeldSlot(idx);
                }}
              />
            ))}
          </div>

          {/* Top-right consumables + gold */}
          <div className="ph-combat-top-right">
            {pots.map((c, i) => (
              <SlotFace
                key={`cp${i}`}
                item={c}
                frame={RPG3.ab2SlotSm}
                title={isRealItem(c) ? c.name : "Use / swap item"}
              />
            ))}
            <div className="gold">
              <img src={RPG_RES.coin || RPG3.coin} alt="" />
              {gold}
            </div>
          </div>

          {/* Bottom AB3: 12 slots, HP/MP wings, XP */}
          <div className="ph-combat-bar">
            <div
              className="ph-combat-bar__frame"
              style={{ backgroundImage: `url(${RPG3.ab3Main})` }}
            >
              <div
                className="ph-combat-bar__hp"
                style={{
                  backgroundImage: `url(${RPG3.ab3HpFill})`,
                  clipPath: `inset(${100 - hpPct}% 0 0 0)`,
                }}
                title="Health"
              />
              <div
                className="ph-combat-bar__mp"
                style={{
                  backgroundImage: `url(${RPG3.ab3MpFill})`,
                  clipPath: `inset(${100 - manaPct}% 0 0 0)`,
                }}
                title="Mana"
              />
              <div
                className="ph-combat-bar__stat-label"
                style={{ left: "28.5%", width: "16.5%", top: "10%", height: "42%" }}
              >
                <span>{Math.round(player.health)}</span>
                <span style={{ fontSize: 8, opacity: 0.85 }}>
                  /{player.maxHealth} HP
                </span>
              </div>
              <div
                className="ph-combat-bar__stat-label"
                style={{
                  right: "28.5%",
                  left: "auto",
                  width: "16.5%",
                  top: "10%",
                  height: "42%",
                }}
              >
                <span>{Math.round(mana)}</span>
                <span style={{ fontSize: 8, opacity: 0.85 }}>
                  /{Math.round(maxMana)} MP
                </span>
              </div>

              <div className="ph-combat-bar__slots">
                {combatSlots.map((s, i) => {
                  // Overlay skill kit emoji on empty first-5 combat slots
                  const skill = i < 5 ? skillKit[i] : null;
                  const face =
                    isRealItem(s)
                      ? s
                      : skill
                        ? {
                            id: skill.id,
                            name: skill.name,
                            emoji: skill.emoji,
                            count: 1,
                          }
                        : s;
                  return (
                    <SlotFace
                      key={`cb${i}`}
                      item={face}
                      frame={RPG3.ab3Slot}
                      index={i < 9 ? i : undefined}
                      active={i === heldSlot}
                      className={i >= 9 ? "ph-slot--wing" : ""}
                      title={
                        skill
                          ? `${skill.name}: ${skill.blurb}`
                          : isRealItem(s)
                            ? s.name
                            : undefined
                      }
                      onClick={() => {
                        if (i < 9) setHeldSlot(i);
                      }}
                    />
                  );
                })}
              </div>

              <div
                className="ph-combat-bar__xp"
                style={{ backgroundImage: `url(${RPG3.ab3XpEmpty})` }}
              >
                <div
                  className="ph-combat-bar__xp-fill"
                  style={{
                    width: `${xpPct}%`,
                    backgroundImage: `url(${RPG3.ab3XpFill})`,
                    backgroundColor: "#3a8",
                  }}
                />
                <div className="ph-combat-bar__xp-text">
                  Lv {player.level} · {player.xp}/{player.xpToNext} XP
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
