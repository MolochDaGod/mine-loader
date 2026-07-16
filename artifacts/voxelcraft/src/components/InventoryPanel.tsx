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

function Slot({
  item,
  active,
  onClick,
}: {
  item?: InventoryItem;
  active?: boolean;
  onClick?: () => void;
}) {
  const live = item && !isEmptySlot(item) ? item : undefined;
  const icon = useModelIcon(live?.model);
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      title={live?.name}
      className={`group relative flex aspect-square items-center justify-center rounded-md border-2 bg-gradient-to-br from-black/10 to-black/40 transition-all ${
        active
          ? "border-accent shadow-[0_0_0_1px_var(--color-accent),0_0_12px_-2px_var(--color-accent)]"
          : "border-black/40"
      } ${onClick ? "hover:-translate-y-0.5 hover:border-accent/70 active:translate-y-0" : ""}`}
    >
      {live &&
        (icon ? (
          <img
            src={icon}
            alt=""
            className="h-full w-full object-contain p-0.5 transition-transform group-hover:scale-110 [image-rendering:auto]"
          />
        ) : (
          <span className="text-xl leading-none transition-transform group-hover:scale-110">
            {live.emoji}
          </span>
        ))}
      {live && live.count > 1 && (
        <span className="absolute bottom-0 right-0 rounded-tl-md rounded-br-[3px] bg-black/70 px-1 font-mono text-[10px] font-black leading-tight text-white">
          {live.count}
        </span>
      )}
    </Tag>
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
  const { inventory, heldSlot, setHeldSlot, setInventory } = useGame();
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
    <div className="flex flex-col gap-4">
      {/* Crafting bench */}
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-accent">
          <span>⚒️</span> Crafting
        </h3>
        <div className="relative overflow-hidden rounded-xl border border-accent/30 bg-gradient-to-br from-card/60 to-black/30 p-3 shadow-inner">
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
              {BOLT_RECIPE.map((r, i) => (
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
                    have={countItem(inventory, r.id)}
                  />
                </div>
              ))}
            </div>

            <span className="px-0.5 font-mono text-lg font-black text-accent">→</span>

            {/* output */}
            <div className="flex flex-col items-center gap-0.5 rounded-md border-2 border-accent/50 bg-accent/10 px-2 py-1.5">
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
            <button
              onClick={() => doCraft(1)}
              disabled={!craftable}
              className="btn-pop flex-1 bg-primary px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-wide text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              Craft Bolts
            </button>
            <button
              onClick={() => doCraft(maxCraftable)}
              disabled={maxCraftable < 2}
              title={
                maxCraftable >= 2
                  ? `Craft ${maxCraftable}× (${maxCraftable * BOLT_CRAFT_YIELD} bolts)`
                  : undefined
              }
              className="btn-pop bg-card px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-wide text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              All{maxCraftable >= 2 ? ` ×${maxCraftable}` : ""}
            </button>
          </div>

          {!craftable && (
            <p className="mt-1.5 text-center font-mono text-[10px] text-destructive/90">
              Gather an Oak Log and Stone to craft bolts.
            </p>
          )}
        </div>
      </section>

      {/* Backpack */}
      <section>
        <h3 className="mb-2 font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Backpack
        </h3>
        <div className="grid grid-cols-9 gap-1">
          {rest.map((item) => (
            <Slot key={item.id} item={item} />
          ))}
          {Array.from({ length: emptyMain }).map((_, i) => (
            <Slot key={`e${i}`} />
          ))}
        </div>
      </section>

      {/* Hotbar */}
      <section>
        <h3 className="mb-2 font-mono text-xs font-bold uppercase tracking-wider text-accent">
          Hotbar
        </h3>
        <div className="grid grid-cols-9 gap-1">
          {hotbar.map((item, i) => (
            <Slot
              key={`hb${i}`}
              item={item}
              active={i === heldSlot}
              onClick={() => setHeldSlot(i)}
            />
          ))}
        </div>
        <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">
          Select a slot (1–9 / scroll). Blocks place with LMB in Play; pick/shovel/axe
          harvest; swords fight. E at a forge opens the crafting bench.
        </p>
      </section>
    </div>
  );
}
