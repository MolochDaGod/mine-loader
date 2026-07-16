import { useGame } from "@/hooks/useGame";
import { HOTBAR_SIZE } from "@/lib/items";
import { useModelIcon } from "@/lib/modelIcon";
import type { InventoryItem } from "@/lib/gameTypes";

function HotbarSlot({ item, active, index }: { item?: InventoryItem; active: boolean; index: number }) {
  const icon = useModelIcon(item?.model);
  return (
    <div
      title={item?.name}
      className={`relative flex h-12 w-12 items-center justify-center rounded-sm border-2 bg-black/40 backdrop-blur ${
        active ? "border-accent ring-2 ring-accent" : "border-black/60"
      }`}
    >
      <span className="absolute left-0.5 top-0 font-mono text-[9px] font-black text-white/70">
        {index + 1}
      </span>
      {item &&
        (icon ? (
          <img src={icon} alt="" className="h-full w-full object-contain p-1" />
        ) : (
          <span className="text-xl leading-none">{item.emoji}</span>
        ))}
    </div>
  );
}

/** Play-mode hotbar strip. Always 9 slots (empty cells shown). Active slot
 *  drives held mesh / place / attack behavior via resolveHeldItem. */
export function PlayHotbar() {
  const { inventory, heldSlot, setHeldSlot } = useGame();
  const hotbar = inventory.slice(0, HOTBAR_SIZE);

  return (
    <div className="pointer-events-auto absolute bottom-16 left-1/2 z-20 flex -translate-x-1/2 gap-1">
      {Array.from({ length: HOTBAR_SIZE }, (_, i) => (
        <button
          key={i}
          type="button"
          onClick={() => setHeldSlot(i)}
          className="cursor-pointer border-0 bg-transparent p-0"
        >
          <HotbarSlot item={hotbar[i]} active={i === heldSlot} index={i} />
        </button>
      ))}
    </div>
  );
}
