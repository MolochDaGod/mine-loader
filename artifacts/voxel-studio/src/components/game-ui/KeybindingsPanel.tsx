import { useEffect, useMemo } from "react";
import { X, RotateCcw, Keyboard, Mouse, Link2 } from "lucide-react";
import {
  ACTION_DEFS,
  ACTION_GROUPS,
  KEYBOARD_ROWS,
  MOUSE_REFERENCE,
  actionDef,
  keyDisplay,
  type BindableAction,
  type KeyBindings,
} from "@/engine/input/keybindings";

interface Props {
  bindings: KeyBindings;
  setBinding: (action: BindableAction, code: string) => void;
  resetAction: (action: BindableAction) => void;
  reset: () => void;
  conflicts: Set<BindableAction>;
  isDefault: boolean;
  /** the action currently waiting for a key, or null */
  listening: BindableAction | null;
  setListening: (a: BindableAction | null) => void;
  onClose: () => void;
}

export function KeybindingsPanel({
  bindings,
  setBinding,
  resetAction,
  reset,
  conflicts,
  isDefault,
  listening,
  setListening,
  onClose,
}: Props) {
  // While listening for a rebind, the next key press (anywhere) becomes the
  // binding. Capture phase + stopImmediatePropagation so the press never leaks
  // into the engine's own window key handler.
  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === "Escape") {
        setListening(null);
        return;
      }
      setBinding(listening, e.code);
      setListening(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [listening, setBinding, setListening]);

  // Reverse lookup: physical code -> actions bound to it (for keyboard highlight).
  const codeToActions = useMemo(() => {
    const m = new Map<string, BindableAction[]>();
    for (const a of ACTION_DEFS) {
      const code = bindings[a.id];
      const arr = m.get(code) ?? [];
      arr.push(a.id);
      m.set(code, arr);
    }
    return m;
  }, [bindings]);

  const assignFromKeyboard = (code: string) => {
    if (!listening) return;
    setBinding(listening, code);
    setListening(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Keyboard className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold leading-tight">Hotkey Configuration</h2>
              <p className="text-[11px] leading-tight text-muted-foreground">
                Click an action, then press any key (or click a key) to rebind it
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={reset}
              disabled={isDefault}
              className="flex items-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              Reset All
            </button>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-secondary hover:bg-muted"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 overflow-hidden lg:grid-cols-12">
          {/* Action list */}
          <div className="min-h-0 overflow-auto border-b border-border p-4 lg:col-span-5 lg:border-b-0 lg:border-r">
            {ACTION_GROUPS.map((group) => (
              <div key={group} className="mb-4 last:mb-0">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {group}
                </div>
                <div className="space-y-1">
                  {ACTION_DEFS.filter((a) => a.group === group).map((a) => {
                    const code = bindings[a.id];
                    const isListening = listening === a.id;
                    const conflict = conflicts.has(a.id);
                    return (
                      <button
                        key={a.id}
                        onClick={() => setListening(isListening ? null : a.id)}
                        title={a.hint}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                          isListening
                            ? "border-primary bg-primary/10"
                            : "border-transparent bg-secondary/50 hover:bg-secondary"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium">{a.label}</div>
                          <div className="truncate text-[10px] text-muted-foreground">
                            {a.hint}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md border px-2 py-1 font-mono text-[11px] ${
                            isListening
                              ? "animate-pulse border-primary bg-primary/20 text-primary"
                              : conflict
                                ? "border-destructive bg-destructive/15 text-destructive"
                                : "border-border bg-background"
                          }`}
                        >
                          {isListening ? "Press a key…" : keyDisplay(code)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {conflicts.size > 0 && (
              <p className="mt-2 text-[11px] text-destructive">
                Two actions share a key (shown in red). Only one will respond — rebind one to fix it.
              </p>
            )}
          </div>

          {/* Visual keyboard + mouse */}
          <div className="min-h-0 overflow-auto p-4 lg:col-span-7">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Keyboard
            </div>
            <p className="mb-3 text-[11px] text-muted-foreground">
              {listening
                ? "Click a key to assign it, or press one on your keyboard."
                : "Highlighted keys are bound. Pick an action on the left to rebind."}
            </p>
            <div className="space-y-1 rounded-xl border border-border bg-background/60 p-2.5">
              {KEYBOARD_ROWS.map((row, ri) => (
                <div key={ri} className="flex gap-1">
                  {row.map((cap) => {
                    const acts = codeToActions.get(cap.code);
                    const bound = !!acts && acts.length > 0;
                    const conflict =
                      !!acts && acts.some((id) => conflicts.has(id));
                    return (
                      <button
                        key={cap.code}
                        onClick={() => assignFromKeyboard(cap.code)}
                        disabled={!listening}
                        title={
                          bound
                            ? acts!.map((id) => actionDef(id).label).join(", ")
                            : keyDisplay(cap.code)
                        }
                        style={{ flexGrow: cap.w ?? 1, flexBasis: 0 }}
                        className={`flex min-h-[34px] flex-col items-center justify-center rounded-md border px-1 text-[10px] font-medium transition-colors ${
                          conflict
                            ? "border-destructive bg-destructive/20 text-destructive"
                            : bound
                              ? "border-primary/70 bg-primary/20 text-primary"
                              : "border-border bg-secondary text-muted-foreground"
                        } ${listening ? "cursor-pointer hover:border-primary hover:text-foreground" : "cursor-default"}`}
                      >
                        <span className="leading-none">{keyDisplay(cap.code)}</span>
                        {bound && (
                          <span className="mt-0.5 max-w-full truncate text-[8px] leading-none opacity-80">
                            {actionDef(acts![0]).label}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              <Mouse className="h-3 w-3" />
              Mouse (fixed)
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {MOUSE_REFERENCE.map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg border border-border bg-secondary/50 px-3 py-2"
                >
                  <div className="text-xs font-medium">{m.label}</div>
                  <div className="text-[10px] text-muted-foreground">{m.action}</div>
                </div>
              ))}
            </div>

            {listening && (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-xs text-primary">
                <Link2 className="h-3.5 w-3.5" />
                Binding <strong>{actionDef(listening).label}</strong> — press a key, or
                <button
                  onClick={() => resetAction(listening)}
                  className="underline underline-offset-2 hover:opacity-80"
                >
                  reset to default
                </button>
                <span className="text-muted-foreground">(Esc to cancel)</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
