import { useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// IntroSplash — plays the Voxel Grudge intro video as the studio's opening
// screen, on top of the boot/loading overlay.
//
// The intro is its own artifact (a live React/Three animation, not an mp4),
// served by the shared proxy at /voxel-grudge-intro/. We embed it in splash
// mode (`?splash=1`): no control bar, plays through once, then posts
// `voxel-grudge-intro-ended` to this window so we can dismiss.
//
// Robustness (the splash must NEVER be able to trap the user):
// - The intro URL is probed with a hard 4s abort before embedding; if the
//   intro app is unreachable or slow the splash quietly skips itself.
// - A global failsafe timer started at MOUNT (independent of probe state)
//   force-dismisses even if every other path stalls.
// - The end message is only accepted from our own iframe on our own origin.
// - "Skip intro" and Esc are always available immediately.
// ---------------------------------------------------------------------------

const INTRO_PATH = "/voxel-grudge-intro/";
const PROBE_TIMEOUT_MS = 4_000;
/** Scene total is 14s; allow load time + a small buffer before force-dismiss. */
const VIDEO_FALLBACK_MS = 19_000;
/** Absolute upper bound on splash lifetime, armed at mount. */
const GLOBAL_FAILSAFE_MS = PROBE_TIMEOUT_MS + VIDEO_FALLBACK_MS + 2_000;
const END_MESSAGE = "voxel-grudge-intro-ended";

export function IntroSplash({ onDone }: { onDone: () => void }) {
  // null = probing, true = show iframe (false never renders — probe failures
  // call finish() directly).
  const [available, setAvailable] = useState<boolean | null>(null);
  const [fading, setFading] = useState(false);
  const doneRef = useRef(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const finishRef = useRef((skipFade = false) => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (skipFade) {
      onDoneRef.current();
    } else {
      setFading(true);
      setTimeout(() => onDoneRef.current(), 450);
    }
  });

  // Global failsafe: no matter what stalls (probe, iframe, message), the
  // splash cannot outlive this timer.
  useEffect(() => {
    const t = setTimeout(() => finishRef.current(), GLOBAL_FAILSAFE_MS);
    return () => clearTimeout(t);
  }, []);

  // Probe: only embed if the intro app answers quickly.
  useEffect(() => {
    let alive = true;
    const ctrl = new AbortController();
    const abortT = setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS);
    fetch(INTRO_PATH, { method: "HEAD", signal: ctrl.signal })
      .then((r) => {
        if (!alive) return;
        if (r.ok) setAvailable(true);
        else finishRef.current(true);
      })
      .catch(() => alive && finishRef.current(true))
      .finally(() => clearTimeout(abortT));
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, []);

  // Dismiss when the video reports it finished (or on the fallback timer).
  useEffect(() => {
    if (available !== true) return;
    const onMsg = (e: MessageEvent) => {
      // Only trust our own iframe, on our own origin (dev + prod are both
      // same-origin behind the shared proxy).
      if (e.origin !== window.location.origin) return;
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      if ((e.data as { type?: string } | null)?.type === END_MESSAGE) finishRef.current();
    };
    window.addEventListener("message", onMsg);
    const t = setTimeout(() => finishRef.current(), VIDEO_FALLBACK_MS);
    return () => {
      window.removeEventListener("message", onMsg);
      clearTimeout(t);
    };
  }, [available]);

  // Esc skips.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") finishRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (available === null) {
    // Probing: hold a plain black cover (with an escape hatch) so there's no
    // flash of the loader before the video appears.
    return (
      <div className="absolute inset-0 z-[60] bg-black">
        <button
          onClick={() => finishRef.current(true)}
          className="absolute bottom-6 right-6 rounded-md border border-white/25 bg-black/50 px-4 py-2 text-sm font-medium text-white/60 transition-colors hover:bg-white/10 hover:text-white"
        >
          Skip intro
        </button>
      </div>
    );
  }

  return (
    <div
      className={`absolute inset-0 z-[60] bg-black transition-opacity duration-500 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <iframe
        ref={iframeRef}
        src={`${INTRO_PATH}?splash=1`}
        title="Voxel Grudge intro"
        className="h-full w-full border-0"
        allow="autoplay"
      />
      <button
        onClick={() => finishRef.current()}
        className="absolute bottom-6 right-6 rounded-md border border-white/25 bg-black/50 px-4 py-2 text-sm font-medium text-white/80 backdrop-blur-sm transition-colors hover:bg-white/10 hover:text-white"
      >
        Skip intro
      </button>
    </div>
  );
}
