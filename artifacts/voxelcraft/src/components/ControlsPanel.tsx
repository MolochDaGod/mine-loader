import { useEffect, useMemo, useRef, useState } from "react";
import { useGame } from "@/hooks/useGame";
import { Button } from "@/components/ui/button";
import {
  ACTION_DEFS,
  findConflicts,
  inputLabel,
  keyToken,
  mouseToken,
  normalizeBindings,
  type GameAction,
} from "@/lib/keybindings";

/** Display order of the action groups in the Controls panel. */
const GROUP_ORDER = ["Movement", "Combat", "Interaction", "Hotbar"];

/**
 * Play-mode controls editor: rebind every action to a keyboard key or mouse
 * button, see conflicts flagged live, reset to defaults, and export/import the
 * scheme as JSON. Bindings persist with the game save via `useGame`.
 */
export function ControlsPanel() {
  const { keybindings, setBinding, setBindings, resetBindings } = useGame();
  // The action currently waiting for a key/mouse press to bind to, or null.
  const [capturing, setCapturing] = useState<GameAction | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const conflicts = useMemo(() => findConflicts(keybindings), [keybindings]);

  // While capturing, the next key or mouse press becomes the new binding.
  // Escape cancels; Backspace/Delete is ignored (no "unbound" state — every
  // action keeps a token). Listeners are capture-phase + prevent default so the
  // press doesn't leak to the rest of the page.
  useEffect(() => {
    if (!capturing) return;
    const finish = (token: string) => {
      setBinding(capturing, token);
      setCapturing(null);
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setCapturing(null);
        return;
      }
      finish(keyToken(e));
    };
    const onMouse = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      finish(mouseToken(e.button));
    };
    const onContext = (e: MouseEvent) => e.preventDefault();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("mousedown", onMouse, true);
    window.addEventListener("contextmenu", onContext, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("mousedown", onMouse, true);
      window.removeEventListener("contextmenu", onContext, true);
    };
  }, [capturing, setBinding]);

  const exportBindings = () => {
    const blob = new Blob([JSON.stringify(keybindings, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "voxelrealms-controls.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-importing the same file
    if (!file) return;
    setImportError(null);
    file
      .text()
      .then((txt) => {
        const parsed = JSON.parse(txt);
        setBindings(normalizeBindings(parsed));
      })
      .catch(() => setImportError("Couldn't read that file as a controls config."));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-accent">
          Controls
        </h3>
        <div className="flex gap-1">
          <button
            onClick={exportBindings}
            className="rounded-sm border border-card-border bg-background/60 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-foreground"
          >
            Export
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-sm border border-card-border bg-background/60 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-foreground"
          >
            Import
          </button>
          <button
            onClick={resetBindings}
            className="rounded-sm border border-card-border bg-background/60 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition hover:text-foreground"
          >
            Reset
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={onImportFile}
          />
        </div>
      </div>

      <p className="font-mono text-[10px] leading-relaxed text-muted-foreground">
        Click a binding, then press a key or mouse button. Esc cancels. Conflicts
        are flagged — the same input firing two actions can cause surprises.
      </p>

      {importError && (
        <p className="font-mono text-[10px] text-destructive">{importError}</p>
      )}

      {GROUP_ORDER.map((group) => {
        const defs = ACTION_DEFS.filter((d) => d.group === group);
        if (defs.length === 0) return null;
        return (
          <div key={group}>
            <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {group}
            </p>
            <div className="flex flex-col gap-1">
              {defs.map((d) => {
                const token = keybindings[d.id];
                const conflicted = (conflicts.get(token)?.length ?? 0) > 1;
                const isCapturing = capturing === d.id;
                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-sm bg-background/40 px-2 py-1"
                  >
                    <span
                      className="font-mono text-[11px] text-foreground"
                      title={d.hint}
                    >
                      {d.label}
                    </span>
                    <button
                      onClick={() =>
                        setCapturing((c) => (c === d.id ? null : d.id))
                      }
                      className={`min-w-[3.5rem] rounded-sm border-2 px-2 py-1 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                        isCapturing
                          ? "animate-pulse border-accent text-accent"
                          : conflicted
                            ? "border-destructive text-destructive hover:border-destructive"
                            : "border-card-border text-foreground hover:border-accent/70"
                      }`}
                    >
                      {isCapturing ? "Press…" : inputLabel(token)}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
