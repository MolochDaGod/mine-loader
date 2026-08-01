import { X } from "lucide-react";
import { type MenuDef } from "@/game-ui/types";
import { HEADING_STYLE, SURFACE_STYLE } from "@/game-ui/themes";

export function MenuOverlay({
  menu,
  accent,
  onButton,
  onClose,
}: {
  menu: MenuDef;
  accent: string;
  onButton: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-sm">
      <div
        className="relative w-72 rounded-xl border border-border bg-card/95 p-6 shadow-2xl"
        style={SURFACE_STYLE}
      >
        <button
          onClick={onClose}
          className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
          aria-label="Close menu"
        >
          <X size={16} />
        </button>
        <h2
          className="mb-5 text-center text-xl font-bold tracking-tight"
          style={{ color: accent, ...HEADING_STYLE }}
        >
          {menu.name}
        </h2>
        <div className="flex flex-col gap-2">
          {menu.buttons.length === 0 ? (
            <p className="text-center text-xs text-muted-foreground">
              No buttons defined yet.
            </p>
          ) : (
            menu.buttons.map((b) => (
              <button
                key={b.id}
                onClick={() => onButton(b.id)}
                className="rounded-md border border-border bg-secondary px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                {b.label}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
