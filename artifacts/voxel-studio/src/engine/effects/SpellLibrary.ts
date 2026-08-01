import * as THREE from "three";
import type { ActiveEffect, EffectOptions, EffectsSystem } from "./EffectsSystem";
import {
  BUILTIN_SPELLS,
  loadSpellPreset,
  type SpellPreset,
} from "./spellPresets";
import {
  CoreGlow,
  FlashLight,
  LightningBolt,
  ParticleBurst,
  Shockwave,
} from "./spellPrimitives";

// ---------------------------------------------------------------------------
// Spell library — composes the spell primitives into named, multi-element VFX
// driven entirely by preset data (see spellPresets.ts). A spell is a
// CompositeEffect: a bundle of sub-effects updated/disposed together.
//
// The composition is GENERIC over the preset (its `shader`/category, particle
// distribution, branch count, light, colors), so a brand-new spell only needs a
// preset object — no new code. `registerSpells()` wires every preset into the
// existing EffectsSystem so spells spawn (and obey the concurrent cap) exactly
// like the built-in effects.
// ---------------------------------------------------------------------------

function intOf(hex: string): number {
  return parseInt(hex.replace("#", ""), 16) >>> 0;
}

/** A bundle of sub-effects that live and die together. */
class CompositeEffect implements ActiveEffect {
  constructor(private parts: ActiveEffect[]) {}
  update(dt: number): boolean {
    let anyAlive = false;
    for (const p of this.parts) {
      if (p.update(dt)) anyAlive = true;
    }
    return anyAlive;
  }
  dispose(): void {
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
  }
}

export class SpellLibrary {
  private presets = new Map<string, SpellPreset>();

  constructor(presets: SpellPreset[] = BUILTIN_SPELLS) {
    for (const p of presets) this.presets.set(p.id, p);
  }

  /** Add or replace a preset from raw `.3dfx.json`-shaped data. */
  load(raw: Record<string, unknown>): boolean {
    const p = loadSpellPreset(raw);
    if (!p) return false;
    this.presets.set(p.id, p);
    return true;
  }

  has(name: string): boolean {
    return this.presets.has(name.toLowerCase());
  }

  names(): string[] {
    return [...this.presets.keys()];
  }

  get(name: string): SpellPreset | undefined {
    return this.presets.get(name.toLowerCase());
  }

  /**
   * Build a composite ActiveEffect for `name` at the given position/scale.
   * Returns null for an unknown spell.
   */
  build(scene: THREE.Scene, name: string, opts: EffectOptions): ActiveEffect | null {
    const preset = this.presets.get(name.toLowerCase());
    if (!preset) return null;

    const at = (opts.position ?? new THREE.Vector3()).clone();
    const scale = clamp(opts.scale ?? 1, 0.25, 4);
    const primary = intOf(preset.colors.primary);
    const secondary = intOf(preset.colors.secondary);
    const dur = preset.timing.duration / preset.timing.speed;
    const parts: ActiveEffect[] = [];

    // Every spell gets a light flare + a bright core flash for punch.
    parts.push(
      new FlashLight(scene, {
        at,
        color: preset.light.color,
        intensity: preset.light.intensity,
        distance: preset.light.distance * scale,
        life: Math.min(dur, 0.5),
      }),
    );
    parts.push(
      new CoreGlow(scene, {
        at,
        color: primary,
        radius: 0.4,
        life: Math.min(dur, 0.45),
        scale,
      }),
    );

    // The main particle cloud, shaped by the preset's distribution/velocity.
    if (preset.particles.count > 0) {
      parts.push(
        new ParticleBurst(scene, {
          at,
          color: primary,
          secondary,
          count: preset.particles.count,
          size: preset.particles.size,
          opacity: preset.particles.opacity,
          additive: preset.particles.blending === "additive",
          distribution: preset.particles.distribution,
          radius: preset.particles.radius,
          speed: speedForShader(preset),
          velocityY: preset.particles.velocityY,
          gravity: preset.particles.gravity,
          life: dur,
          scale,
        }),
      );
    }

    // Category/shader-specific signature primitives.
    const kind = preset.shader || preset.category;
    if (kind === "lightning") {
      parts.push(
        new LightningBolt(scene, {
          at,
          color: primary,
          height: preset.geometry.height,
          width: preset.geometry.width,
          branches: preset.geometry.branches,
          life: Math.min(dur, 0.5),
          scale,
        }),
      );
    } else if (kind === "ice" || kind === "arcane" || kind === "holy") {
      // Nova-style spells: an expanding ground ring.
      parts.push(
        new Shockwave(scene, {
          at,
          color: secondary,
          radius: Math.max(2, preset.particles.radius * 3),
          life: dur,
          scale,
          flat: true,
        }),
      );
    } else if (kind === "fire") {
      // Explosions: an upright shockwave plus a ground ring.
      parts.push(
        new Shockwave(scene, {
          at,
          color: secondary,
          radius: Math.max(2.5, preset.particles.radius * 4),
          life: Math.min(dur, 0.9),
          scale,
          flat: true,
        }),
      );
    }

    return parts.length > 0 ? new CompositeEffect(parts) : null;
  }
}

/** Outward burst speed by spell family (lightning sparks fast; fire billows). */
function speedForShader(preset: SpellPreset): [number, number] {
  const r = preset.particles.radius;
  switch (preset.shader || preset.category) {
    case "lightning":
      return [3, 7];
    case "fire":
      return [1.5, 4];
    case "ice":
      return [2, 5];
    default:
      return [Math.max(1, r), Math.max(2, r * 3)];
  }
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Register every spell in `library` as a factory on the EffectsSystem so it can
 * be spawned by name (and is subject to the system's concurrent-effect cap).
 * Returns the library for name listing / casting.
 */
export function registerSpells(
  effects: EffectsSystem,
  library: SpellLibrary = new SpellLibrary(),
): SpellLibrary {
  for (const name of library.names()) {
    effects.register(name, (scene, opts) => library.build(scene, name, opts));
  }
  return library;
}
