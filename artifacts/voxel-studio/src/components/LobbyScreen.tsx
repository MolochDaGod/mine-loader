import { useState } from "react";
import { Link } from "wouter";
import {
  Gamepad2,
  Play,
  Settings,
  Swords,
  UserRound,
  Users,
  X,
} from "lucide-react";

import type { ModeInfo, PlayerCharacterId } from "@/engine/Engine";
import type { Multiplayer } from "@/net/useMultiplayer";
import { MultiplayerPanel } from "@/components/MultiplayerPanel";
import type { IntroTips } from "@/tips/useIntroTips";
import { useWorldName } from "@/lib/worldName";
import {
  FLEET_LINKS,
  buildBloxPlayUrl,
  buildMinePlayUrl,
} from "@/lib/fleetBridge";

// ---------------------------------------------------------------------------
// LobbyScreen — the game's front door, shown after the loading screen.
// ---------------------------------------------------------------------------
// Renders as a translucent overlay above the live engine viewport while the
// intro flyover loops behind it. Play hands off to the world with a smooth
// camera blend (Studio calls Engine.stopIntroFlyover). A `?room=CODE` deep
// link opens straight into the multiplayer join flow.
// ---------------------------------------------------------------------------

type Panel = "character" | "modes" | "multiplayer" | "settings" | null;

const DIFFICULTIES: { label: string; val: number }[] = [
  { label: "Easy", val: 0.2 },
  { label: "Normal", val: 0.6 },
  { label: "Hard", val: 1 },
];

