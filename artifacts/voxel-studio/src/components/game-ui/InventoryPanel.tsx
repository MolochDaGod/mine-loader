import { useState } from "react";
import { ItemGlyph, rarityColor, StatLine } from "./shared";
import { isUsable } from "@/game-ui/itemUse";
import {
  type GameUiState,
  type ItemDef,
  HOTBAR_SIZE,
} from "@/game-ui/types";

export const INV_DRAG_TYPE = "application/x-voxel-inv";

function Tooltip({ def }: { def: ItemDef }) {
  return (
    <div className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-44 -translate-x-1/2 rounded-md border border-border bg-popover p-2 text-left shadow-xl">
      <div className="text-sm font-semibold" style={{ color: rarityColor(def) }}>
        {def.name}
      </div>
      {def.slot && (
        <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
          {def.slot}
        </div>
      )}
      {def.description && (
        <div className="mt-1 text-[11px] text-muted-foreground">{def.description}</div>
      )}
      <StatLine stats={def.stats} />
    </div>
  );
}

function Cell({
  index,
  def,
  qty,
  onMove,
  onActivate,
}: {
  index: number;
  def: ItemDef | undefined;
  qty: number;
  onMove: (from: number, to: number) => void;
  onActivate: (index: number) => void;
}) {
  const [hover, setHover] = useState(false);
  const [over, setOver] = useState(false);
  return (
    <div
      className={`relative aspect-square cursor-pointer rounded-md border bg-card/60 transition-colors ${
        over ? "border-primary" : "border-border"
      } ${def?.slot ? "hover:border-primary/70" : "hover:border-muted-foreground/40"}`}
      style={def ? { borderColor: over ? undefined : `${rarityColor(def)}66` } : undefined}
      draggable={!!def}
      onDragStart={(e) => {
        e.dataTransfer.setData(INV_DRAG_TYPE, String(index));
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(INV_DRAG_TYPE)) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const raw = e.dataTransfer.getData(INV_DRAG_TYPE);
        if (raw !== "") onMove(Number(raw), index);
      }}
      onClick={() => def && onActivate(index)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {def && (
        <>
          <div className="absolute inset-1">
            <ItemGlyph def={def} size={22} />
          </div>
          {qty > 1 && (
            <span className="absolute bottom-0.5 right-1 text-[10px] font-semibold tabular-nums text-foreground">
              {qty}
            </span>
          )}
          {hover && <Tooltip def={def} />}
        </>
      )}
    </div>
  );
}

export function InventoryPanel({
  state,
  moveInventory,
  equipFromInventory,
  itemById,
  onUse,
}: {
  state: GameUiState;
  moveInventory: (from: number, to: number) => void;
  equipFromInventory: (index: number, slot: import("@/game-ui/types").EquipSlot) => void;
  itemById: (id: string | null) => ItemDef | undefined;
  onUse?: (index: number) => void;
}) {
  const activate = (index: number) => {
    const cell = state.inventory[index];
    const def = itemById(cell?.itemId ?? null);
    if (!def) return;
    if (def.slot && state.equipSlots.includes(def.slot)) {
      equipFromInventory(index, def.slot);
    } else if (isUsable(state, def)) {
      onUse?.(index);
    }
  };

  const hotbar = state.inventory.slice(0, HOTBAR_SIZE);
  const backpack = state.inventory.slice(HOTBAR_SIZE);

  return (
    <div className="w-full">
      <h3 className="mb-2 text-sm font-semibold text-foreground">Inventory</h3>
      <p className="mb-3 text-[11px] text-muted-foreground">
        Drag to rearrange. Click gear to equip, or a consumable to use it.
      </p>
      <div className="mb-3">
        <div className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
          Hotbar
        </div>
        <div className="grid grid-cols-9 gap-1.5">
          {hotbar.map((cell, i) => (
            <Cell
              key={i}
              index={i}
              def={itemById(cell.itemId)}
              qty={cell.qty}
              onMove={moveInventory}
              onActivate={activate}
            />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {backpack.map((cell, i) => (
          <Cell
            key={i + HOTBAR_SIZE}
            index={i + HOTBAR_SIZE}
            def={itemById(cell.itemId)}
            qty={cell.qty}
            onMove={moveInventory}
            onActivate={activate}
          />
        ))}
      </div>
    </div>
  );
}
