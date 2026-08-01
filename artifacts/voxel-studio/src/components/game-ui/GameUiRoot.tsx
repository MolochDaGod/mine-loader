import { useCallback, useEffect, useState } from "react";
import { Backpack, Settings, Menu as MenuIcon, Hammer, X } from "lucide-react";
import { HudLayer } from "./HudLayer";
import { MmoHud } from "./MmoHud";
import { ShooterHud } from "./ShooterHud";
import { InventoryPanel } from "./InventoryPanel";
import { CharacterPanel } from "./CharacterPanel";
import { CraftingPanel } from "./CraftingPanel";
import { SettingsPanel } from "./SettingsPanel";
import { MenuOverlay } from "./MenuOverlay";
import { type GameUiApi } from "@/game-ui/useGameUi";
import { type UsePlan } from "@/game-ui/itemUse";
import { availableRecipes } from "@/game-ui/crafting";
import { type EngineHudValues } from "@/game-ui/types";
import type { EngineState } from "@/engine/Engine";
import {
  assignQuickSlot,
  loadQuickSlots,
  quickSlotUseIndex,
  saveQuickSlots,
  type QuickSlots,
} from "@/game-ui/quickSlots";
import {
  getTheme,
  themeStyle,
  HEADING_STYLE,
  SURFACE_STYLE,
} from "@/game-ui/themes";

type Panel = "none" | "loadout" | "crafting" | "settings";

