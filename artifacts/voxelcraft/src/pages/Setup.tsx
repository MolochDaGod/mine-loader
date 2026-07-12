import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import { WorldMap } from "@/components/WorldMap";
import { DEFAULTS } from "@/lib/voxelEngine";
import {
  AGGRESSION_LEVELS,
  defaultWorldContent,
  isDefaultContent,
  normalizeContent,
  type WorldContentConfig,
} from "@/lib/worldContent";
import { CATALOG_CATEGORIES, catalogByCategory } from "@/lib/blockCatalog";
import { RECIPES } from "@/lib/recipes";
import {
  resolveRoster,
  villagerColor,
  villageName,
  type VillagerEntry,
} from "@/lib/villagers";

/* =====================================================
   PRE-GAME WORLD SETUP
   The stage between the Lobby and Play: shows the seed's 2D overhead map
   (the exact terrain genWorld will build) plus Codex-style tabs to toggle
   which content exists in this world — block categories, armor tiers,
   weapons, items, NPC types, bosses, and AI behavior. Selections ride
   `SceneDoc.content` so they persist with the world save and relay to
   joiners in shared worlds. Quick-play in the Lobby bypasses this screen.
===================================================== */

type SetupTab = "blocks" | "armor" | "weapons" | "items" | "npcs" | "ai";

const SETUP_TABS: { id: SetupTab; label: string; icon: string }[] = [
  { id: "blocks", label: "Blocks", icon: "🧱" },
  { id: "armor", label: "Armor", icon: "🛡️" },
  { id: "weapons", label: "Weapons", icon: "⚔️" },
  { id: "items", label: "Items", icon: "🎒" },
  { id: "npcs", label: "NPCs", icon: "🧟" },
  { id: "ai", label: "AI", icon: "🧠" },
];

/** Codex-style descriptions for the block categories. */
const CATEGORY_BLURBS: Record<string, string> = {};

/** Armor tiers (mirrors the crafting catalog's `<slot>_<tier>` ids). */
const ARMOR_TIER_DEFS: { id: string; name: string; blurb: string }[] = [
  { id: "leather", name: "Leather", blurb: "Starter set — light defense from hides." },
  { id: "iron", name: "Iron", blurb: "Solid mid-tier plate — the workhorse set." },
  { id: "gold", name: "Golden", blurb: "Flashy but soft — style over stopping power." },
  { id: "diamond", name: "Diamond", blurb: "Top-tier protection — endgame plate." },
];

/** NPC / spawn toggles with Codex-style descriptions. */
const NPC_TOGGLES: {
  key: "villagers" | "animals" | "enemies" | "bosses";
  name: string;
  icon: string;
  blurb: string;
}[] = [
  {
    key: "villagers",
    name: "Villagers",
    icon: "🧑‍🌾",
    blurb: "Friendly villagers spawn around village zones — they chat and hand out quests.",
  },
  {
    key: "animals",
    name: "Animals",
    icon: "🐄",
    blurb: "Wild and domestic animals roam the surface — ambient life across every biome.",
  },
  {
    key: "enemies",
    name: "Enemies",
    icon: "🧟",
    blurb: "Hostile foes spawn at enemy camps and in the underground realm.",
  },
  {
    key: "bosses",
    name: "Bosses",
    icon: "👹",
    blurb: "The oversized boss champion guards the largest enemy camp.",
  },
];

interface WeaponEntry {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
}

