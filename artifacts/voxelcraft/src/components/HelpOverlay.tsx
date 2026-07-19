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
      { keys: "Space", label: "Jump / swim up in water" },
      { keys: "Shift", label: "Sprint" },
      { keys: "E", label: "Chest · forge/anvil craft · boat · cannon" },
      { keys: "LMB + block", label: "Place held block (consumes 1)" },
      { keys: "LMB + pick", label: "Mine stone / ores → bag" },
      { keys: "LMB + shovel / fist", label: "Dig dirt / sand / grass" },
      {
        keys: "RMB (Harvest mode)",
        label: "Asset menu: open chest, deck, jobs, auto-harvest units",
      },
      {
        keys: "RMB (Combat mode)",
        label: "Aim / ADS with ranged weapons",
      },
      { keys: "LMB + axe", label: "Chop logs" },
      { keys: "LMB + sword", label: "Melee attack (stamina)" },
      { keys: "Right-click", label: "Aim down sights (zoom) — hold" },
      { keys: "LMB while aiming", label: "Fire a ranged shot" },
      { keys: "F", label: "Parry — negates a blow & staggers" },
      { keys: "Q", label: "Dodge-roll (i-frames)" },
      { keys: "V", label: "Toggle first / third-person view" },
      { keys: "R", label: "Lock onto / release nearest enemy" },
      { keys: "1–9 / Wheel", label: "Switch hotbar item" },
      { keys: "Inventory tab", label: "Bag · bolt craft · equip" },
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
