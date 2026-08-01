import { useEffect, useMemo, useState } from "react";
import {
  EFFECT_KINDS,
  FX_COUNT_MAX,
  FX_COUNT_MIN,
  FX_NAME_MAX,
  FX_SCALE_MAX,
  FX_SCALE_MIN,
  FX_TEXT_MAX,
  DEFAULT_EFFECT_CONFIG,
  type EffectConfig,
  type EffectKind,
  type EffectPreset,
} from "@/effects/presets";

/**
 * Effects & Impacts editor. Authors a single EffectConfig and live-previews it
 * through the engine (which spawns it via the same data-driven EffectsSystem as
 * combat/AI — no parallel path), then saves it as a named preset. Rendered both
 * in the world-builder sidebar and as the in-game overlay.
 */
export function EffectsEditor({
  presets,
  onPreview,
  onPlacementChange,
  onSave,
  onRemove,
  onRename,
  onReorder,
  onRestoreDefaults,
}: {
  presets: EffectPreset[];
  onPreview: (config: EffectConfig) => void;
  /**
   * Arm/disarm "click to preview here": pass the current config to arm (an edit
   * click in the world then plays it at that point), or null to disarm. Optional
   * so the in-game overlay (no world to click) can omit it.
   */
  onPlacementChange?: (config: EffectConfig | null) => void;
  onSave: (name: string, config: EffectConfig) => void;
  onRemove: (id: string) => void;
  /** Rename a preset in place (no duplicate). */
  onRename?: (id: string, name: string) => void;
  /** Reorder the preset list (move from index → index). */
  onReorder?: (from: number, to: number) => void;
  /** Re-add any missing curated starter presets. */
  onRestoreDefaults?: () => void;
}) {
  const [cfg, setCfg] = useState<EffectConfig>(DEFAULT_EFFECT_CONFIG);
  const [name, setName] = useState("");
  const [placing, setPlacing] = useState(false);
  // Inline-rename + drag-to-reorder state for the Saved presets list.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const beginRename = (p: EffectPreset) => {
    setEditingId(p.id);
    setEditingName(p.name);
  };
  const commitRename = () => {
    if (editingId) onRename?.(editingId, editingName);
    setEditingId(null);
    setEditingName("");
  };
  const cancelRename = () => {
    setEditingId(null);
    setEditingName("");
  };

  // Keep the engine's armed config in sync while placing (so slider tweaks
  // preview at the next click), and disarm on toggle-off / unmount.
  useEffect(() => {
    if (!onPlacementChange) return;
    onPlacementChange(placing ? cfg : null);
  }, [placing, cfg, onPlacementChange]);
  useEffect(() => {
    return () => onPlacementChange?.(null);
  }, [onPlacementChange]);

  const kind: EffectKind = useMemo(
    () => EFFECT_KINDS.find((k) => k.id === cfg.effect) ?? EFFECT_KINDS[0],
    [cfg.effect],
  );

  const set = <K extends keyof EffectConfig>(key: K, value: EffectConfig[K]) =>
    setCfg((c) => ({ ...c, [key]: value }));

  const loadPreset = (p: EffectPreset) => {
    setCfg({
      effect: p.effect,
      color: p.color,
      scale: p.scale,
      count: p.count,
      text: p.text,
      crit: p.crit,
    });
    setName(p.name);
  };

  const save = () => {
    const n = name.trim();
    if (!n) return;
    onSave(n, cfg);
  };

  return (
    <div className="space-y-3">
      {/* effect kind */}
      <div>
        <label className="mb-1 block text-[10px] uppercase tracking-wide text-muted-foreground">
          Effect
        </label>
        <div className="grid grid-cols-2 gap-1">
          {EFFECT_KINDS.map((k) => (
            <button
              key={k.id}
              onClick={() => set("effect", k.id)}
              title={k.hint}
              className={`rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                cfg.effect === k.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary hover:bg-muted"
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>

      {/* color */}
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={cfg.color}
          onChange={(e) => set("color", e.target.value)}
          className="h-8 w-8 cursor-pointer rounded border border-border bg-transparent"
        />
        <span className="font-mono text-xs text-muted-foreground">{cfg.color}</span>
      </div>

      {/* scale */}
      <Slider
        label="Scale"
        value={cfg.scale}
        min={FX_SCALE_MIN}
        max={FX_SCALE_MAX}
        step={0.05}
        format={(v) => `${v.toFixed(2)}x`}
        onChange={(v) => set("scale", v)}
      />

      {/* count */}
      <Slider
        label="Particles"
        value={cfg.count}
        min={FX_COUNT_MIN}
        max={FX_COUNT_MAX}
        step={1}
        format={(v) => `${Math.round(v)}`}
        onChange={(v) => set("count", Math.round(v))}
      />

      {/* text (popup only) */}
      {kind.hasText && (
        <div>
          <label className="mb-1 block text-[10px] uppercase tracking-wide text-muted-foreground">
            Floating text
          </label>
          <input
            value={cfg.text}
            maxLength={FX_TEXT_MAX}
            onChange={(e) => set("text", e.target.value)}
            placeholder="-24"
            className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm outline-none focus:border-primary"
          />
        </div>
      )}

      {/* crit toggle */}
      {kind.hasCrit && (
        <label className="flex items-center justify-between text-xs">
          <span>Critical hit</span>
          <input
            type="checkbox"
            checked={cfg.crit}
            onChange={(e) => set("crit", e.target.checked)}
            className="h-4 w-4 accent-[hsl(var(--primary))]"
          />
        </label>
      )}

      <button
        onClick={() => onPreview(cfg)}
        className="w-full rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
      >
        Preview
      </button>
      {onPlacementChange && (
        <button
          onClick={() => setPlacing((p) => !p)}
          className={`w-full rounded-md px-3 py-2 text-xs font-medium transition-colors ${
            placing
              ? "bg-primary text-primary-foreground"
              : "bg-secondary hover:bg-muted"
          }`}
        >
          {placing ? "Click in the world… (cancel)" : "Click to preview here"}
        </button>
      )}
      <p className="text-[11px] leading-snug text-muted-foreground">
        {placing
          ? "Left-click a spot in the world to play it there; right-click to cancel."
          : "Preview plays at your aim point in Play, or the view centre while editing."}
      </p>

      {/* save preset */}
      <div className="flex items-center gap-2 border-t border-border pt-3">
        <input
          value={name}
          maxLength={FX_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
          }}
          placeholder="Preset name"
          className="flex-1 rounded-md border border-input bg-background px-2 py-1.5 text-sm outline-none focus:border-primary"
        />
        <button
          onClick={save}
          disabled={!name.trim()}
          className="rounded-md bg-secondary px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-40"
        >
          Save
        </button>
      </div>

      {/* preset library */}
      {(presets.length > 0 || onRestoreDefaults) && (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="block text-[10px] uppercase tracking-wide text-muted-foreground">
              Saved presets
            </label>
            {onRestoreDefaults && (
              <button
                onClick={onRestoreDefaults}
                title="Re-add any missing starter presets"
                className="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Restore defaults
              </button>
            )}
          </div>
          {presets.map((p, index) => {
            const isEditing = editingId === p.id;
            const isDropTarget =
              onReorder &&
              dragIndex !== null &&
              overIndex === index &&
              dragIndex !== index;
            return (
              <div
                key={p.id}
                draggable={!!onReorder && !isEditing}
                onDragStart={() => onReorder && setDragIndex(index)}
                onDragOver={(e) => {
                  if (!onReorder || dragIndex === null) return;
                  e.preventDefault();
                  setOverIndex(index);
                }}
                onDrop={(e) => {
                  if (!onReorder || dragIndex === null) return;
                  e.preventDefault();
                  onReorder(dragIndex, index);
                  setDragIndex(null);
                  setOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setOverIndex(null);
                }}
                className={`flex items-center gap-1 rounded-md border bg-background px-2 py-1 ${
                  isDropTarget ? "border-primary" : "border-border"
                } ${dragIndex === index ? "opacity-50" : ""}`}
              >
                {onReorder && (
                  <span
                    className="shrink-0 cursor-grab select-none px-0.5 text-[11px] leading-none text-muted-foreground active:cursor-grabbing"
                    title="Drag to reorder"
                    aria-label="Drag to reorder"
                  >
                    ⋮⋮
                  </span>
                )}
                {isEditing ? (
                  <input
                    autoFocus
                    value={editingName}
                    maxLength={FX_NAME_MAX}
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitRename();
                      else if (e.key === "Escape") cancelRename();
                    }}
                    className="min-w-0 flex-1 rounded border border-input bg-background px-1.5 py-0.5 text-xs outline-none focus:border-primary"
                  />
                ) : (
                  <button
                    onClick={() => loadPreset(p)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    title="Load into the editor"
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-black/30"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate text-xs">{p.name}</span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {p.effect}
                    </span>
                  </button>
                )}
                {!isEditing && onRename && (
                  <button
                    onClick={() => beginRename(p)}
                    title="Rename preset"
                    className="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    Rename
                  </button>
                )}
                {!isEditing && (
                  <>
                    <button
                      onClick={() =>
                        onPreview({
                          effect: p.effect,
                          color: p.color,
                          scale: p.scale,
                          count: p.count,
                          text: p.text,
                          crit: p.crit,
                        })
                      }
                      title="Preview"
                      className="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      Play
                    </button>
                    <button
                      onClick={() => onRemove(p.id)}
                      title="Delete preset"
                      className="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      ✕
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{label}</span>
        <span className="tabular-nums">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[hsl(var(--primary))]"
      />
    </div>
  );
}
