/**
 * Attached character MainPanel for production Nexus (Mine-Loader) era:
 * arena, boss fights, survival — hotkey C (same contract as Flare MainPanel).
 *
 * Uses runs/dist race meshes under assets/models/races when available.
 */

import { useEffect, useState, type ReactNode } from "react";
import { useGame } from "@/hooks/useGame";
import { totalDefense } from "@/lib/items";

export type NexusPanelKey =
  | "equipment"
  | "attributes"
  | "skills"
  | "inventory"
  | "quests";

const PANELS: { key: NexusPanelKey; label: string }[] = [
  { key: "equipment", label: "Equipment" },
  { key: "attributes", label: "Attributes" },
  { key: "skills", label: "Skills" },
  { key: "inventory", label: "Inventory" },
  { key: "quests", label: "Quests" },
];

const THEME = {
  bg: "#0d0908",
  panel: "#1a120c",
  border: "#3a2a1a",
  gold: "#c9a04e",
  text: "#e8dec2",
  muted: "#9a8e7a",
};

interface Props {
  open: boolean;
  onClose: () => void;
  activeTab?: NexusPanelKey;
  onActiveTabChange?: (t: NexusPanelKey) => void;
  /** Context label: Arena · Boss · Survival · PvP */
  contextLabel?: string;
}

