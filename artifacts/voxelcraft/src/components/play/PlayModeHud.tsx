import { useEffect, useMemo, useState } from "react";
import { useGame } from "@/hooks/useGame";
import { useModelIcon } from "@/lib/modelIcon";
import type { InventoryItem } from "@/lib/gameTypes";
import { RPG1, RPG3, RPG_RES, type PlayHudMode } from "@/lib/rpgGameUi";
import {
  HARVEST_ABILITY_META,
  classSkillSlots,
  combatBarSlots,
  consumableSlots,
  goldAmount,
  harvestToolRack,
  isRealItem,
} from "@/lib/harvestLoadout";
import type { CombatState } from "@/lib/voxelEngine";
import { skillKitForStyle } from "@/lib/weaponSkills";
import { resolvePlayerAvatar } from "@/lib/playerAvatarResolve";
import {
  guestExplorerCharacter,
  GUEST_EXPLORER_ID,
} from "@/lib/playerAvatarResolve";
import {
  formatItemInfo,
  formatSkillInfo,
  hotbarBind,
  skillBind,
  type ItemInfo,
} from "@/lib/itemInfo";
import { HudTip } from "@/components/ui/HudTip";
import "./play-hud.css";

function SlotFace({
  item,
  frame,
  active,
  index,
  onClick,
  tip,
  bind,
  className = "",
  placement = "top",
}: {
  item?: InventoryItem;
  frame: string;
  active?: boolean;
  index?: number;
  onClick?: () => void;
  /** Rich tip; defaults from item */
  tip?: ItemInfo;
  /** Extra keybind badge (e.g. F / R) */
  bind?: string;
  className?: string;
  placement?: "top" | "bottom" | "left" | "right";
}) {
  const live = item && isRealItem(item) ? item : undefined;
  const icon = useModelIcon(live?.model);
  const info =
    tip ??
    formatItemInfo(live, {
      slotLabel: typeof index === "number" ? `Slot ${index + 1}` : "Empty",
      bind: bind ?? (typeof index === "number" ? hotbarBind(index) : undefined),
    });
  const keyBadge =
    bind ?? (typeof index === "number" && index < 9 ? hotbarBind(index) : undefined);

  return (
    <HudTip info={info} placement={placement}>
      <button
        type="button"
        onClick={onClick}
        className={`ph-slot ${active ? "ph-slot--active" : ""} ${className}`}
        style={{ backgroundImage: `url(${frame})` }}
        aria-label={info.title}
      >
        {typeof index === "number" && index < 9 && !bind && (
          <span className="ph-slot__idx">{index + 1}</span>
        )}
        {keyBadge && typeof index !== "number" && (
          <span className="ph-slot__bind">{keyBadge}</span>
        )}
        {bind && typeof index === "number" && (
          <span className="ph-slot__bind">{bind}</span>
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
    </HudTip>
  );
}

/**
 * Production play HUD from craftpix-896711 part_3.psd:
 * - harvest/build: MOBA rack (avatar, 6 tools, gold, professions) + skill cluster
 * - combat: unit frame, 12-slot AB3 bar, XP under, HP/mana wings, class L + pots R
 */
export function PlayModeHud({
  combat,
  onHudModeChange,
  onAutoHarvestChange,
  worldMeta,
}: {
  combat: CombatState | null;
  /** Notify engine so RMB routes to context menu (harvest) vs ADS (combat). */
  onHudModeChange?: (mode: PlayHudMode) => void;
  /** Wire Auto Harvest ability to VoxelEngine.setPlayerAutoHarvest */
  onAutoHarvestChange?: (on: boolean) => void;
  /** Seed / window identity for playability */
  worldMeta?: {
    seed: number;
    chunkIdx: number;
    name?: string;
    windowBlocks?: number;
    mcLabel?: string;
  };
}) {
  const {
    player,
    inventory,
    heldSlot,
    setHeldSlot,
    fleetCharacters,
    account,
  } = useGame();
  const [hudMode, setHudMode] = useState<PlayHudMode>("harvest");
  const [autoHarvest, setAutoHarvest] = useState(false);

  // Sync from engine Hold-Q (combat.hudMode) so HUD matches engine routing
  useEffect(() => {
    if (combat?.hudMode && combat.hudMode !== hudMode) {
      setHudMode(combat.hudMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combat?.hudMode]);

  const setMode = (m: PlayHudMode) => {
    setHudMode(m);
    onHudModeChange?.(m);
  };

  const tools = useMemo(() => harvestToolRack(inventory), [inventory]);
  const pots = useMemo(() => consumableSlots(inventory, 3), [inventory]);
  const gold = useMemo(() => goldAmount(inventory), [inventory]);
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
    const idx = inventory.findIndex((x) => x.id === it.id);
    if (idx >= 0 && idx < 9) setHeldSlot(idx);
    else setHeldSlot(0);
  };

  const raceClass = [avatarPlan.raceId, avatarPlan.classId]
    .filter(Boolean)
    .join(" · ");

  const worldLine = worldMeta
    ? [
        worldMeta.name,
        `seed ${worldMeta.seed}`,
        worldMeta.mcLabel,
        avatarPlan.catalogKey,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <div className="ph-root">
      {worldLine && (
        <div
          className="ph-world-meta"
          style={{
            position: "absolute",
            top: 8,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 40,
            maxWidth: "90vw",
            padding: "4px 10px",
            borderRadius: 6,
            background: "rgba(8,16,12,0.72)",
            border: "1px solid rgba(100,200,160,0.35)",
            fontFamily: "ui-monospace, monospace",
            fontSize: 10,
            letterSpacing: "0.04em",
            color: "rgba(200,230,210,0.95)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            pointerEvents: "none",
          }}
          title={worldLine}
        >
          {worldLine}
        </div>
      )}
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
          title="RMB: aim / ADS · combat skills 1–5 · F class · R ult"
        >
          Combat
        </button>
      </div>

      {/* Shared unit frame — player identity + HP (all play modes) */}
      <div className="ph-unit-frame" title={`${hero.name} · Lv ${player.level}`}>
        <div
          className="ph-unit-frame__art"
          style={{ backgroundImage: `url(${RPG1.ufFrame})` }}
        >
          <div
            className="ph-unit-frame__avatar"
            style={{ backgroundImage: `url(${RPG1.ufAvatar})` }}
          >
            {avatarPlan.pipeline === "box_hero" ? "🧭" : "⚔️"}
          </div>
          <div className="ph-unit-frame__meta">
            <div className="ph-unit-frame__name">{hero.name || player.name}</div>
            <div className="ph-unit-frame__sub">
              Lv {player.level}
              {raceClass ? ` · ${raceClass}` : ""}
            </div>
            <div className="ph-unit-frame__bar">
              <div
                className="ph-unit-frame__bar-fill"
                style={{
                  width: `${hpPct}%`,
                  backgroundImage: `url(${RPG1.ufFillGreen})`,
                  backgroundColor: "#3a8",
                }}
              />
              <div className="ph-unit-frame__bar-label">
                {Math.round(player.health)}/{player.maxHealth}
              </div>
            </div>
          </div>
        </div>
      </div>

      {hudMode === "harvest" ? (
        <>
          <div className="ph-harvest-bar">
            <div
              className="ph-harvest-bar__frame"
              style={{ backgroundImage: `url(${RPG3.mabFrame})` }}
            >
              <div className="ph-harvest-bar__skills">
                <SlotFace
                  item={equipTool}
                  frame={RPG3.mabSlot}
                  active
                  index={heldSlot < 9 ? heldSlot : 0}
                  className="ph-slot--tool"
                  tip={formatItemInfo(equipTool, {
                    slotLabel: "Equipped tool",
                    bind: hotbarBind(heldSlot),
                  })}
                  placement="top"
                />
                {HARVEST_ABILITY_META.map((a, i) => {
                  const isAuto = a.id === "ability_auto";
                  return (
                    <SlotFace
                      key={a.id}
                      frame={RPG3.mabSlot}
                      index={i + 1}
                      active={isAuto && autoHarvest}
                      tip={{
                        title: a.name,
                        lines: [
                          { text: a.blurb, tone: "muted" },
                          ...(isAuto
                            ? [
                                {
                                  text: autoHarvest ? "On" : "Off",
                                  tone: autoHarvest
                                    ? ("good" as const)
                                    : ("muted" as const),
                                },
                              ]
                            : []),
                        ],
                        plain: `${a.name}\n${a.blurb}`,
                      }}
                      onClick={() => {
                        if (!isAuto) return;
                        setAutoHarvest((v) => {
                          const next = !v;
                          onAutoHarvestChange?.(next);
                          return next;
                        });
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
                    tip={formatItemInfo(c, { slotLabel: "Consumable" })}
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
                    tip={formatItemInfo(t, {
                      slotLabel: `Tool ${i + 1}`,
                    })}
                    placement="left"
                  />
                ))}
              </div>
              <div className="ph-harvest-rack__gold">
                <img src={RPG3.coin} alt="" />
                <span>{gold}</span>
              </div>
              <div className="ph-harvest-rack__profs ph-harvest-rack__profs--hint">
                <span title="Open Main Panel (I)">
                  <em style={{ fontStyle: "normal", opacity: 0.75 }}>
                    Mine · Wood · Farm · Build
                  </em>
                  <b>I panel</b>
                </span>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="ph-combat-top-left">
            <span className="ph-strip-label">Class · F / R</span>
            {classSlots.map((s, i) => {
              const skill = skillKit.find(
                (k) =>
                  (i === 0 && k.slot === "class") ||
                  (i === 1 && k.slot === "ultimate"),
              );
              const bind = i === 0 ? "F" : i === 1 ? "R" : undefined;
              const tip = skill
                ? formatSkillInfo(skill, { bind: skillBind(skill.slot) })
                : formatItemInfo(s, { slotLabel: "Class skill", bind });
              return (
                <SlotFace
                  key={`cls${i}`}
                  item={
                    isRealItem(s)
                      ? s
                      : skill
                        ? {
                            id: skill.id,
                            name: skill.name,
                            emoji: skill.emoji,
                            count: 1,
                          }
                        : s
                  }
                  frame={RPG3.ab3Slot}
                  bind={bind}
                  tip={tip}
                  onClick={() => {
                    if (!isRealItem(s)) return;
                    const idx = inventory.findIndex((x) => x.id === s.id);
                    if (idx >= 0 && idx < 9) setHeldSlot(idx);
                  }}
                />
              );
            })}
          </div>

          <div className="ph-combat-top-right">
            <span className="ph-strip-label" style={{ left: "auto", right: "0.5rem" }}>
              Use · Gold
            </span>
            {pots.map((c, i) => (
              <SlotFace
                key={`cp${i}`}
                item={c}
                frame={RPG3.ab2SlotSm}
                tip={formatItemInfo(c, { slotLabel: "Use item" })}
              />
            ))}
            <div className="gold" title="Gold">
              <img src={RPG_RES.coin || RPG3.coin} alt="" />
              {gold}
            </div>
          </div>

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
                style={{
                  left: "29%",
                  width: "16%",
                  top: "10%",
                  height: "40%",
                }}
              >
                <span>{Math.round(player.health)}</span>
                <span style={{ fontSize: 8, opacity: 0.85 }}>
                  /{player.maxHealth} HP
                </span>
              </div>
              <div
                className="ph-combat-bar__stat-label"
                style={{
                  right: "29%",
                  left: "auto",
                  width: "16%",
                  top: "10%",
                  height: "40%",
                }}
              >
                <span>{Math.round(mana)}</span>
                <span style={{ fontSize: 8, opacity: 0.85 }}>
                  /{Math.round(maxMana)} MP
                </span>
              </div>

              <div className="ph-combat-bar__slots">
                {combatSlots.map((s, i) => {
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
                  const tip = skill
                    ? formatSkillInfo(skill, {
                        bind: skillBind(skill.slot),
                      })
                    : formatItemInfo(s, {
                        slotLabel: i < 9 ? `Hotbar ${i + 1}` : "Utility",
                        bind: i < 9 ? hotbarBind(i) : undefined,
                      });
                  return (
                    <SlotFace
                      key={`cb${i}`}
                      item={face}
                      frame={RPG3.ab3Slot}
                      index={i < 9 ? i : undefined}
                      active={i === heldSlot}
                      className={i >= 9 ? "ph-slot--wing" : ""}
                      tip={tip}
                      placement="top"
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
