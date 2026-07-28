import { useEffect, useRef, useState } from "react";
import { useGame } from "@/hooks/useGame";
import {
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  BOLT_RECIPE,
  BOLT_CRAFT_YIELD,
  canCraftBolts,
  craftBolts,
  countBolts,
  countItem,
  isEmptySlot,
} from "@/lib/items";
import { useModelIcon } from "@/lib/modelIcon";
import type { InventoryItem } from "@/lib/gameTypes";
import { MmoButton, MmoSlot, MmoTheme } from "@/components/mmo/MmoChrome";
import { formatItemInfo, formatRecipeNeed, hotbarBind } from "@/lib/itemInfo";
import { GameIcon } from "@/components/GameIcon";
import "@/components/mmo/mmo-ui.css";
import "@/components/play/play-hud.css";

function Slot({
  item,
  active,
  onClick,
  index,
}: {
  item?: InventoryItem;
  active?: boolean;
  onClick?: () => void;
  index?: number;
}) {
  const live = item && !isEmptySlot(item) ? item : undefined;
  const icon = useModelIcon(live?.model);
  const tip = formatItemInfo(live, {
    slotLabel: typeof index === "number" ? `Hotbar ${index + 1}` : "Bag",
    bind: typeof index === "number" ? hotbarBind(index) : undefined,
  });
  return (
    <MmoSlot
      inventory
      active={active}
      count={live?.count}
      title={tip.plain}
      index={index}
      onClick={onClick}
    >
      {live &&
        (icon ? (
          <img
            src={icon}
            alt=""
            className="h-[75%] w-[75%] object-contain drop-shadow"
            draggable={false}
          />
        ) : (
          <span className="text-xl leading-none drop-shadow">{live.emoji}</span>
        ))}
    </MmoSlot>
  );
}

/** Selected-item inspect strip under backpack / hotbar. */
function ItemInspect({ item }: { item?: InventoryItem }) {
  if (!item || isEmptySlot(item)) {
    return (
      <div className="rounded-md border border-amber-900/30 bg-black/30 px-2.5 py-2 font-mono text-[10px] text-muted-foreground">
        Select a bag or hotbar item for stats, damage, and use hints.
      </div>
    );
  }
  const info = formatItemInfo(item);
  return (
    <div className="rounded-md border border-amber-700/40 bg-gradient-to-b from-amber-950/40 to-black/40 px-2.5 py-2">
      <div className="flex items-start gap-2">
        <span className="text-2xl leading-none drop-shadow">{item.emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-mono text-xs font-black text-amber-100">
            {info.title}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px]">
            {info.lines.map((l, i) => (
              <span
                key={i}
                className={
                  l.tone === "good"
                    ? "text-emerald-300"
                    : l.tone === "bad"
                      ? "text-red-300"
                      : l.tone === "warn"
                        ? "text-amber-300"
                        : "text-muted-foreground"
                }
              >
                {l.label ? `${l.label} ${l.text}` : l.text}
              </span>
            ))}
          </div>
        </div>
        {item.count > 1 && (
          <span className="font-mono text-xs font-black tabular-nums text-amber-200/80">
            ×{item.count}
          </span>
        )}
      </div>
    </div>
  );
}

/** A single recipe ingredient: emoji, name, and an owned/needed badge that goes
 *  green when satisfied and red when the player is short. */
function Ingredient({
  emoji,
  name,
  need,
  have,
}: {
  emoji: string;
  name: string;
  need: number;
  have: number;
}) {
  const ok = have >= need;
  return (
    <div
      title={`${name}: ${have}/${need}`}
      className={`flex flex-col items-center gap-0.5 rounded-md border-2 bg-black/30 px-2 py-1.5 ${
        ok ? "border-black/40" : "border-destructive/60"
      }`}
    >
      <span className="text-2xl leading-none">{emoji}</span>
      <span
        className={`font-mono text-[10px] font-black tabular-nums ${
          ok ? "text-foreground" : "text-destructive"
        }`}
      >
        {have}/{need}
      </span>
    </div>
  );
}

