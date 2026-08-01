import { Lightbulb, X } from "lucide-react";

import { useWorldName } from "@/lib/worldName";
import type { IntroTips } from "@/tips/useIntroTips";

/**
 * TipToasts — renders the active first-run tip as a small dismissible toast
 * in the lower-right of the viewport. Purely presentational; the queue,
 * seen-state and auto-dismiss live in useIntroTips.
 */
export function TipToasts({ tips }: { tips: IntroTips }) {
  const [worldName] = useWorldName();
  const tip = tips.active;
  if (!tip) return null;
  const title = tip.id === "welcome" ? `Welcome to ${worldName}` : tip.title;
  return (
    <div
      data-testid={`toast-tip-${tip.id}`}
      className="pointer-events-auto absolute bottom-6 right-4 z-40 w-80 rounded-xl border border-primary/30 bg-card/95 p-3 shadow-xl backdrop-blur"
      style={{ animation: "vf-tip-in 260ms cubic-bezier(0.22,1,0.36,1)" }}
    >
      <style>{`@keyframes vf-tip-in { from { transform: translateY(12px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }`}</style>
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 rounded-md bg-primary/15 p-1.5 text-primary">
          <Lightbulb className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold">{title}</p>
          <p className="mt-1 text-xs leading-snug text-muted-foreground">{tip.body}</p>
        </div>
        <button
          onClick={tips.dismiss}
          data-testid="button-dismiss-tip"
          aria-label="Dismiss tip"
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
