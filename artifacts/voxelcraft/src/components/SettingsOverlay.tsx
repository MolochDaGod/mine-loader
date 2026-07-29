import { useState } from "react";
import { CrosshairPicker } from "@/components/CrosshairPicker";
import { ControlsPanel } from "@/components/ControlsPanel";
import { MmoButton, MmoWindow } from "@/components/mmo/MmoChrome";
import {
  clearFleetCaches,
  getStoredDeployEpoch,
  fetchWorldDeployStamp,
  bootstrapFleetCache,
} from "@/lib/fleetCache";
import "@/components/mmo/mmo-ui.css";

type Props = {
  onClose: () => void;
};

/**
 * Settings modal — MMO UI 4 window chrome (Game Menu / Window textures).
 */
export function SettingsOverlay({ onClose }: Props) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const epoch = getStoredDeployEpoch() || "(none)";

  async function clearRuntime() {
    setBusy(true);
    try {
      const r = clearFleetCaches({ runtime: true, roster: true, deviceSaves: false });
      // Re-pull stamp / SSOT so next model loads use the latest bust epoch.
      await bootstrapFleetCache();
      setStatus(
        `Cleared runtime + roster (${r.keysRemoved.length} keys). Reload world to re-fetch meshes. Epoch: ${getStoredDeployEpoch() || r.epoch || "—"}`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function clearAllLocal() {
    if (
      !globalThis.confirm?.(
        "Clear runtime caches AND local solo world saves on this device?\n\nServer lobby worlds and Grudge account are not deleted.",
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const r = clearFleetCaches({ runtime: true, roster: true, deviceSaves: true });
      await bootstrapFleetCache();
      setStatus(
        `Cleared all device caches (${r.keysRemoved.length} keys, ${r.deviceSaves} save-related). Refresh if UI looks stale.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function resyncWorlds() {
    setBusy(true);
    try {
      const stamp = await fetchWorldDeployStamp();
      const boot = await bootstrapFleetCache();
      const bits = [
        stamp
          ? `stamp ${stamp.version.slice(0, 12)}… complete=${stamp.completeness?.ok ? "yes" : "no"}`
          : "no local stamp",
        boot.sync?.changed ? "epoch updated + caches cleared" : "epoch already current",
        `epoch=${getStoredDeployEpoch() || "—"}`,
      ];
      setStatus(bits.join(" · "));
    } finally {
      setBusy(false);
    }
  }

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

            <section className="rounded border border-amber-900/35 bg-black/40 p-3">
              <h3 className="mb-2 font-mono text-[10px] font-black uppercase tracking-widest text-amber-200/70">
                Cache &amp; worlds
              </h3>
              <p className="mb-2 font-mono text-[10px] leading-relaxed text-amber-100/55">
                Deploy epoch: <span className="text-amber-200/90">{epoch}</span>
                <br />
                After a world-fleet deploy, clear runtime cache so shells re-fetch at SI scale.
                Or open with <code className="text-amber-200/80">?clearCache=1</code> (
                <code className="text-amber-200/80">all</code> also wipes local saves).
              </p>
              <div className="flex flex-wrap gap-2">
                <MmoButton disabled={busy} onClick={() => void clearRuntime()}>
                  Clear asset cache
                </MmoButton>
                <MmoButton disabled={busy} onClick={() => void resyncWorlds()}>
                  Resync world stamp
                </MmoButton>
                <MmoButton disabled={busy} onClick={() => void clearAllLocal()}>
                  Clear all local
                </MmoButton>
              </div>
              {status ? (
                <p className="mt-2 font-mono text-[10px] leading-relaxed text-emerald-200/80">
                  {status}
                </p>
              ) : null}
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
