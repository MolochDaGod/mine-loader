import { useEffect, useMemo, useRef, useState } from "react";

import { resolveAssetUrl } from "@/assets/cdn";
import { getWorldName } from "@/lib/worldName";

// ---------------------------------------------------------------------------
// LoadingScreen — the studio's boot overlay.
// ---------------------------------------------------------------------------
// Plays a compact CSS re-creation of the "Voxel Grudge" intro (INITIATING
// scanner → crosshair lock → VOXEL GRUDGE title) while the engine preloads its
// GLB models, and rotates "Tale of Racalvin" story cards underneath, each
// paired with a real gameplay tip. Fades out once the engine reports ready
// (with a minimum display time so the sequence never flashes), and can be
// skipped at any point. Pure DOM/CSS — no WebGL, so it renders even while the
// heavy 3D boot work is in flight.
// ---------------------------------------------------------------------------

const MIN_SHOW_MS = 4500;
const CARD_MS = 5000;
const FADE_MS = 700;

const art = (file: string) =>
  resolveAssetUrl(`${import.meta.env.BASE_URL}assets/ui/loading/${file}`);

interface TaleCard {
  img: string;
  title: string;
  quote: string;
  tip: string;
}

const TALE_CARDS: TaleCard[] = [
  {
    img: "racalvin_welcome.png",
    title: "Ahoy, Travelers!",
    quote: "Gather 'round... for a tale of survival, steel, and salt.",
    tip: "WASD to move, Space to jump. Guns always hit exactly at the crosshair.",
  },
  {
    img: "racalvin_thinking.png",
    title: "The Walled Camp",
    quote: "In a world of ruins, walls mean life. But even the highest palisade can't keep out every terror...",
    tip: "Shift+drag sweeps a box fill; a barely-moved click places a single voxel.",
  },
  {
    img: "racalvin_pointing.png",
    title: "The Iron Forge",
    quote: "We shape our anger into weapons. Every strike of the hammer is a promise kept.",
    tip: "Press F to hard-lock a target — melee strikes steer toward it, and the lock breaks if it flees.",
  },
  {
    img: "racalvin_welcome.png",
    title: "The Open Sea",
    quote: "We aren't just survivors. We are kings of the salt and spray!",
    tip: "The sea is drivable — board the boat at the south-shore harbor and sail out.",
  },
  {
    img: "racalvin_thinking.png",
    title: "Settle the Score",
    quote: "Join me on the waves, and we'll take what's ours!",
    tip: "Six game modes await: PvE Onslaught, Survival, Boss Fight, RTS, MOBA, and RPG Quest.",
  },
  {
    img: "racalvin_pointing.png",
    title: "The World Builder",
    quote: "A captain never digs alone.",
    tip: "The AI Ally can terraform, spawn creatures, and even author quests — just ask it.",
  },
];

/** Intro sequence phases (mirrors the Voxel Grudge intro video). */
type Phase = "initiating" | "lock" | "title";