export function NexusMainPanel({
  open,
  onClose,
  activeTab: controlledTab,
  onActiveTabChange,
  contextLabel = "Nexus",
}: Props) {
  const { player, inventory, equipment, quests, world } = useGame();
  const [tab, setTab] = useState<NexusPanelKey>(controlledTab ?? "equipment");

  useEffect(() => {
    if (controlledTab) setTab(controlledTab);
  }, [controlledTab]);

  if (!open) return null;

  const def = totalDefense(equipment);
  const setPanel = (k: NexusPanelKey) => {
    setTab(k);
    onActiveTabChange?.(k);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0,0,0,0.55)",
        pointerEvents: "auto",
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(920px, 96vw)",
          maxHeight: "88vh",
          overflow: "auto",
          background: THEME.panel,
          border: `1px solid ${THEME.border}`,
          borderRadius: 10,
          boxShadow: "0 20px 60px rgba(0,0,0,0.65)",
          color: THEME.text,
          fontFamily: "Cinzel, serif",
        }}
      >
        <header
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "12px 16px",
            borderBottom: `1px solid ${THEME.border}`,
            background: THEME.bg,
          }}
        >
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: 10,
                letterSpacing: "0.2em",
                textTransform: "uppercase",
                color: THEME.gold,
              }}
            >
              Grudge Studio · {contextLabel}
            </div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>
              {player.name || "Explorer"} · Lv {player.level}
            </div>
            <div style={{ fontSize: 11, color: THEME.muted }}>
              {world.biome} · seed {world.seed} · chunk {world.chunkIdx} · DEF {def}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "transparent",
              border: `1px solid ${THEME.border}`,
              color: THEME.gold,
              padding: "6px 12px",
              borderRadius: 4,
              cursor: "pointer",
              letterSpacing: "0.1em",
              fontSize: 11,
            }}
          >
            Close · C
          </button>
        </header>

        <nav
          style={{
            display: "flex",
            gap: 4,
            padding: "8px 12px",
            borderBottom: `1px solid ${THEME.border}`,
            flexWrap: "wrap",
          }}
        >
          {PANELS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPanel(p.key)}
              style={{
                padding: "6px 12px",
                borderRadius: 4,
                border: `1px solid ${tab === p.key ? THEME.gold : THEME.border}`,
                background: tab === p.key ? "rgba(201,160,78,0.12)" : "transparent",
                color: tab === p.key ? THEME.gold : THEME.muted,
                cursor: "pointer",
                fontSize: 11,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
              }}
            >
              {p.label}
            </button>
          ))}
        </nav>

        <div style={{ padding: 16, minHeight: 240 }}>
          {tab === "equipment" && (
            <Section title="Loadout">
              <Row label="Helm" value={equipment.helmet?.name ?? "—"} />
              <Row label="Chest" value={equipment.chest?.name ?? "—"} />
              <Row label="Legs" value={equipment.legs?.name ?? "—"} />
              <Row label="Boots" value={equipment.boots?.name ?? "—"} />
              <p style={{ fontSize: 12, color: THEME.muted, marginTop: 12 }}>
                Race mesh pack: <code>assets/models/races/*</code> (from runs/dist). Arena /
                boss / survival share this panel.
              </p>
            </Section>
          )}
          {tab === "attributes" && (
            <Section title="Vitals">
              <Row label="Health" value={`${Math.round(player.health)} / ${player.maxHealth}`} />
              <Row label="Hunger" value={`${Math.round(player.hunger)} / ${player.maxHunger}`} />
              <Row label="XP" value={`${player.xp} / ${player.xpToNext}`} />
              <Row label="Defense" value={String(def)} />
            </Section>
          )}
          {tab === "skills" && (
            <Section title="Weapon skill hotkeys (vfxgrudge)">
              <p style={{ fontSize: 12, color: THEME.muted, lineHeight: 1.5 }}>
                Skill bar <strong>1–0</strong> and combat keys map to Fantasy VFX Sandbox effects
                (fireball, getsuga slash, chain lightning, moon beam, frost wave…). GLBs live under{" "}
                <code>models/vfx/</code>. Magic weapons unlock the spell bar in Play.
              </p>
              <ul style={{ fontSize: 12, color: THEME.text, lineHeight: 1.7, paddingLeft: 18 }}>
                <li>1 Fireball · 2 Getsuga Slash · 3 Chain Lightning</li>
                <li>4 Moon Beam · 5 Frost Wave · 6 Poison Cloud</li>
                <li>7 Inferno · 8 Ice/Lightning Burst · 9 Arcane Swirl · 0 Fire Aura</li>
              </ul>
            </Section>
          )}
          {tab === "inventory" && (
            <Section title={`Bag (${inventory.filter((i) => i.count > 0 && i.id !== "__empty__").length})`}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
                  gap: 6,
                }}
              >
                {inventory
                  .filter((i) => i.count > 0 && i.id !== "__empty__")
                  .slice(0, 24)
                  .map((i) => (
                    <div
                      key={`${i.id}-${i.name}`}
                      style={{
                        border: `1px solid ${THEME.border}`,
                        borderRadius: 4,
                        padding: "6px 8px",
                        fontSize: 11,
                      }}
                    >
                      <span style={{ marginRight: 4 }}>{i.emoji}</span>
                      {i.name} ×{i.count}
                    </div>
                  ))}
              </div>
            </Section>
          )}
          {tab === "quests" && (
            <Section title="Quests">
              {quests.length === 0 && (
                <p style={{ color: THEME.muted, fontSize: 12 }}>No active quests.</p>
              )}
              {quests.map((q) => (
                <div key={q.id} style={{ marginBottom: 8, fontSize: 12 }}>
                  <strong style={{ color: THEME.gold }}>{q.title}</strong>
                  <span style={{ color: THEME.muted }}>
                    {" "}
                    · {q.completed ? "done" : q.accepted ? "active" : "locked"}
                    {q.goal != null ? ` · ${q.progress ?? 0}/${q.goal}` : ""}
                  </span>
                </div>
              ))}
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3
        style={{
          margin: "0 0 10px",
          fontSize: 12,
          letterSpacing: "0.16em",
          textTransform: "uppercase",
          color: THEME.gold,
        }}
      >
        {title}
      </h3>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        fontSize: 13,
        padding: "4px 0",
        borderBottom: `1px solid ${THEME.border}`,
      }}
    >
      <span style={{ color: THEME.muted }}>{label}</span>
      <span>{value}</span>
    </div>
  );
}

/** Hotkey C toggles panel (when not typing). */
export function useNexusMainPanelHotkeys(
  open: boolean,
  setOpen: (v: boolean | ((b: boolean) => boolean)) => void,
) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.code === "KeyC" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.code === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);
}