export function GameUiRoot({
  ui,
  engine,
  engineState,
  onCastSkill,
  onQuit,
  onUseItem,
  onCrafted,
}: {
  ui: GameUiApi;
  engine: EngineHudValues;
  /** Full engine snapshot — enables the MMO bottom bar in play mode. */
  engineState?: EngineState;
  /** Cast the skill in bar slot N (play mode; engine gates mana/cooldown). */
  onCastSkill?: (slot: number) => void;
  onQuit?: () => void;
  /** Drive the engine-owned side of an item use (player heal + onUse VFX). */
  onUseItem?: (plan: UsePlan) => void;
  /** Notified after each successful craft (advances crafting-tutorial quests). */
  onCrafted?: (recipeId: string) => void;
}) {
  const [panel, setPanel] = useState<Panel>("none");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [quick, setQuick] = useState<QuickSlots>(() => loadQuickSlots());
  const { state } = ui;
  const hasRecipes = availableRecipes(state).length > 0;

  const handleUse = useCallback(
    (index: number) => {
      const plan = ui.useItem(index);
      if (plan) onUseItem?.(plan);
    },
    [ui, onUseItem],
  );

  const handleAssignQuick = useCallback((slot: number, itemId: string | null) => {
    setQuick((q) => {
      const next = assignQuickSlot(q, slot, itemId);
      saveQuickSlots(next);
      return next;
    });
  }, []);

  const handleUseQuick = useCallback(
    (slot: number) => {
      const itemId = quick[slot];
      if (!itemId) return;
      const index = quickSlotUseIndex(state.inventory, itemId);
      if (index !== null) handleUse(index);
    },
    [quick, state.inventory, handleUse],
  );

  // The MMO bar owns the bottom of the screen in play mode (not strategy —
  // RTS/MOBA have their own command UI and no personal mana/skills).
  const mmoActive =
    !!engineState && engineState.mode === "play" && !engineState.strategy.active;

  const open = useCallback((p: Panel) => {
    if (document.pointerLockElement) document.exitPointerLock();
    setPanel(p);
    setMenuId(null);
  }, []);

  const pauseMenu = state.menus.find((m) => m.kind === "pause") ?? state.menus[0];

  // keyboard shortcuts: I/C → loadout, P → settings, Esc → close panels
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "i" || e.key === "I") {
        e.preventDefault();
        setPanel((p) => (p === "loadout" ? "none" : "loadout"));
        if (document.pointerLockElement) document.exitPointerLock();
      } else if (e.key === "c" || e.key === "C") {
        // C opens the crafting table directly (I remains inventory/loadout).
        e.preventDefault();
        setPanel((p) => (p === "crafting" ? "none" : "crafting"));
        if (document.pointerLockElement) document.exitPointerLock();
      } else if (e.key === "Escape") {
        setPanel("none");
        setMenuId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const menu = menuId ? state.menus.find((m) => m.id === menuId) : null;

  const handleMenuButton = (id: string) => {
    if (id === "resume") setMenuId(null);
    else if (id === "settings") {
      setMenuId(null);
      open("settings");
    } else if (id === "quit") {
      setMenuId(null);
      onQuit?.();
    }
  };

  const theme = getTheme(state.theme);
  // `display: contents` keeps positioning unchanged (absolute children resolve
  // against the original containing block) while still cascading the theme
  // font + CSS vars to every descendant surface.
  const themeWrap: React.CSSProperties = {
    display: "contents",
    ...themeStyle(theme, state.accent),
  };

  return (
    <div style={themeWrap}>
      <HudLayer state={state} engine={engine} hideHotbar={mmoActive} />

      {/* Destiny-style ability cluster (grenade/super/charge) — play mode */}
      {mmoActive && engineState && <ShooterHud shooter={engineState.shooter} />}

      {/* MMO bottom bar (play mode): orbs, skill bar, quick items, menus */}
      {mmoActive && engineState && (
        <MmoHud
          engineState={engineState}
          uiState={state}
          accent={state.accent}
          onCastSkill={(slot) => onCastSkill?.(slot)}
          quick={quick}
          onAssignQuick={handleAssignQuick}
          onUseQuick={handleUseQuick}
          onOpenInventory={() => open(panel === "loadout" ? "none" : "loadout")}
          onOpenCrafting={() => open(panel === "crafting" ? "none" : "crafting")}
          onOpenSettings={() => open(panel === "settings" ? "none" : "settings")}
          onOpenMenu={() => {
            if (document.pointerLockElement) document.exitPointerLock();
            setMenuId((m) => (m ? null : (pauseMenu?.id ?? null)));
            setPanel("none");
          }}
          hasRecipes={hasRecipes}
          hasMenu={!!pauseMenu}
          hotkeysEnabled={panel === "none" && !menuId}
        />
      )}

      {/* panel toggles (side rail) — the MMO bar replaces these in play mode */}
      {!mmoActive && (
      <div className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2">
        <ToolButton
          label="Inventory (I)"
          active={panel === "loadout"}
          onClick={() => open(panel === "loadout" ? "none" : "loadout")}
          accent={state.accent}
        >
          <Backpack size={18} />
        </ToolButton>
        {hasRecipes && (
          <ToolButton
            label="Crafting"
            active={panel === "crafting"}
            onClick={() => open(panel === "crafting" ? "none" : "crafting")}
            accent={state.accent}
          >
            <Hammer size={18} />
          </ToolButton>
        )}
        <ToolButton
          label="Settings"
          active={panel === "settings"}
          onClick={() => open(panel === "settings" ? "none" : "settings")}
          accent={state.accent}
        >
          <Settings size={18} />
        </ToolButton>
        {pauseMenu && (
          <ToolButton
            label="Menu"
            active={menuId !== null}
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock();
              setMenuId((m) => (m ? null : pauseMenu.id));
              setPanel("none");
            }}
            accent={state.accent}
          >
            <MenuIcon size={18} />
          </ToolButton>
        )}
      </div>
      )}

      {/* loadout overlay: character + inventory side by side */}
      {panel === "loadout" && (
        <PanelShell title={state.title} accent={state.accent} onClose={() => setPanel("none")}>
          <div className="grid gap-6 md:grid-cols-2">
            <CharacterPanel
              state={state}
              stats={ui.stats}
              equipFromInventory={ui.equipFromInventory}
              unequip={ui.unequip}
              itemById={ui.itemById}
            />
            <InventoryPanel
              state={state}
              moveInventory={ui.moveInventory}
              equipFromInventory={ui.equipFromInventory}
              itemById={ui.itemById}
              onUse={handleUse}
            />
          </div>
        </PanelShell>
      )}

      {panel === "crafting" && (
        <PanelShell title={state.title} accent={state.accent} onClose={() => setPanel("none")}>
          <div className="grid gap-6 md:grid-cols-2">
            <CraftingPanel
              state={state}
              itemById={ui.itemById}
              craft={(recipeId) => {
                const ok = ui.craft(recipeId);
                if (ok) onCrafted?.(recipeId);
                return ok;
              }}
            />
            <InventoryPanel
              state={state}
              moveInventory={ui.moveInventory}
              equipFromInventory={ui.equipFromInventory}
              itemById={ui.itemById}
              onUse={handleUse}
            />
          </div>
        </PanelShell>
      )}

      {panel === "settings" && (
        <PanelShell title={state.title} accent={state.accent} onClose={() => setPanel("none")}>
          <SettingsPanel state={state} setSetting={ui.setSetting} />
        </PanelShell>
      )}

      {menu && (
        <MenuOverlay
          menu={menu}
          accent={state.accent}
          onButton={handleMenuButton}
          onClose={() => setMenuId(null)}
        />
      )}
    </div>
  );
}

function ToolButton({
  label,
  active,
  accent,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  accent: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      title={label}
      onClick={onClick}
      className={`flex h-10 w-10 items-center justify-center rounded-lg border backdrop-blur transition-colors ${
        active
          ? "border-transparent text-white"
          : "border-border bg-card/80 text-muted-foreground hover:text-foreground"
      }`}
      style={active ? { background: accent } : undefined}
    >
      {children}
    </button>
  );
}

function PanelShell({
  title,
  accent,
  onClose,
  children,
}: {
  title: string;
  accent: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/70 p-6 backdrop-blur-sm">
      <div
        className="relative max-h-[90%] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card/95 p-6 shadow-2xl"
        style={SURFACE_STYLE}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2
            className="text-lg font-bold tracking-tight"
            style={{ color: accent, ...HEADING_STYLE }}
          >
            {title}
          </h2>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
