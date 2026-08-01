import * as THREE from "three";

import { resolveAssetUrl } from "../../assets/cdn";

// ---------------------------------------------------------------------------
// Audio system — a bounded, data-driven sound-effect player.
// ---------------------------------------------------------------------------
// A tiny Web Audio wrapper that plays short positional SFX for the engine's
// combat events (NPC/ally strikes, hits and deaths). Like every other
// subsystem it is composed by the Engine and NEVER imports Engine.ts.
//
// Design constraints (kept deliberately small and safe):
//   - Buffers load lazily on first use and are cached; a failed/duplicate fetch
//     never throws into the game loop.
//   - Each category is a bundle of interchangeable variants; playback picks one
//     at random so repeated events don't sound robotic.
//   - Distance attenuation is a simple linear falloff against a listener point
//     the Engine updates each frame (camera/player position).
//   - Hard caps bound CPU/voices: a global concurrent-voice cap and a
//     per-category minimum interval (throttle) so a swarm can't machine-gun the
//     mixer.
//   - Honours browser autoplay policy: the context starts suspended and is
//     resumed on the first user gesture (and via the Engine's play-mode lock).
// Audio assets are CC BY-ND (see public/assets/audio/CREDITS.txt) and are used
// unmodified.
// ---------------------------------------------------------------------------

/** Named families of interchangeable sound variants. */
export type SfxCategory = "attack" | "hit" | "death" | "alarm";

interface CategoryDef {
  /** Public-relative file names (under assets/audio/sfx/). */
  files: string[];
  /** Base gain for this category (0..1) before distance attenuation. */
  gain: number;
  /** Minimum seconds between two plays of this category (anti-spam throttle). */
  minInterval: number;
}

const SFX_DIR = "assets/audio/sfx/";

// Curated, unmodified subset of the RTS & FPS pack mapped onto combat beats.
const CATEGORIES: Record<SfxCategory, CategoryDef> = {
  attack: { files: ["shot_2.wav", "shot_10.wav", "hit_4.wav"], gain: 0.5, minInterval: 0.06 },
  hit: { files: ["hit_1.wav", "hit_2.wav", "hit_3.wav", "hit_5.wav"], gain: 0.6, minInterval: 0.05 },
  death: { files: ["explosion_4.wav", "misc_2.wav"], gain: 0.7, minInterval: 0.08 },
  // A "call to arms" cue when a pack/village raises the alarm. A longer throttle
  // keeps a crowd waking at once from machine-gunning the same shout.
  alarm: { files: ["shot_7.wav"], gain: 0.55, minInterval: 0.5 },
};

/** Beyond this distance from the listener a sound is effectively silent. */
const MAX_AUDIBLE = 42;
/** Below this distance a sound plays at full category gain. */
const FULL_VOLUME = 6;
/** Most simultaneous voices; extra requests are dropped (not queued). */
const MAX_VOICES = 12;

export interface PlayOptions {
  /** World position of the sound (omitted = non-positional, full volume). */
  position?: THREE.Vector3;
  /** Extra per-call multiplier on top of the category gain (default 1). */
  volume?: number;
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Set<string>();
  private readonly lastPlayed = new Map<SfxCategory, number>();
  private voices = 0;
  private enabled = true;
  private volume = 0.8;
  private readonly listener = new THREE.Vector3();
  private gestureBound = false;
  private disposed = false;
  private readonly onGesture = () => void this.resume();

  constructor() {
    // Lazily create the context on first construction; it stays suspended until
    // a user gesture (browser autoplay policy). Guard for SSR/old browsers.
    const Ctor =
      typeof window !== "undefined"
        ? window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (Ctor) {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.bindGesture();
      // Warm the cache so the first strike isn't a silent miss.
      void this.preload();
    }
  }

  /** Update the listener position used for distance attenuation. */
  setListener(pos: THREE.Vector3): void {
    this.listener.copy(pos);
  }

  /** Toggle all sound on/off (e.g. a settings mute). */
  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  /** Set the master volume (0..1). */
  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  /** Resume the audio context (call from a user gesture). Safe to call often. */
  async resume(): Promise<void> {
    if (this.ctx && this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        /* context resume can reject if torn down; ignore */
      }
    }
    // Once running we no longer need the autoplay-unlock listeners.
    if (this.ctx && this.ctx.state === "running") this.unbindGesture();
  }

  /** Play one random variant of a category at a world position. */
  play(category: SfxCategory, opts: PlayOptions = {}): void {
    if (!this.enabled || !this.ctx || !this.master || this.disposed) return;
    const def = CATEGORIES[category];
    if (!def) return;

    const now = this.ctx.currentTime;
    const last = this.lastPlayed.get(category) ?? -Infinity;
    if (now - last < def.minInterval) return; // throttle anti-spam
    if (this.voices >= MAX_VOICES) return; // voice budget exhausted

    const attenuation = opts.position ? this.attenuate(opts.position) : 1;
    if (attenuation <= 0.001) return; // inaudible — skip the work entirely

    const file = def.files[(Math.random() * def.files.length) | 0];
    const buf = this.buffers.get(file);
    if (!buf) {
      // Not decoded yet — kick off the load so the next event can play it.
      void this.load(file);
      return;
    }

    this.lastPlayed.set(category, now);
    const gain = this.ctx.createGain();
    gain.gain.value = def.gain * (opts.volume ?? 1) * attenuation;
    gain.connect(this.master);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(gain);
    this.voices++;
    src.onended = () => {
      this.voices = Math.max(0, this.voices - 1);
      src.disconnect();
      gain.disconnect();
    };
    src.start();
  }

  /** Linear distance falloff in [0,1] from the listener to a world point. */
  private attenuate(pos: THREE.Vector3): number {
    const d = this.listener.distanceTo(pos);
    if (d <= FULL_VOLUME) return 1;
    if (d >= MAX_AUDIBLE) return 0;
    return 1 - (d - FULL_VOLUME) / (MAX_AUDIBLE - FULL_VOLUME);
  }

  /** Decode every variant once so combat doesn't start silent. */
  private async preload(): Promise<void> {
    const files = new Set<string>();
    for (const def of Object.values(CATEGORIES)) for (const f of def.files) files.add(f);
    await Promise.all([...files].map((f) => this.load(f)));
  }

  private async load(file: string): Promise<void> {
    if (!this.ctx || this.buffers.has(file) || this.loading.has(file)) return;
    this.loading.add(file);
    try {
      const res = await fetch(resolveAssetUrl(import.meta.env.BASE_URL + SFX_DIR + file));
      if (!res.ok) return;
      const raw = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(raw);
      if (!this.disposed) this.buffers.set(file, buf);
    } catch {
      /* a missing/undecodable clip simply stays silent */
    } finally {
      this.loading.delete(file);
    }
  }

  private bindGesture(): void {
    if (this.gestureBound || typeof window === "undefined") return;
    this.gestureBound = true;
    window.addEventListener("pointerdown", this.onGesture, { passive: true });
    window.addEventListener("keydown", this.onGesture, { passive: true });
  }

  private unbindGesture(): void {
    if (!this.gestureBound || typeof window === "undefined") return;
    this.gestureBound = false;
    window.removeEventListener("pointerdown", this.onGesture);
    window.removeEventListener("keydown", this.onGesture);
  }

  dispose(): void {
    this.disposed = true;
    this.unbindGesture();
    this.buffers.clear();
    try {
      this.master?.disconnect();
      void this.ctx?.close();
    } catch {
      /* already closed */
    }
    this.ctx = null;
    this.master = null;
  }
}
