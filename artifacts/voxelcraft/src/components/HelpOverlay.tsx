import { Button } from "@/components/ui/button";

type Props = {
  onClose: () => void;
};

type Section = {
  icon: string;
  title: string;
  tint: string;
  blurb: string;
  rows: { keys: string; label: string }[];
};

const SECTIONS: Section[] = [
  {
    icon: "👁️",
    title: "View",
    tint: "text-chart-1",
    blurb: "Sit back and admire your world. The camera orbits on its own.",
    rows: [
      { keys: "Drag", label: "Orbit the camera" },
      { keys: "Scroll", label: "Zoom in / out" },
      { keys: "World tab", label: "Reseed, resize, change time of day" },
    ],
  },
  {
    icon: "🛠️",
    title: "Edit",
    tint: "text-accent",
    blurb: "Build on top of the world — place blocks, props, NPCs and triggers.",
    rows: [
      { keys: "Click", label: "Use the selected tool" },
      { keys: "Drag", label: "Orbit the camera" },
      { keys: "Right-click", label: "Finish drawing a path" },
      { keys: "Select tool", label: "Click an object to edit it" },
    ],
  },
  {
    icon: "🎮",
    title: "Play",
    tint: "text-primary",
    blurb:
      "Drop in first-person: harvest blocks, place from the hotbar, craft at a forge, and fight.",
    rows: [
      { keys: "WASD", label: "Move around" },
      { keys: "Mouse", label: "Look" },
      { keys: "Space", label: "Jump · air+wall grab" },
      { keys: "Shift", label: "Sprint" },
      { keys: "Hold Q", label: "Combat ↔ Harvest mode" },
      { keys: "Tap Q", label: "Swap weapon / tool (hotbar)" },
      { keys: "T", label: "Interact — chest · forge · boat · cannon" },
      { keys: "1", label: "Standard attack (also LMB)" },
      { keys: "2–5", label: "Combo / move / weapon unique skills" },
      { keys: "F", label: "Class ability 0" },
      { keys: "R", label: "Ultimate / relic (not focus)" },
      { keys: "E", label: "Block (hold)" },
      { keys: "C", label: "Parry window" },
      { keys: "AA / DD", label: "Dodge left / right" },
      { keys: "X / XA / XD", label: "Roll back / side" },
      { keys: "Z", label: "Sheath weapons" },
      { keys: "RMB", label: "Focus (short click) · hold = ADS aim" },
      { keys: "Tab", label: "Soft-lock next (hot zones / foes)" },
      { keys: "Ctrl+Tab", label: "Previous soft-lock" },
      { keys: "Shift+Tab", label: "Ally target (heals)" },
      { keys: "1–9 / Wheel", label: "Hotbar slots" },
      { keys: "V", label: "First / third person" },
      { keys: "I", label: "Main panel — equip, professions, bag" },
      { keys: "O", label: "Settings" },
      { keys: "T", label: "Interact (doors, chests, boats)" },
    ],
  },
];

/**
 * First-run onboarding + reusable controls reference. Explains the three engine
 * modes (View / Edit / Play) and their controls — the single biggest gap for a
 * new player who otherwise gets dropped into a passive orbiting camera with no
 * idea they must switch to Play to move.
 */
export function HelpOverlay({ onClose }: Props) {
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-card-border bg-card/95 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl">🧊</span>
              <h2 className="font-mono text-lg font-black uppercase tracking-tight">
                How to Play
              </h2>
            </div>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              Switch modes anytime with the{" "}
              <span className="text-foreground">View · Edit · Play</span> buttons
              up top.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close help"
            className="rounded-md px-2 py-1 font-mono text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            ✕
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {SECTIONS.map((s) => (
            <div
              key={s.title}
              className="rounded-lg border border-card-border bg-background/40 p-3"
            >
              <div className="flex items-center gap-2">
                <span className="text-lg">{s.icon}</span>
                <span className={`font-mono text-sm font-black uppercase ${s.tint}`}>
                  {s.title}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                {s.blurb}
              </p>
              <div className="mt-2.5 space-y-1.5">
                {s.rows.map((r) => (
                  <div key={r.keys} className="flex items-center gap-2 text-[11px]">
                    <kbd className="shrink-0 rounded border border-card-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-bold">
                      {r.keys}
                    </kbd>
                    <span className="text-muted-foreground">{r.label}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 text-center font-mono text-[11px] text-muted-foreground">
          Chat with villagers, take their quests, and your progress auto-saves to
          this browser. Reopen this guide anytime with{" "}
          <span className="text-foreground">?</span>.
        </p>

        <div className="mt-4 flex justify-center">
          <Button onClick={onClose}>Let's go ▸</Button>
        </div>
      </div>
    </div>
  );
}