function ToggleRow({
  name,
  icon,
  blurb,
  enabled,
  onToggle,
}: {
  name: string;
  icon: string;
  blurb: string;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      data-testid={`toggle-${name.toLowerCase().replace(/\s+/g, "-")}`}
      className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${
        enabled
          ? "border-card-border bg-background/50 hover:border-accent/60"
          : "border-destructive/40 bg-destructive/5 opacity-70 hover:opacity-90"
      }`}
    >
      <span className="text-lg leading-none">{icon}</span>
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate font-mono text-xs font-bold ${
            enabled ? "text-foreground" : "text-muted-foreground line-through"
          }`}
        >
          {name}
        </span>
        <span className="block truncate font-mono text-[10px] leading-tight text-muted-foreground">
          {blurb}
        </span>
      </span>
      <span
        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${
          enabled ? "bg-accent/20 text-accent" : "bg-destructive/20 text-destructive"
        }`}
      >
        {enabled ? "On" : "Off"}
      </span>
    </button>
  );
}

function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

export default function Setup() {
  const { world, scene, flushScene, currentWorld } = useGame();
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<SetupTab>("blocks");
  const [cfg, setCfg] = useState<WorldContentConfig>(
    () => normalizeContent(scene.content) ?? defaultWorldContent(),
  );
  // Villager roster: shown for per-villager enable/disable before entering.
  // `rosterDirty` gates persistence so an untouched tab never overwrites a
  // shared world's server-side roster with a stale local copy.
  const [roster, setRoster] = useState<VillagerEntry[]>(() =>
    resolveRoster(scene.villagers),
  );
  const rosterIsDefault = scene.villagers == null;
  const [rosterDirty, setRosterDirty] = useState(false);
  const toggleVillager = (id: string) => {
    setRosterDirty(true);
    setRoster((r) =>
      r.map((e) => (e.id === id ? { ...e, enabled: !e.enabled } : e)),
    );
  };

  // Weapon list: crafted weapons + forged (premium) weapons, deduped by the
  // OUTPUT item id (that's what loot/drops carry and what the gate checks).
  const weapons = useMemo<WeaponEntry[]>(() => {
    const seen = new Set<string>();
    const out: WeaponEntry[] = [];
    for (const r of RECIPES) {
      if (r.category !== "weapon" && r.category !== "forged") continue;
      if (seen.has(r.output.id)) continue;
      seen.add(r.output.id);
      out.push({
        id: r.output.id,
        name: r.output.name,
        emoji: r.output.emoji,
        blurb: r.blurb,
      });
    }
    return out;
  }, []);

  // Misc items: tools, traps and ammo (everything craftable that isn't a
  // weapon or armor), deduped by output id.
  const items = useMemo<WeaponEntry[]>(() => {
    const seen = new Set<string>();
    const out: WeaponEntry[] = [];
    for (const r of RECIPES) {
      if (r.category !== "tool" && r.category !== "trap") continue;
      if (seen.has(r.output.id)) continue;
      seen.add(r.output.id);
      out.push({
        id: r.output.id,
        name: r.output.name,
        emoji: r.output.emoji,
        blurb: r.blurb,
      });
    }
    return out;
  }, []);

  const enterWorld = () => {
    const content = normalizeContent(cfg);
    const villagers = rosterDirty ? roster : scene.villagers;
    flushScene({ ...scene, content, villagers });
    // Shared world: the scene will be replaced by the server's copy on join —
    // stash the owner's picks so Game can merge + relay them after adoption.
    // The roster rides along only when it was actually touched here.
    if (currentWorld) {
      sessionStorage.setItem(
        `vr_pending_content:${currentWorld.id}`,
        JSON.stringify(
          rosterDirty ? { content, villagers: roster } : { content },
        ),
      );
    }
    navigate("/play");
  };

  const allDefault = isDefaultContent(cfg);

  // Shared worlds carry the SERVER's seed/size (set when the world was picked
  // in the lobby) so the map previews the actual shared terrain; solo worlds
  // use the local save's seed. Older stored world blobs may lack the fields —
  // fall back to the local seed rather than showing nothing.
  const mapSeed = currentWorld?.seed ?? world.seed;
  const mapCfg = useMemo(
    () =>
      currentWorld?.chunkIdx != null
        ? { ...DEFAULTS, chunkIdx: currentWorld.chunkIdx }
        : undefined,
    [currentWorld?.chunkIdx],
  );

  return (
    <div className="min-h-screen w-full overflow-y-auto bg-background px-4 py-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest text-accent">
              World Setup
            </h1>
            <p className="font-mono text-[11px] text-muted-foreground">
              {currentWorld
                ? `${currentWorld.isPublic ? "🌍" : "🔒"} ${currentWorld.name}`
                : "🏕️ Solo world"}{" "}
              · seed {mapSeed}
            </p>
          </div>
          <button
            onClick={() => navigate("/lobby")}
            data-testid="button-back-lobby"
            className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent"
          >
            ← Back to lobby
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          {/* ---- map panel ---- */}
          <div className="rounded-xl border border-card-border bg-card/60 p-3">
            <h2 className="mb-2 font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
              Overhead Map
            </h2>
            <WorldMap
              seed={mapSeed}
              cfg={mapCfg}
              className="rounded-lg border border-card-border"
            />
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-muted-foreground">
              <span>🟡 Village</span>
              <span>🔴 Enemy camp</span>
              <span>🟣 Dungeon entrance</span>
              <span>🟤 Cavern entrance</span>
            </div>
            <p className="mt-2 font-mono text-[10px] leading-relaxed text-muted-foreground">
              This is the exact terrain this seed will generate — coastlines,
              forests, mountain ranges and every marked zone.
            </p>
          </div>

          {/* ---- content tabs ---- */}
          <div className="flex min-h-[320px] flex-col rounded-xl border border-card-border bg-card/60 p-3">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {SETUP_TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  data-testid={`tab-${t.id}`}
                  className={`rounded-md px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                    tab === t.id
                      ? "bg-accent/20 text-accent"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>

            <div className="max-h-[52vh] flex-1 space-y-1.5 overflow-y-auto pr-1">
              {tab === "blocks" &&
                CATALOG_CATEGORIES.map((cat) => (
                  <ToggleRow
                    key={cat}
                    name={cat}
                    icon="🧱"
                    blurb={
                      CATEGORY_BLURBS[cat] ??
                      `${catalogByCategory(cat).length} blocks — drops, loot and placement.`
                    }
                    enabled={!cfg.disabledBlockCategories.includes(cat)}
                    onToggle={() =>
                      setCfg((c) => ({
                        ...c,
                        disabledBlockCategories: toggleId(
                          c.disabledBlockCategories,
                          cat,
                        ),
                      }))
                    }
                  />
                ))}

              {tab === "armor" &&
                ARMOR_TIER_DEFS.map((t) => (
                  <ToggleRow
                    key={t.id}
                    name={`${t.name} Armor`}
                    icon="🛡️"
                    blurb={t.blurb}
                    enabled={!cfg.disabledArmorTiers.includes(t.id)}
                    onToggle={() =>
                      setCfg((c) => ({
                        ...c,
                        disabledArmorTiers: toggleId(c.disabledArmorTiers, t.id),
                      }))
                    }
                  />
                ))}

              {tab === "weapons" &&
                weapons.map((w) => (
                  <ToggleRow
                    key={w.id}
                    name={w.name}
                    icon={w.emoji}
                    blurb={w.blurb}
                    enabled={!cfg.disabledWeapons.includes(w.id)}
                    onToggle={() =>
                      setCfg((c) => ({
                        ...c,
                        disabledWeapons: toggleId(c.disabledWeapons, w.id),
                      }))
                    }
                  />
                ))}

              {tab === "items" &&
                items.map((it) => (
                  <ToggleRow
                    key={it.id}
                    name={it.name}
                    icon={it.emoji}
                    blurb={it.blurb}
                    enabled={!cfg.disabledItems.includes(it.id)}
                    onToggle={() =>
                      setCfg((c) => ({
                        ...c,
                        disabledItems: toggleId(c.disabledItems, it.id),
                      }))
                    }
                  />
                ))}

              {tab === "npcs" && (
                <>
                  {NPC_TOGGLES.map((n) => (
                    <ToggleRow
                      key={n.key}
                      name={n.name}
                      icon={n.icon}
                      blurb={n.blurb}
                      enabled={cfg[n.key]}
                      onToggle={() =>
                        setCfg((c) => ({ ...c, [n.key]: !c[n.key] }))
                      }
                    />
                  ))}
                  <div className="pt-2">
                    <h3 className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                      Villager Roster{" "}
                      {rosterIsDefault && !rosterDirty ? "(classic cast)" : ""}
                    </h3>
                    <p className="mb-1.5 font-mono text-[10px] leading-tight text-muted-foreground">
                      This world's named villagers — toggle who shows up.
                      Create and edit villagers in-game on the Villagers tab.
                    </p>
                    <div className="space-y-1.5">
                      {roster.length === 0 && (
                        <p className="font-mono text-[10px] text-muted-foreground">
                          No villagers in this world's roster.
                        </p>
                      )}
                      {roster.map((v) => (
                        <button
                          key={v.id}
                          onClick={() => toggleVillager(v.id)}
                          data-testid={`toggle-villager-${v.id}`}
                          className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${
                            v.enabled
                              ? "border-card-border bg-background/50 hover:border-accent/60"
                              : "border-destructive/40 bg-destructive/5 opacity-70 hover:opacity-90"
                          }`}
                        >
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-black/40 text-sm"
                            style={{ background: villagerColor(v.model) }}
                          >
                            {v.emoji}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={`block truncate font-mono text-xs font-bold ${
                                v.enabled
                                  ? "text-foreground"
                                  : "text-muted-foreground line-through"
                              }`}
                            >
                              {v.name}
                            </span>
                            <span className="block truncate font-mono text-[10px] leading-tight text-muted-foreground">
                              {v.role} · {villageName(v.homeVillage)}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${
                              v.enabled
                                ? "bg-accent/20 text-accent"
                                : "bg-destructive/20 text-destructive"
                            }`}
                          >
                            {v.enabled ? "On" : "Off"}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {tab === "ai" && (
                <>
                  <ToggleRow
                    name="Villager Chat"
                    icon="💬"
                    blurb="AI-powered villager conversations (the Villagers tab in-game)."
                    enabled={cfg.villagerChat}
                    onToggle={() =>
                      setCfg((c) => ({ ...c, villagerChat: !c.villagerChat }))
                    }
                  />
                  <div className="pt-2">
                    <h3 className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                      Enemy Aggression
                    </h3>
                    <div className="space-y-1.5">
                      {AGGRESSION_LEVELS.map((lvl) => (
                        <button
                          key={lvl.id}
                          onClick={() =>
                            setCfg((c) => ({ ...c, aggression: lvl.id }))
                          }
                          data-testid={`aggression-${lvl.id}`}
                          className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${
                            cfg.aggression === lvl.id
                              ? "border-accent/60 bg-accent/10"
                              : "border-card-border bg-background/50 hover:border-accent/40"
                          }`}
                        >
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full border ${
                              cfg.aggression === lvl.id
                                ? "border-accent bg-accent"
                                : "border-muted-foreground"
                            }`}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block font-mono text-xs font-bold text-foreground">
                              {lvl.name}
                            </span>
                            <span className="block font-mono text-[10px] text-muted-foreground">
                              {lvl.blurb}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ---- footer actions ---- */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            onClick={() => setCfg(defaultWorldContent())}
            disabled={allDefault}
            data-testid="button-reset-defaults"
            className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-accent disabled:opacity-40"
          >
            ↺ Reset to defaults
          </button>
          <div className="flex items-center gap-3">
            {!allDefault && (
              <span className="font-mono text-[10px] text-amber-400">
                Custom content rules active
              </span>
            )}
            <Button onClick={enterWorld} data-testid="button-enter-world">
              Enter World →
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
