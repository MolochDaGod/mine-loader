import { useEffect, useMemo, useRef, useState } from "react";
import {
  Backpack,
  Flame,
  Hammer,
  Heart,
  Menu as MenuIcon,
  Settings,
  Snowflake,
  Sparkles,
  User,
  X,
  Zap,
} from "lucide-react";
import type { EngineState } from "@/engine/Engine";
import { slotKeyLabel } from "@/engine/effects/skillBook";
import type { GameUiState, ItemDef } from "@/game-ui/types";
import { isUsable } from "@/game-ui/itemUse";
import {
  QUICK_SLOT_COUNT,
  QUICK_SLOT_LABELS,
  quickSlotForKeyEvent,
  quickSlotQty,
  type QuickSlots,
} from "@/game-ui/quickSlots";
import { ItemGlyph } from "./shared";
import { SURFACE_STYLE } from "@/game-ui/themes";

// ---------------------------------------------------------------------------
// MmoHud — the MMO-style bottom bar shown in play mode: red HP orb on the
// left, blue mana orb on the right, avatar in the middle, a 12-slot skill bar
// (keys 1–9, 0, -, =) on the left half and 3 quick item slots (B/N/M) plus
// menu buttons on the right half. Purely presentational — casts go through
// the engine, item uses through the game-ui pipeline.
// ---------------------------------------------------------------------------

const CATEGORY_ICON: Record<string, typeof Flame> = {
  fire: Flame,
  lightning: Zap,
  ice: Snowflake,
  holy: Heart,
  arcane: Sparkles,
};

interface MmoHudProps {
  engineState: EngineState;
  uiState: GameUiState;
  accent: string;
  onCastSkill: (slot: number) => void;
  quick: QuickSlots;
  onAssignQuick: (slot: number, itemId: string | null) => void;
  onUseQuick: (slot: number) => void;
  onOpenInventory: () => void;
  onOpenCrafting: () => void;
  onOpenSettings: () => void;
  onOpenMenu: () => void;
  hasRecipes: boolean;
  hasMenu: boolean;
  /** False while a panel/menu overlay is open — suppresses B/N/M hotkeys. */
  hotkeysEnabled: boolean;
}

/** Ticks a re-render while any skill cooldown is running so the radial
 *  sweeps animate; goes idle (no rAF) when everything is ready. */