export function InventoryPanel() {
  const {
    inventory,
    heldSlot,
    setHeldSlot,
    setInventory,
    equipment,
    unequipArmor,
    cosmetics,
    unequipCosmetic,
    totalDefense,
  } = useGame();
  // Always render HOTBAR_SIZE cells so empty slots stay clickable/visible.
  const hotbar = Array.from(
    { length: HOTBAR_SIZE },
    (_, i) => inventory[i] as InventoryItem | undefined,
  );
  const rest = inventory.slice(HOTBAR_SIZE);
  const emptyMain = Math.max(0, INVENTORY_SIZE - rest.length);

  const craftable = canCraftBolts(inventory);
  const boltCount = countBolts(inventory);
  // How many full crafts the player's current materials allow.
  const maxCrafts = BOLT_RECIPE.reduce(
    (min, r) => Math.min(min, Math.floor(countItem(inventory, r.id) / r.count)),
    Infinity,
  );
  const maxCraftable = Number.isFinite(maxCrafts) ? maxCrafts : 0;

  // Brief "+N ➳" flash after a successful craft for satisfying feedback.
  const [flash, setFlash] = useState(0);
  const [inspect, setInspect] = useState<InventoryItem | undefined>(undefined);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );
  const doCraft = (times: number) => {
    if (times <= 0) return;
    setInventory((inv) => {
      let next = inv;
      let made = 0;
      for (let k = 0; k < times && canCraftBolts(next); k++) {
        next = craftBolts(next);
        made++;
      }
      if (made > 0) {
        setFlash(made * BOLT_CRAFT_YIELD);
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => setFlash(0), 1100);
      }
      return next;
    });
  };

  return (
    <MmoTheme>
    <div className="mmo-panel flex flex-col gap-4 p-3">
      {/* Paper-doll equipment — production equip UI */}
      <section>
        <h3 className="mb-2 flex items-center justify-between font-mono text-xs font-bold uppercase tracking-wider text-amber-200/80">
          <span className="flex items-center gap-1.5">
            <span>🛡️</span> Equipment
          </span>
          <span className="text-[10px] font-black text-amber-100/60">
            DEF {totalDefense ?? 0}
          </span>
        </h3>
        <div className="grid grid-cols-4 gap-1.5 rounded-md border border-amber-900/40 bg-black/35 p-2">
          {(["helmet", "chest", "legs", "boots"] as const).map((slot) => {
            const piece = equipment?.[slot];
            return (
              <button
                key={slot}
                type="button"
                title={piece ? `${piece.name} · click to unequip` : `Empty ${slot}`}
                onClick={() => {
                  if (piece) unequipArmor?.(slot);
                }}
                className="flex aspect-square flex-col items-center justify-center rounded border border-amber-900/50 bg-black/40 p-1 transition hover:border-amber-500/50"
              >
                <span className="text-lg leading-none">
                  {piece?.emoji ?? "·"}
                </span>
                <span className="mt-0.5 truncate text-[8px] uppercase text-amber-100/45">
                  {slot.slice(0, 4)}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex gap-1.5">
          {(["hat", "back"] as const).map((slot) => {
            const piece = cosmetics?.[slot];
            return (
              <button
                key={slot}
                type="button"
                title={piece ? piece.name : `Cosmetic ${slot}`}
                onClick={() => {
                  if (piece) unequipCosmetic?.(slot);
                }}
                className="flex flex-1 items-center justify-center gap-1 rounded border border-amber-900/40 bg-black/30 px-2 py-1 font-mono text-[10px] text-amber-100/70"
              >
                <span>{piece?.emoji ?? "·"}</span>
                <span className="uppercase">{slot}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-1 font-mono text-[9px] text-muted-foreground">
          Equip armor at the forge · unequip from these slots · third-person body shows gear
        </p>
      </section>

      {/* Crafting bench — bolt recipe (full grid/book → forge E) */}
      <section>
        <h3 className="mb-2 flex items-center justify-between font-mono text-xs font-bold uppercase tracking-wider text-amber-200/80">
          <span className="flex items-center gap-1.5">
            <GameIcon name="build" size={14} fallback="⚒️" />
            Quick craft
          </span>
          <span className="text-[9px] font-bold normal-case tracking-normal text-muted-foreground">
            Full book · forge E
          </span>
        </h3>
        <div className="relative overflow-hidden rounded-md border border-amber-900/40 bg-black/40 p-3 shadow-inner">
          {/* success flash */}
          {flash > 0 && (
            <div
              key={flash}
              className="pointer-events-none absolute right-3 top-2 animate-[craftpop_1.1s_ease-out_forwards] font-mono text-sm font-black text-accent drop-shadow"
            >
              +{flash} ➳
            </div>
          )}

          <div className="flex items-center justify-center gap-2">
            <div className="flex items-center gap-1.5">
              {BOLT_RECIPE.map((r, i) => {
                const have = countItem(inventory, r.id);
                const tip = formatRecipeNeed(r.name, have, r.count);
                return (
                  <div key={r.id} className="flex items-center gap-1.5">
                    {i > 0 && (
                      <span className="font-mono text-sm font-black text-muted-foreground">
                        +
                      </span>
                    )}
                    <Ingredient
                      emoji={r.emoji}
                      name={r.name}
                      need={r.count}
                      have={have}
                    />
                    <span className="sr-only">{tip.plain}</span>
                  </div>
                );
              })}
            </div>

            <span className="px-0.5 font-mono text-lg font-black text-accent">→</span>

            {/* output */}
            <div
              className="flex flex-col items-center gap-0.5 rounded-md border-2 border-accent/50 bg-accent/10 px-2 py-1.5"
              title={`Crossbow bolts ×${BOLT_CRAFT_YIELD}`}
            >
              <span className="text-2xl leading-none">➳</span>
              <span className="font-mono text-[10px] font-black tabular-nums text-accent">
                ×{BOLT_CRAFT_YIELD}
              </span>
            </div>
          </div>

          {/* quiver readout */}
          <div className="mt-2.5 flex items-center justify-between rounded-md bg-black/25 px-2.5 py-1">
            <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
              In quiver
            </span>
            <span className="font-mono text-xs font-black text-foreground">
              ➳ {boltCount}
            </span>
          </div>

          {/* actions */}
          <div className="mt-2 flex gap-2">
            <MmoButton
              onClick={() => doCraft(1)}
              disabled={!craftable}
              className="flex-1"
            >
              Craft Bolts
            </MmoButton>
            <MmoButton
              onClick={() => doCraft(maxCraftable)}
              disabled={maxCraftable < 2}
              title={
                maxCraftable >= 2
                  ? `Craft ${maxCraftable}× (${maxCraftable * BOLT_CRAFT_YIELD} bolts)`
                  : undefined
              }
            >
              All{maxCraftable >= 2 ? ` ×${maxCraftable}` : ""}
            </MmoButton>
          </div>

          {!craftable && (
            <p className="mt-1.5 text-center font-mono text-[10px] text-destructive/90">
              Gather an Oak Log and Stone to craft bolts.
            </p>
          )}
        </div>
      </section>

      {/* Inspect — stats for last clicked bag/hotbar item */}
      <section>
        <h3 className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          <GameIcon name="inventory" size={12} fallback="📦" />
          Item info
        </h3>
        <ItemInspect item={inspect ?? inventory[heldSlot]} />
      </section>

      {/* Backpack */}
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <GameIcon name="loot" size={14} fallback="🎒" />
          Backpack
        </h3>
        <div className="grid grid-cols-9 gap-1.5">
          {rest.map((item) => (
            <Slot
              key={item.id}
              item={item}
              onClick={() => setInspect(item)}
            />
          ))}
          {Array.from({ length: emptyMain }).map((_, i) => (
            <Slot key={`e${i}`} />
          ))}
        </div>
      </section>

      {/* Hotbar */}
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-accent">
          <GameIcon name="action-bar" size={14} fallback="⌨️" />
          Hotbar · 1–9
        </h3>
        <div className="grid grid-cols-9 gap-1.5">
          {hotbar.map((item, i) => (
            <Slot
              key={`hb${i}`}
              item={item}
              index={i}
              active={i === heldSlot}
              onClick={() => {
                setHeldSlot(i);
                if (item && !isEmptySlot(item)) setInspect(item);
              }}
            />
          ))}
        </div>
        <p className="mt-1.5 font-mono text-[10px] text-amber-100/50">
          Select a slot (1–9 / scroll). Blocks place with LMB in Play; pick/shovel/axe
          harvest; swords fight. E at a forge opens the crafting bench.
        </p>
      </section>
    </div>
    </MmoTheme>
  );
}
