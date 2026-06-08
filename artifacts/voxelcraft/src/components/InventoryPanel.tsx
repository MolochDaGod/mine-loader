import { useGame } from "@/hooks/useGame";
import { HOTBAR_SIZE, INVENTORY_SIZE } from "@/lib/items";

function Slot({ emoji, count }: { emoji?: string; count?: number }) {
  return (
    <div className="relative flex aspect-square items-center justify-center rounded-sm border-2 border-black/50 bg-black/30">
      {emoji && <span className="text-xl leading-none">{emoji}</span>}
      {count !== undefined && count > 1 && (
        <span className="absolute bottom-0 right-0.5 font-mono text-[10px] font-black text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
          {count}
        </span>
      )}
    </div>
  );
}

export function InventoryPanel() {
  const { inventory } = useGame();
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
            <Slot key={item.id} emoji={item.emoji} count={item.count} />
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
          {hotbar.map((item) => (
            <Slot key={item.id} emoji={item.emoji} count={item.count} />
          ))}
          {Array.from({ length: Math.max(0, HOTBAR_SIZE - hotbar.length) }).map((_, i) => (
            <Slot key={`he${i}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
