/**
 * Known-item registry for the Creator panel's reward/loot pickers.
 *
 * Aggregates every item id the game actually recognizes — engine tools,
 * crafting materials, chest/food staples, the 250 catalog blocks (and their
 * flavour drops), and the 550-item reference catalog — into one searchable
 * list. The Creator's loot editors and the collect-objective Item Id field
 * offer these via a shared <datalist>, so authored rewards line up with real
 * game items instead of free-text typos (free text still works as a fallback).
 */
import { TOOL_ITEMS, BOLT_ITEM, MATERIALS } from "./items";
import { BLOCK_META_LIST } from "./blockCatalogMeta";
import { ITEM_CATALOG } from "./itemCatalogData";
import { inventoriableContent } from "./content";

export interface KnownItem {
  id: string;
  name: string;
  emoji: string;
  /** modelLibrary key when the item has a 3D inventory icon (tools). */
  model?: string;
  /** Where the item comes from, shown in the dropdown label. */
  group: string;
}

/** Shared <datalist> element id — rendered once by the EditorUI. */
export const KNOWN_ITEMS_DATALIST_ID = "creator-known-items";

/** Fallback emoji for reference-catalog entries, keyed by their category. */
const CATEGORY_EMOJI: Record<string, string> = {
  weapon: "🗡️",
  tool: "⛏️",
  material: "🪨",
  station: "🏭",
  structure: "🏗️",
  gear: "🛡️",
  armor: "🛡️",
  throwable: "💣",
  logistics: "🚚",
  block: "🧱",
  item: "📦",
  "ui-action": "🔘",
  "projectile-fx": "✨",
};

/** Turn a slug into a Title Case display name. */
function humanize(slug: string): string {
  return slug
    .split(/[-_/]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

// Game items obtainable in play that live outside items.ts registries
// (starting-kit blocks, chest food, the default reward currency).
const EXTRA_GAME_ITEMS: Omit<KnownItem, "group">[] = [
  { id: "gold", name: "Gold", emoji: "🪙" },
  { id: "bread", name: "Bread", emoji: "🍞" },
  { id: "apple", name: "Apple", emoji: "🍎" },
  { id: "torch", name: "Torch", emoji: "🔦" },
  { id: "water_bucket", name: "Water Bucket", emoji: "🪣" },
  { id: "grass_block", name: "Grass Block", emoji: "🟩" },
  { id: "dirt", name: "Dirt", emoji: "🟫" },
];

function buildKnownItems(): KnownItem[] {
  const out: KnownItem[] = [];
  const seen = new Set<string>();
  const push = (it: KnownItem) => {
    if (!it.id || seen.has(it.id)) return;
    seen.add(it.id);
    out.push(it);
  };

  // 1) Real game items first, so they win any id collision with the
  //    reference catalog (these are the ids missions/crafting recognize).
  for (const e of EXTRA_GAME_ITEMS) push({ ...e, group: "Game Items" });
  push({ id: BOLT_ITEM.id, name: BOLT_ITEM.name, emoji: BOLT_ITEM.emoji, group: "Game Items" });
  for (const t of TOOL_ITEMS)
    push({ id: t.id, name: t.name, emoji: t.emoji, model: t.model, group: "Game Items" });
  for (const [id, m] of Object.entries(MATERIALS))
    push({ id, name: m.name, emoji: m.emoji, group: "Game Items" });

  // 2) Catalog blocks (mineable/placeable `cat:<id>` stacks) + the flavour
  //    materials their drop tables can roll.
  const flavourDrops: KnownItem[] = [];
  for (const b of BLOCK_META_LIST) {
    push({ id: `cat:${b.id}`, name: b.name, emoji: "🧱", group: "Catalog Blocks" });
    for (const d of b.resources.drops) {
      if (!d.item.startsWith("cat:") && !seen.has(d.item)) {
        seen.add(d.item);
        flavourDrops.push({
          id: d.item,
          name: humanize(d.item),
          emoji: "📦",
          group: "Block Drops",
        });
      }
    }
  }
  out.push(...flavourDrops);

  // 3) The reference item catalog (550 entries, `<pack>/<slug>` ids).
  for (const c of ITEM_CATALOG)
    push({
      id: c.id,
      name: c.name,
      emoji: CATEGORY_EMOJI[c.category] ?? "📦",
      group: "Item Catalog",
    });

  // 4) Content SSOT inventoriable ids (recipes, orphan models, cosmetics) not
  //    already covered above — so Creator loot pickers can grant anything.
  for (const d of inventoriableContent()) {
    push({
      id: d.id,
      name: d.name,
      emoji: d.emoji,
      model: d.model ?? undefined,
      group: "Content SSOT",
    });
  }

  return out;
}

/** Every known item id, game items first, deduped. Built once at module load. */
export const KNOWN_ITEMS: KnownItem[] = buildKnownItems();

const BY_ID = new Map(KNOWN_ITEMS.map((it) => [it.id, it]));

/** Look up a known item by exact id (trimmed). Undefined for free-text ids. */
export function knownItem(id: string): KnownItem | undefined {
  return BY_ID.get(id.trim());
}
