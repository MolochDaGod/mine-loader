import { useGame } from "@/hooks/useGame";
import { HOTBAR_SIZE, INVENTORY_SIZE } from "@/lib/items";
import { useModelIcon } from "@/lib/modelIcon";
import type { InventoryItem } from "@/lib/gameTypes";
import { CrosshairPicker } from "@/components/CrosshairPicker";

function Slot({
  item,
  active,
  onClick,
}: {
  item?: InventoryItem;
  active?: boolean;
  onClick?: () => void;
}) {
  const icon = useModelIcon(item?.model);
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      title={item?.name}
      className={`relative flex aspect-square items-center justify-center rounded-sm border-2 bg-black/30 ${
        active ? "border-accent ring-1 ring-accent" : "border-black/50"
      } ${onClick ? "transition hover:border-accent/70" : ""}`}
    >
      {item &&
        (icon ? (
          <img
            src={icon}
            alt=""
            className="h-full w-full object-contain p-0.5 [image-rendering:auto]"
          />
        ) : (
          <span className="text-xl leading-none">{item.emoji}</span>
        ))}
      {item && item.count > 1 && (
        <span className="absolute bottom-0 right-0.5 font-mono text-[10px] font-black text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
          {item.count}
        </span>
      )}
    </Tag>
  );
}

export function InventoryPanel() {
  const { inventory, heldSlot, setHeldSlot } = useGame();
  const hotbar = inventory.slice(0, HOTBAR_SIZE);
  const rest = inventory.slice(HOTBAR_SIZE);
  const emptyMain = Math.max(0, INVENTORY_SIZE - rest.length);

  return (
    <div className="flex flex-col gap-3">
      <div>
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
      </div>
      <div>
        <h3 className="mb-2 font-mono text-xs font-bold uppercase tracking-wider text-accent">
          Hotbar
        </h3>
        <div className="grid grid-cols-9 gap-1">
          {hotbar.map((item, i) => (
            <Slot
              key={item.id}
              item={item}
              active={i === heldSlot}
              onClick={() => setHeldSlot(i)}
            />
          ))}
          {Array.from({ length: Math.max(0, HOTBAR_SIZE - hotbar.length) }).map((_, i) => (
            <Slot key={`he${i}`} />
          ))}
        </div>
        <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">
          Select a slot to equip — held in your hand in Play mode (keys 1–9 / scroll).
        </p>
      </div>
      <div className="border-t border-black/40 pt-3">
        <CrosshairPicker />
      </div>
    </div>
  );
}
