import { CrosshairPicker } from "@/components/CrosshairPicker";
import { ControlsPanel } from "@/components/ControlsPanel";
import { MmoButton, MmoWindow } from "@/components/mmo/MmoChrome";
import "@/components/mmo/mmo-ui.css";

type Props = {
  onClose: () => void;
};

/**
 * Settings modal — MMO UI 4 window chrome (Game Menu / Window textures).
 */
export function SettingsOverlay({ onClose }: Props) {
  return (
    <div className="mmo-settings-scrim" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <MmoWindow title="Settings" onClose={onClose} wide>
          <div className="space-y-4">
            <section className="rounded border border-amber-900/35 bg-black/40 p-3">
              <h3 className="mb-2 font-mono text-[10px] font-black uppercase tracking-widest text-amber-200/70">
                Crosshair
              </h3>
              <CrosshairPicker />
            </section>

            <section className="rounded border border-amber-900/35 bg-black/40 p-3">
              <h3 className="mb-2 font-mono text-[10px] font-black uppercase tracking-widest text-amber-200/70">
                Controls
              </h3>
              <ControlsPanel />
            </section>

            <div className="flex justify-center pt-1">
              <MmoButton large onClick={onClose}>
                Done
              </MmoButton>
            </div>
          </div>
        </MmoWindow>
      </div>
    </div>
  );
}
