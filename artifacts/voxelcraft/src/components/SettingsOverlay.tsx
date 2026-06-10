import { Button } from "@/components/ui/button";
import { CrosshairPicker } from "@/components/CrosshairPicker";
import { ControlsPanel } from "@/components/ControlsPanel";

type Props = {
  onClose: () => void;
};

/**
 * Game settings / options modal. Reachable from the top bar (⚙️) in any mode, so
 * players have an obvious, discoverable place to tweak preferences like their
 * Play-mode crosshair without digging through the inventory or entering combat.
 */
export function SettingsOverlay({ onClose }: Props) {
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-xl border border-card-border bg-card/95 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xl">⚙️</span>
            <h2 className="font-mono text-lg font-black uppercase tracking-tight">
              Settings
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-md px-2 py-1 font-mono text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            ✕
          </button>
        </div>

        <div className="rounded-lg border border-card-border bg-background/40 p-4">
          <CrosshairPicker />
        </div>

        <div className="mt-4 rounded-lg border border-card-border bg-background/40 p-4">
          <ControlsPanel />
        </div>

        <div className="mt-4 flex justify-center">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </div>
  );
}
