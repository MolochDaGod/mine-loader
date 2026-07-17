import { useGame } from "@/hooks/useGame";
import { HOTBAR_SIZE, isEmptySlot } from "@/lib/items";
import { useModelIcon } from "@/lib/modelIcon";
import type { InventoryItem } from "@/lib/gameTypes";
import { MmoSlot, MmoTheme } from "@/components/mmo/MmoChrome";
import "@/components/mmo/mmo-ui.css";

function HotbarSlot({
  item,
  active,
  index,
}: {
  item?: InventoryItem;
  active: boolean;
  index: number;
}) {
  const live = item && !isEmptySlot(item) ? item : undefined;
  const icon = useModelIcon(live?.model);
  return (
    <MmoSlot
      active={active}
      index={index}
      count={live?.count}
      title={live?.name}
    >
      {live &&
        (icon ? (
          <img
            src={icon}
            alt=""
            className="h-[70%] w-[70%] object-contain"
            draggable={false}
          />
        ) : (
          <span className="text-xl leading-none">{live.emoji}</span>
        ))}
    </MmoSlot>
  );
}

/** Play-mode hotbar — MMO UI 4 action-bar slot art. */
export function PlayHotbar() {
  const { inventory, heldSlot, setHeldSlot } = useGame();
  const hotbar = inventory.slice(0, HOTBAR_SIZE);

  return (
    <MmoTheme>
      <div className="pointer-events-auto absolute bottom-[5.75rem] left-1/2 z-20 -translate-x-1/2">
        <div className="mmo-hotbar">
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
      </div>
    </MmoTheme>
  );
}