export function LoadingScreen({
  progress,
  ready,
  onFinished,
}: {
  /** Boot model preload progress (from Engine.bootProgress()). */
  progress: { done: number; total: number };
  /** True once the engine's ready promise resolved. */
  ready: boolean;
  /** Called after the exit fade completes (or on skip). */
  onFinished: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("initiating");
  const [card, setCard] = useState(0);
  const [cardVisible, setCardVisible] = useState(true);
  const [exiting, setExiting] = useState(false);
  const mountedAt = useRef(Date.now());
  const finishedRef = useRef(false);
  const cardFadeT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const finishT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Intro sequence: INITIATING (0–1.8s) → crosshair lock (1.8–3s) → title.
  useEffect(() => {
    const t1 = setTimeout(() => setPhase("lock"), 1800);
    const t2 = setTimeout(() => setPhase("title"), 3000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // Rotate tale cards with a short fade between them.
  useEffect(() => {
    const iv = setInterval(() => {
      setCardVisible(false);
      cardFadeT.current = setTimeout(() => {
        setCard((c) => (c + 1) % TALE_CARDS.length);
        setCardVisible(true);
      }, 350);
    }, CARD_MS);
    return () => {
      clearInterval(iv);
      clearTimeout(cardFadeT.current);
      clearTimeout(finishT.current);
    };
  }, []);

  const finish = useMemo(
    () => () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setExiting(true);
      finishT.current = setTimeout(onFinished, FADE_MS);
    },
    [onFinished],
  );

  // Auto-dismiss when the engine is ready and the minimum time has elapsed.
  useEffect(() => {
    if (!ready) return;
    const remaining = Math.max(0, MIN_SHOW_MS - (Date.now() - mountedAt.current));
    const t = setTimeout(finish, remaining);
    return () => clearTimeout(t);
  }, [ready, finish]);

  const pct =
    progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const c = TALE_CARDS[card];

  return (
    <div
      data-testid="overlay-loading"
      className="fixed inset-0 z-[200] flex flex-col items-center justify-between overflow-hidden bg-[#07090d] text-white transition-opacity"
      style={{ opacity: exiting ? 0 : 1, transitionDuration: `${FADE_MS}ms` }}
    >
      <style>{`
        @keyframes vg-float { 0%,100% { transform: translateY(-6px) rotate(45deg); } 50% { transform: translateY(6px) rotate(45deg); } }
        @keyframes vg-scan { 0% { transform: translateY(-100%); } 100% { transform: translateY(100vh); } }
        @keyframes vg-lock { 0% { transform: scale(2.2); opacity: 0; } 60% { transform: scale(1); opacity: 1; } 70% { transform: scale(1.15); } 100% { transform: scale(1); opacity: 1; } }
        @keyframes vg-title-in { 0% { transform: translateY(24px) scale(0.94); opacity: 0; } 100% { transform: translateY(0) scale(1); opacity: 1; } }
        @keyframes vg-blink { 0%,100% { opacity: 1; } 50% { opacity: 0.25; } }
      `}</style>

      {/* faint voxel grid backdrop + scanline */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(#3b82f6 1px, transparent 1px), linear-gradient(90deg, #3b82f6 1px, transparent 1px)",
          backgroundSize: "42px 42px",
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-blue-400/10 to-transparent"
        style={{ animation: "vg-scan 5s linear infinite" }}
      />

      {/* ---- centre: Voxel Grudge intro sequence ---- */}
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
        {phase === "initiating" && (
          <div className="flex flex-col items-center gap-6">
            <div className="flex h-28 w-28 items-center justify-center border-2 border-dashed border-blue-400/60">
              <div
                className="h-10 w-10 bg-blue-500"
                style={{ animation: "vg-float 2.2s ease-in-out infinite" }}
              />
            </div>
            <div
              className="font-mono text-sm tracking-[0.4em] text-blue-300"
              style={{ animation: "vg-blink 1.1s steps(1) infinite" }}
            >
              INITIATING
            </div>
          </div>
        )}

        {phase === "lock" && (
          <div
            className="relative h-32 w-32"
            style={{ animation: "vg-lock 900ms ease-out forwards" }}
          >
            <div className="absolute left-0 top-0 h-6 w-6 border-l-2 border-t-2 border-red-400" />
            <div className="absolute right-0 top-0 h-6 w-6 border-r-2 border-t-2 border-red-400" />
            <div className="absolute bottom-0 left-0 h-6 w-6 border-b-2 border-l-2 border-red-400" />
            <div className="absolute bottom-0 right-0 h-6 w-6 border-b-2 border-r-2 border-red-400" />
            <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-400" />
          </div>
        )}

        {phase === "title" && (
          <div
            className="flex flex-col items-center gap-2 text-center"
            style={{ animation: "vg-title-in 700ms cubic-bezier(0.22,1,0.36,1) forwards" }}
          >
            <h1 className="text-5xl font-black tracking-[0.18em] text-white drop-shadow-[0_0_24px_rgba(59,130,246,0.45)] md:text-6xl">
              VOXEL GRUDGE
            </h1>
            <p className="font-mono text-xs tracking-[0.5em] text-blue-300/80">
              BREAK THE SYSTEM
            </p>
          </div>
        )}
      </div>

      {/* ---- bottom: Racalvin tale card + progress ---- */}
      <div className="relative z-10 w-full max-w-3xl px-6 pb-8">
        <div
          className="flex items-end gap-4 transition-opacity duration-300"
          style={{ opacity: cardVisible ? 1 : 0 }}
        >
          <img
            src={art(c.img)}
            alt=""
            draggable={false}
            className="h-36 w-auto shrink-0 select-none object-contain drop-shadow-[0_8px_24px_rgba(212,175,55,0.25)] md:h-44"
          />
          <div className="mb-2 flex-1">
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-amber-300/90">
              {c.title}
            </div>
            <p className="mt-1 text-sm italic text-white/70">“{c.quote}”</p>
            <p className="mt-2 text-sm text-blue-200">
              <span className="mr-2 rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-blue-300">
                Tip
              </span>
              {c.tip}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between font-mono text-[11px] tracking-widest text-white/50">
            <span>
              {ready
                ? `ENTERING ${getWorldName().toUpperCase()}`
                : progress.total > 0
                  ? `LOADING MODELS ${progress.done}/${progress.total}`
                  : "PREPARING WORLD"}
            </span>
            <span>{ready ? "100%" : `${pct}%`}</span>
          </div>
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded bg-white/10">
            <div
              className="h-full rounded bg-gradient-to-r from-blue-500 to-cyan-400 transition-[width] duration-500"
              style={{ width: `${ready ? 100 : pct}%` }}
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end">
          <button
            type="button"
            data-testid="button-skip-loading"
            onClick={finish}
            className="rounded border border-white/15 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-white/60 transition-colors hover:border-white/40 hover:text-white"
          >
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}
