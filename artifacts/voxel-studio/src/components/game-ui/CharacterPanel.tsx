import { User } from "lucide-react";
import { ItemGlyph, rarityColor } from "./shared";
import { INV_DRAG_TYPE } from "./InventoryPanel";
import {
  type EquipSlot,
  type GameUiState,
  type ItemDef,
  SLOT_LABELS,
} from "@/game-ui/types";

function Slot({
  slot,
  def,
  onDropItem,
  onUnequip,
}: {
  slot: EquipSlot;
  def: ItemDef | undefined;
  onDropItem: (index: number, slot: EquipSlot) => void;
  onUnequip: (slot: EquipSlot) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className="relative flex h-12 w-12 items-center justify-center rounded-md border border-dashed border-border bg-card/60 transition-colors hover:border-primary/60"
        style={def ? { borderStyle: "solid", borderColor: `${rarityColor(def)}88` } : undefined}
        title={def ? `${def.name} — click to unequip` : SLOT_LABELS[slot]}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(INV_DRAG_TYPE)) e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          const raw = e.dataTransfer.getData(INV_DRAG_TYPE);
          if (raw !== "") onDropItem(Number(raw), slot);
        }}
        onClick={() => def && onUnequip(slot)}
      >
        {def ? (
          <div className="absolute inset-1 cursor-pointer">
            <ItemGlyph def={def} size={24} />
          </div>
        ) : (
          <span className="text-[9px] uppercase text-muted-foreground/60">
            {SLOT_LABELS[slot].split(" ")[0]}
          </span>
        )}
      </div>
    </div>
  );
}

export function CharacterPanel({
  state,
  stats,
  equipFromInventory,
  unequip,
  itemById,
}: {
  state: GameUiState;
  stats: Record<string, number>;
  equipFromInventory: (index: number, slot: EquipSlot) => void;
  unequip: (slot: EquipSlot) => void;
  itemById: (id: string | null) => ItemDef | undefined;
}) {
  const statEntries = Object.entries(stats);
  return (
    <div className="w-full">
      <h3 className="mb-3 text-sm font-semibold text-foreground">Character</h3>
      <div className="flex items-center justify-center gap-3">
        <div className="flex flex-col gap-2">
          {state.equipSlots
            .filter((_, i) => i % 2 === 0)
            .map((slot) => (
              <Slot
                key={slot}
                slot={slot}
                def={itemById(state.equipment[slot] ?? null)}
                onDropItem={equipFromInventory}
                onUnequip={unequip}
              />
            ))}
        </div>
        <div className="flex h-40 w-24 items-center justify-center rounded-lg border border-border bg-gradient-to-b from-card/40 to-card/10">
          <User size={64} className="text-muted-foreground/40" strokeWidth={1.2} />
        </div>
        <div className="flex flex-col gap-2">
          {state.equipSlots
            .filter((_, i) => i % 2 === 1)
            .map((slot) => (
              <Slot
                key={slot}
                slot={slot}
                def={itemById(state.equipment[slot] ?? null)}
                onDropItem={equipFromInventory}
                onUnequip={unequip}
              />
            ))}
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-border bg-card/40 p-3">
        <div className="mb-2 text-[10px] uppercase tracking-wide text-muted-foreground">
          Derived Stats
        </div>
        {statEntries.length === 0 ? (
          <div className="text-[11px] text-muted-foreground">
            No equipment bonuses yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            {statEntries.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between text-xs">
                <span className="capitalize text-muted-foreground">{k}</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {v > 0 ? `+${v}` : v}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