export function LobbyScreen({
  characters,
  characterId,
  onSelectCharacter,
  modes,
  onStartMode,
  onPlay,
  mp,
  urlRoom,
  tips,
}: {
  characters: readonly { id: PlayerCharacterId; label: string }[];
  characterId: PlayerCharacterId;
  onSelectCharacter: (id: PlayerCharacterId) => void;
  modes: ModeInfo[];
  onStartMode: (id: string, difficulty: number) => void;
  /** Enter the world (editor) — Studio blends the camera out of the flyover. */
  onPlay: () => void;
  mp: Multiplayer;
  /** Room code from a `?room=CODE` deep link ("" if absent). */
  urlRoom: string;
  tips: IntroTips;
}) {
  const [panel, setPanel] = useState<Panel>(urlRoom ? "multiplayer" : null);
  const [difficulty, setDifficulty] = useState(0.6);
  const [worldName, setWorldName] = useWorldName();

  const menuItem = (
    id: Exclude<Panel, null>,
    icon: React.ReactNode,
    label: string,
    sub: string,
  ) => (
    <button
      data-testid={`button-lobby-${id}`}
      onClick={() => setPanel((p) => (p === id ? null : id))}
      className={`flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left backdrop-blur transition-colors ${
        panel === id
          ? "border-primary/60 bg-primary/15"
          : "border-white/10 bg-black/40 hover:border-white/25 hover:bg-black/55"
      }`}
    >
      <span className="text-blue-300">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-white">{label}</span>
        <span className="block truncate text-[11px] text-white/50">{sub}</span>
      </span>
    </button>
  );

  const selectedChar = characters.find((c) => c.id === characterId);

  return (
    <div
      data-testid="overlay-lobby"
      className="absolute inset-0 z-[150] flex overflow-hidden text-white"
    >
      {/* readability gradient over the flyover — heavier on the menu side */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/80 via-black/35 to-black/20" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/70 to-transparent" />

      {/* left column: branding + menu */}
      <div className="relative z-10 flex w-full max-w-sm flex-col justify-between p-8">
        <div>
          <div className="flex items-center gap-3">
            <img
              src="/brand/voxel-grudge-logo.png"
              alt=""
              className="h-10 w-10 object-contain"
            />
            <p className="font-mono text-[10px] tracking-[0.45em] text-blue-300/80">
              BREAK THE SYSTEM
            </p>
          </div>
          <h1 className="mt-3 text-4xl font-black tracking-[0.14em] drop-shadow-[0_0_24px_rgba(59,130,246,0.45)] md:text-5xl">
            VOXEL
            <br />
            GRUDGE
          </h1>
          <p className="mt-2 text-xs text-white/50">
            {worldName} awaits — build it, defend it, or burn it down.
          </p>

          <div className="mt-8 space-y-2">
            <button
              data-testid="button-lobby-play"
              onClick={onPlay}
              className="flex w-full items-center gap-3 rounded-lg bg-primary px-4 py-3.5 text-left font-semibold text-primary-foreground shadow-[0_0_28px_rgba(59,130,246,0.35)] transition-transform hover:scale-[1.02]"
            >
              <Play className="h-5 w-5" />
              <span>
                <span className="block text-sm">Play</span>
                <span className="block text-[11px] font-normal opacity-80">
                  Enter {worldName}
                </span>
              </span>
            </button>
            {menuItem(
              "character",
              <UserRound className="h-5 w-5" />,
              "Character",
              selectedChar ? `Playing as ${selectedChar.label}` : "Choose your avatar",
            )}
            {menuItem(
              "modes",
              <Swords className="h-5 w-5" />,
              "Game modes",
              "Onslaught, Survival, Boss Fight, RTS, MOBA, RPG",
            )}
            {menuItem(
              "multiplayer",
              <Users className="h-5 w-5" />,
              "Multiplayer",
              mp.status === "connected"
                ? `Connected — ${mp.session}`
                : urlRoom
                  ? `Join room ${urlRoom}`
                  : "Host or join by code",
            )}
            {menuItem(
              "settings",
              <Settings className="h-5 w-5" />,
              "Settings",
              "Intro tips & more",
            )}
          </div>
        </div>

        <div className="space-y-2">
          <p className="font-mono text-[9px] tracking-[0.28em] text-white/35">
            FLEET WORLDS
          </p>
          <div className="flex flex-wrap gap-1.5">
            {FLEET_LINKS.map((link) => (
              <a
                key={link.id}
                href={
                  link.id === "mine-play"
                    ? buildMinePlayUrl()
                    : link.id === "blox"
                      ? buildBloxPlayUrl("test")
                      : link.href
                }
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`link-fleet-${link.id}`}
                className="rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[10px] text-white/70 transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-white"
              >
                {link.label}
              </a>
            ))}
          </div>
          <div className="flex items-center justify-between text-[11px] text-white/40">
            <span>VoxelForge Studio · Mine-Loader</span>
            <Link href="/characters" className="hover:text-white/80">
              Character Builder →
            </Link>
          </div>
        </div>
      </div>

      {/* right: expanding panel */}
      {panel && (
        <div className="relative z-10 flex items-center p-8">
          <div className="max-h-[80vh] w-96 overflow-y-auto rounded-xl border border-white/10 bg-black/60 p-4 backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold capitalize">
                {panel === "modes" ? "Game modes" : panel}
              </span>
              <button
                onClick={() => setPanel(null)}
                aria-label="Close panel"
                className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {panel === "character" && (
              <div className="space-y-2">
                {characters.map((c) => (
                  <button
                    key={c.id}
                    data-testid={`button-character-${c.id}`}
                    onClick={() => onSelectCharacter(c.id)}
                    className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      characterId === c.id
                        ? "border-primary/70 bg-primary/20"
                        : "border-white/10 bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    <UserRound className="h-4 w-4 text-blue-300" />
                    <span className="text-sm font-medium">{c.label}</span>
                    {characterId === c.id && (
                      <span className="ml-auto text-[10px] uppercase tracking-widest text-primary">
                        selected
                      </span>
                    )}
                  </button>
                ))}
                <p className="text-[11px] leading-snug text-white/40">
                  Your avatar in third-person Play. You can switch any time —
                  even mid-game.
                </p>
              </div>
            )}

            {panel === "modes" && (
              <div className="space-y-2">
                <div className="flex items-center gap-1">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.label}
                      onClick={() => setDifficulty(d.val)}
                      className={`flex-1 rounded-md px-2 py-1 text-[11px] transition-colors ${
                        difficulty === d.val
                          ? "bg-primary text-primary-foreground"
                          : "bg-white/10 hover:bg-white/20"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                {modes.map((m) => (
                  <button
                    key={m.id}
                    data-testid={`button-mode-${m.id}`}
                    onClick={() => onStartMode(m.id, difficulty)}
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
                  >
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <Gamepad2 className="h-4 w-4 text-blue-300" />
                      {m.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-white/45">
                      {m.description}
                    </span>
                  </button>
                ))}
                {modes.length === 0 && (
                  <p className="text-[11px] text-white/40">No modes registered.</p>
                )}
              </div>
            )}

            {panel === "multiplayer" && (
              <div className="space-y-3">
                <MultiplayerPanel mp={mp} />
                {mp.status !== "connected" && (
                  <p className="text-[11px] leading-snug text-white/40">
                    Connecting drops you straight into the shared world.
                  </p>
                )}
              </div>
            )}

            {panel === "settings" && (
              <div className="space-y-4">
                <label className="block text-sm">
                  <span className="block font-medium">World name</span>
                  <span className="block text-[11px] text-white/45">
                    What your world is called across the game
                  </span>
                  <input
                    type="text"
                    data-testid="input-world-name"
                    value={worldName}
                    maxLength={32}
                    onChange={(e) => setWorldName(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-white/15 bg-black/40 px-2.5 py-1.5 text-sm text-white outline-none focus:border-primary/60"
                  />
                </label>
                <label className="flex items-center justify-between text-sm">
                  <span>
                    <span className="block font-medium">Intro tips</span>
                    <span className="block text-[11px] text-white/45">
                      Show first-run hints in the world
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    data-testid="toggle-intro-tips"
                    checked={tips.enabled}
                    onChange={(e) => tips.setEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[hsl(var(--primary))]"
                  />
                </label>
                <button
                  data-testid="button-reset-tips"
                  onClick={tips.reset}
                  className="w-full rounded-md bg-white/10 px-3 py-2 text-xs font-medium hover:bg-white/20"
                >
                  Reset tips — show them all again
                </button>
                <p className="text-[11px] leading-snug text-white/40">
                  Camera, aiming and control settings live in the in-game menu
                  (Esc) once you're in the world.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