function useCooldownNow(skills: EngineState["skills"]): number {
  const [now, setNow] = useState(() => Date.now());
  const anyCooling = skills.some((s) => s && s.readyAt > Date.now());
  useEffect(() => {
    if (!anyCooling) return;
    let raf = 0;
    const tick = () => {
      setNow(Date.now());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [anyCooling]);
  return now;
}

export function MmoHud({
  engineState,
  uiState,
  accent,
  onCastSkill,
  quick,
  onAssignQuick,
  onUseQuick,
  onOpenInventory,
  onOpenCrafting,
  onOpenSettings,
  onOpenMenu,
  hasRecipes,
  hasMenu,
  hotkeysEnabled,
}: MmoHudProps) {
  const { health, mana, manaMax, skills } = engineState;
  const now = useCooldownNow(skills);
  const [picker, setPicker] = useState<number | null>(null);

  // Usable consumables (deduped by id) the picker offers for assignment.
  const usableItems = useMemo(() => {
    const seen = new Set<string>();
    const out: { def: ItemDef; qty: number }[] = [];
    for (const cell of uiState.inventory) {
      if (!cell.itemId || cell.qty <= 0 || seen.has(cell.itemId)) continue;
      const def = uiState.items.find((i) => i.id === cell.itemId);
      if (!def || !isUsable(uiState, def)) continue;
      seen.add(cell.itemId);
      out.push({ def, qty: quickSlotQty(uiState.inventory, cell.itemId) });
    }
    return out;
  }, [uiState]);

  // Quick-slot hotkeys B / N / M (work under pointer lock too). Gated on
  // key-repeat, text-editing focus, and open overlays via quickSlotForKeyEvent
  // so one held key press consumes exactly one item.
  const useQuickRef = useRef(onUseQuick);
  useQuickRef.current = onUseQuick;
  const hotkeysRef = useRef(hotkeysEnabled);
  hotkeysRef.current = hotkeysEnabled;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const tag = el?.tagName;
      const editableFocused =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || !!el?.isContentEditable;
      const idx = quickSlotForKeyEvent({
        code: e.code,
        repeat: e.repeat,
        editableFocused,
        uiOpen: !hotkeysRef.current,
      });
      if (idx !== null) useQuickRef.current(idx);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="pointer-events-none absolute bottom-0 left-1/2 z-20 -translate-x-1/2 select-none pb-1.5">
      <div className="flex items-end gap-2">
        {/* -------- HP orb (left) -------- */}
        <Orb value={health} max={100} color="#e5484d" label="HP" />

        {/* -------- skill bar + center avatar + right cluster -------- */}
        <div
          className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/10 bg-black/55 px-2.5 py-1.5 backdrop-blur"
          style={SURFACE_STYLE}
        >
          {/* 12-slot skill bar */}
          <div className="flex gap-1">
            {skills.map((s, i) => (
              <SkillSlot
                key={i}
                slot={i}
                skill={s}
                mana={mana}
                now={now}
                accent={accent}
                onCast={() => onCastSkill(i)}
              />
            ))}
          </div>

          {/* avatar */}
          <div className="mx-1 flex flex-col items-center">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-full border-2 bg-black/60"
              style={{ borderColor: accent }}
            >
              <User size={22} className="text-white/80" />
            </div>
            <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wide text-white/60">
              Lv {uiState.level}
            </span>
          </div>

          {/* 3 quick item slots (B/N/M) */}
          <div className="flex gap-1">
            {Array.from({ length: QUICK_SLOT_COUNT }, (_, i) => {
              const itemId = quick[i] ?? null;
              const def = itemId ? uiState.items.find((it) => it.id === itemId) : undefined;
              const qty = itemId ? quickSlotQty(uiState.inventory, itemId) : 0;
              return (
                <div key={i} className="relative">
                  <button
                    title={
                      def
                        ? `${def.name} (${QUICK_SLOT_LABELS[i]})`
                        : `Assign item (${QUICK_SLOT_LABELS[i]})`
                    }
                    onClick={() => {
                      if (def && qty > 0) onUseQuick(i);
                      else setPicker((p) => (p === i ? null : i));
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onAssignQuick(i, null);
                      setPicker(null);
                    }}
                    className="relative flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-white/5 transition-colors hover:border-white/40"
                    style={def && qty === 0 ? { opacity: 0.35 } : undefined}
                  >
                    {def ? (
                      <div className="absolute inset-1">
                        <ItemGlyph def={def} size={20} />
                      </div>
                    ) : (
                      <span className="text-lg font-light text-white/25">+</span>
                    )}
                    <span className="absolute bottom-0 left-1 text-[8px] font-bold text-white/50">
                      {QUICK_SLOT_LABELS[i]}
                    </span>
                    {def && qty > 1 && (
                      <span className="absolute bottom-0 right-0.5 text-[9px] font-bold tabular-nums text-white/85">
                        {qty}
                      </span>
                    )}
                  </button>

                  {/* assignment picker */}
                  {picker === i && (
                    <div
                      className="absolute bottom-12 left-1/2 z-30 w-48 -translate-x-1/2 rounded-lg border border-white/15 bg-black/90 p-1.5 backdrop-blur"
                      style={SURFACE_STYLE}
                    >
                      <div className="mb-1 flex items-center justify-between px-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-white/60">
                          Assign to {QUICK_SLOT_LABELS[i]}
                        </span>
                        <button
                          onClick={() => setPicker(null)}
                          className="text-white/40 hover:text-white"
                          aria-label="Close"
                        >
                          <X size={12} />
                        </button>
                      </div>
                      {usableItems.length === 0 ? (
                        <p className="px-1 pb-1 text-[10px] text-white/45">
                          No usable items — pick up or craft consumables first.
                        </p>
                      ) : (
                        <div className="flex max-h-40 flex-col gap-0.5 overflow-y-auto">
                          {usableItems.map(({ def: d, qty: q }) => (
                            <button
                              key={d.id}
                              onClick={() => {
                                onAssignQuick(i, d.id);
                                setPicker(null);
                              }}
                              className="flex items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-white/10"
                            >
                              <div className="h-6 w-6 shrink-0">
                                <ItemGlyph def={d} size={16} />
                              </div>
                              <span className="flex-1 truncate text-[11px] text-white/85">
                                {d.name}
                              </span>
                              <span className="text-[10px] tabular-nums text-white/45">
                                ×{q}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* menu buttons */}
          <div className="ml-1 grid grid-cols-2 gap-1">
            <BarButton label="Inventory (I)" onClick={onOpenInventory}>
              <Backpack size={14} />
            </BarButton>
            <BarButton label="Settings" onClick={onOpenSettings}>
              <Settings size={14} />
            </BarButton>
            {hasRecipes && (
              <BarButton label="Crafting" onClick={onOpenCrafting}>
                <Hammer size={14} />
              </BarButton>
            )}
            {hasMenu && (
              <BarButton label="Menu (Esc)" onClick={onOpenMenu}>
                <MenuIcon size={14} />
              </BarButton>
            )}
          </div>
        </div>

        {/* -------- mana orb (right) -------- */}
        <Orb value={mana} max={manaMax} color="#3e63dd" label="MP" />
      </div>
    </div>
  );
}

/** A classic MMO resource orb: liquid fill rises with the value. */
function Orb({
  value,
  max,
  color,
  label,
}: {
  value: number;
  max: number;
  color: string;
  label: string;
}) {
  const frac = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className="pointer-events-auto flex flex-col items-center" title={`${label} ${Math.round(value)} / ${max}`}>
      <div
        className="relative h-16 w-16 overflow-hidden rounded-full border-2 border-white/20 bg-black/70 shadow-lg"
        style={{ boxShadow: `0 0 14px ${color}55, inset 0 0 10px #000000cc` }}
      >
        {/* liquid fill */}
        <div
          className="absolute inset-x-0 bottom-0 transition-[height] duration-300"
          style={{
            height: `${frac * 100}%`,
            background: `linear-gradient(180deg, ${color}ee, ${color}88)`,
            boxShadow: `0 0 12px ${color}`,
          }}
        />
        {/* glass highlight */}
        <div
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 32% 26%, rgba(255,255,255,0.35), rgba(255,255,255,0) 42%)",
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-mono text-sm font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            {Math.round(value)}
          </span>
        </div>
      </div>
      <span className="mt-0.5 text-[9px] font-bold uppercase tracking-widest text-white/55">
        {label}
      </span>
    </div>
  );
}

function SkillSlot({
  slot,
  skill,
  mana,
  now,
  accent,
  onCast,
}: {
  slot: number;
  skill: EngineState["skills"][number];
  mana: number;
  now: number;
  accent: string;
  onCast: () => void;
}) {
  const key = slotKeyLabel(slot);
  if (!skill) {
    return (
      <div className="relative flex h-10 w-10 items-center justify-center rounded-md border border-white/10 bg-white/[0.03]">
        <span className="absolute bottom-0 left-1 text-[8px] font-bold text-white/30">{key}</span>
      </div>
    );
  }
  const Icon = CATEGORY_ICON[skill.category] ?? Sparkles;
  const remain = Math.max(0, skill.readyAt - now);
  const cooling = remain > 0;
  const coolFrac = skill.cooldown > 0 ? Math.min(1, remain / (skill.cooldown * 1000)) : 0;
  const noMana = mana < skill.manaCost;
  return (
    <button
      title={`${skill.label} — ${skill.manaCost} MP · ${skill.cooldown}s cooldown (${key})`}
      onClick={onCast}
      disabled={cooling || noMana}
      className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border transition-colors"
      style={{
        borderColor: cooling || noMana ? "rgba(255,255,255,0.12)" : `${skill.color}88`,
        background: `linear-gradient(180deg, ${skill.color}26, rgba(0,0,0,0.45))`,
        cursor: cooling || noMana ? "default" : "pointer",
      }}
    >
      <Icon
        size={18}
        style={{ color: skill.color, opacity: noMana && !cooling ? 0.35 : 1 }}
      />
      {/* cooldown sweep: dark conic wedge shrinking clockwise */}
      {cooling && (
        <div
          className="absolute inset-0"
          style={{
            background: `conic-gradient(rgba(0,0,0,0.75) ${coolFrac * 360}deg, transparent 0deg)`,
          }}
        />
      )}
      {cooling && remain >= 950 && (
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
          {Math.ceil(remain / 1000)}
        </span>
      )}
      {/* mana cost */}
      <span
        className="absolute bottom-0 right-0.5 text-[8px] font-bold tabular-nums"
        style={{ color: noMana ? "#7aa0ff" : "rgba(255,255,255,0.55)" }}
      >
        {skill.manaCost}
      </span>
      <span className="absolute bottom-0 left-1 text-[8px] font-bold text-white/60">{key}</span>
      {/* subtle ready glow */}
      {!cooling && !noMana && (
        <div
          className="pointer-events-none absolute inset-0 rounded-md"
          style={{ boxShadow: `inset 0 0 8px ${skill.color}44, 0 0 6px ${accent}22` }}
        />
      )}
    </button>
  );
}

function BarButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      title={label}
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white/70 transition-colors hover:border-white/40 hover:text-white"
    >
      {children}
    </button>
  );
}
