import { useRef, useState } from "react";
import { useShareWorld } from "@workspace/api-client-react";
import type { VoxelEngine } from "@/lib/voxelEngine";
import {
  EDITOR_BLOCKS,
  TRIGGER_EVENTS,
  type EditorTool,
  type SceneObject,
  type SceneDoc,
  type NpcBehavior,
  type TriggerEvent,
} from "@/lib/editorTypes";
import { CHARACTERS, PROPS, ANIMALS, CREATURES, TOOLS as TOOL_MODELS, WEAPONS } from "@/lib/modelLibrary";
import {
  BLOCK_CATALOG,
  CATALOG_CATEGORIES,
  catalogByCategory,
  catalogPlaceType,
} from "@/lib/blockCatalog";
import {
  buildWorldFile,
  parseWorldFile,
  slugify,
  type WorldFileParams,
} from "@/lib/worldShare";
import { NPC_DEFS } from "@/lib/npcs";
import {
  emptyCustom,
  defaultFoeDef,
  defaultMissionDef,
  defaultMovementPreset,
  type CustomContent,
  type CustomFoeDef,
  type CustomMissionDef,
  type CustomLootStack,
  type MovementPreset,
  type MissionObjective,
} from "@/lib/customContent";
import {
  KNOWN_ITEMS,
  KNOWN_ITEMS_DATALIST_ID,
  knownItem,
} from "@/lib/itemPicker";
import { Button } from "@/components/ui/button";
import { GameIcon } from "@/components/GameIcon";

// grid-snapping modular building pieces get their own palette section
const KIT_PIECES = PROPS.filter((p) => p.dir === "kit");
const NON_KIT_PROPS = PROPS.filter((p) => p.dir !== "kit");

const TOOLS: { id: EditorTool; label: string; icon: string; iconKey: string }[] = [
  { id: "select", label: "Select", icon: "🖱️", iconKey: "" },
  { id: "placeBlock", label: "Place Block", icon: "🧱", iconKey: "building-kit" },
  { id: "removeBlock", label: "Remove Block", icon: "⛏️", iconKey: "wooden-pickaxe" },
  { id: "placeProp", label: "Prop", icon: "🌳", iconKey: "asset-manager" },
  { id: "placeNpc", label: "NPC", icon: "🧍", iconKey: "rally" },
  { id: "collider", label: "Collider", icon: "🟦", iconKey: "" },
  { id: "trigger", label: "Trigger", icon: "🟧", iconKey: "custom-hotkey" },
  { id: "path", label: "Path", icon: "➰", iconKey: "move" },
];

function prettyKey(k: string): string {
  return k.replace(/[_-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

interface Props {
  engine: VoxelEngine;
  tool: EditorTool;
  setTool: (t: EditorTool) => void;
  selected: SceneObject | null;
  /** Bumps whenever the scene changes, so the inspector re-reads engine state. */
  rev: number;
  /** Current world-generation params, embedded into exported/shared worlds. */
  world: WorldFileParams;
  /** Persist imported world params + scene to the game save immediately. */
  onWorldImport: (world: WorldFileParams & { name: string }, scene: SceneDoc) => void;
  /** Short status messages surfaced to the player. */
  onToast: (msg: string) => void;
}

export function EditorUI({
  engine,
  tool,
  setTool,
  selected,
  rev,
  world,
  onWorldImport,
  onToast,
}: Props) {
  const [blockType, setBlockType] = useState("grass");
  const [catalogCat, setCatalogCat] = useState(CATALOG_CATEGORIES[0] ?? "");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [propModel, setPropModel] = useState(PROPS[0]?.key ?? "");
  const [prepareSite, setPrepareSiteUi] = useState(() => engine.getPrepareSite());
  const [npcModel, setNpcModel] = useState(CHARACTERS[0]?.key ?? "");
  const [worldName, setWorldName] = useState("My World");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const share = useShareWorld();

  // Catalog block palette: free-text search across all 250 blocks, else the
  // currently-selected category.
  const catalogQuery = catalogSearch.trim().toLowerCase();
  const catalogList = catalogQuery
    ? BLOCK_CATALOG.filter((b) => b.name.toLowerCase().includes(catalogQuery))
    : catalogByCategory(catalogCat);

  const pickTool = (t: EditorTool) => {
    setTool(t);
    engine.setEditorTool(t);
  };

  const exportScene = () => {
    const scene = engine.getScene();
    if (!scene) return;
    const file = buildWorldFile(worldName, world, scene);
    const blob = new Blob([JSON.stringify(file, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugify(file.name)}.world.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`⬇ Exported "${file.name}"`);
  };

  const importScene = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      let parsed: ReturnType<typeof parseWorldFile> = null;
      try {
        parsed = parseWorldFile(JSON.parse(String(reader.result)));
      } catch {
        parsed = null;
      }
      if (!parsed) {
        onToast("⚠ That file isn't a valid world.");
        return;
      }
      setWorldName(parsed.name);
      await engine.loadWorld(parsed.world, parsed.scene);
      // Persist the imported world params + scene to the game save so the
      // round-trip survives logout/reload (engine.loadWorld only updates the
      // live engine, not useGame's persisted world state).
      const scene = engine.getScene() ?? parsed.scene;
      onWorldImport({ ...parsed.world, name: parsed.name }, scene);
      onToast(`⬆ Loaded "${parsed.name}"`);
    };
    reader.readAsText(file);
  };

  const shareLink = () => {
    const scene = engine.getScene();
    if (!scene || share.isPending) return;
    const file = buildWorldFile(worldName, world, scene);
    setShareUrl(null);
    share.mutate(
      { data: { name: file.name, data: file as unknown as Record<string, unknown> } },
      {
        onSuccess: (res) => {
          const base = `${window.location.origin}${import.meta.env.BASE_URL}`;
          const url = `${base}?w=${res.code}`;
          setShareUrl(url);
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(url).then(
              () => onToast("🔗 Share link copied to clipboard"),
              () => onToast("🔗 Share link ready"),
            );
          } else {
            onToast("🔗 Share link ready");
          }
        },
        onError: () => onToast("⚠ Couldn't create a share link."),
      },
    );
  };

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Shared searchable item list for the Creator's reward/loot pickers
          (loot item ids + the collect-objective Item Id field). */}
      <datalist id={KNOWN_ITEMS_DATALIST_ID}>
        {KNOWN_ITEMS.map((it) => (
          <option key={it.id} value={it.id} label={`${it.emoji} ${it.name} — ${it.group}`} />
        ))}
      </datalist>
      {/* Tool palette */}
      <div className="rounded-lg border border-card-border bg-card/85 p-2 backdrop-blur">
        <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Tools
        </div>
        <div className="grid grid-cols-4 gap-1">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              onClick={() => pickTool(t.id)}
              title={t.label}
              className={`flex flex-col items-center gap-0.5 rounded-md px-1 py-1.5 text-[10px] font-semibold transition ${
                tool === t.id
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              }`}
            >
              <GameIcon
                name={t.iconKey}
                fallback={t.icon}
                size={20}
                className="leading-none"
              />
              <span className="leading-tight">{t.label}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-1">
          <Button
            size="sm"
            variant="secondary"
            className="flex-1"
            onClick={() => engine.undo()}
          >
            ↩ Undo
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="flex-1"
            onClick={() => engine.redo()}
          >
            ↪ Redo
          </Button>
        </div>
      </div>

      {/* Context palette */}
      {tool === "placeBlock" && (
        <>
          <Palette title="Basic Blocks">
            {EDITOR_BLOCKS.map((b) => (
              <PaletteItem
                key={b.id}
                active={blockType === b.id}
                onClick={() => {
                  setBlockType(b.id);
                  engine.setPlaceBlock(b.id);
                }}
              >
                <span className="mr-1">{b.emoji}</span>
                {b.name}
              </PaletteItem>
            ))}
          </Palette>
          <div className="rounded-lg border border-card-border bg-card/85 p-2 backdrop-blur">
            <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Block Catalog ({BLOCK_CATALOG.length})
            </div>
            <div className="mb-1.5 flex gap-1">
              <input
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search 250 blocks…"
                className="min-w-0 flex-1 rounded-md bg-muted px-2 py-1 text-[11px] outline-none placeholder:text-muted-foreground"
              />
              <select
                value={catalogCat}
                onChange={(e) => setCatalogCat(e.target.value)}
                disabled={!!catalogQuery}
                className="rounded-md bg-muted px-1 py-1 text-[11px] outline-none disabled:opacity-50"
              >
                {CATALOG_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid max-h-48 grid-cols-2 gap-1 overflow-y-auto">
              {catalogList.length === 0 && (
                <div className="col-span-2 py-3 text-center text-[11px] text-muted-foreground">
                  No blocks match “{catalogSearch}”.
                </div>
              )}
              {catalogList.map((b) => {
                const placeType = catalogPlaceType(b.id);
                return (
                  <button
                    key={b.id}
                    onClick={() => {
                      setBlockType(placeType);
                      engine.setPlaceBlock(placeType);
                    }}
                    title={b.name}
                    className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[10px] font-semibold transition ${
                      blockType === placeType
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted hover:bg-muted/70"
                    }`}
                  >
                    <GameIcon name={b.id} size={22} fallback="🧊" />
                    <span className="truncate">{b.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
      {tool === "placeProp" && (
        <>
          <div className="rounded-lg border border-card-border bg-card/85 p-2 backdrop-blur">
            <label
              className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold"
              title="When placing a building, automatically level a terrain pad under it, clear trees/rocks in its footprint, and face its door downhill"
            >
              <input
                type="checkbox"
                checked={prepareSite}
                onChange={(e) => {
                  setPrepareSiteUi(e.target.checked);
                  engine.setPrepareSite(e.target.checked);
                }}
              />
              Prepare site (level ground for buildings)
            </label>
          </div>
          <Palette title="Building Kit">
            {KIT_PIECES.map((p) => (
              <PaletteItem
                key={p.key}
                active={propModel === p.key}
                onClick={() => {
                  setPropModel(p.key);
                  engine.setPlaceProp(p.key);
                }}
              >
                {prettyKey(p.key)}
              </PaletteItem>
            ))}
          </Palette>
          <Palette title="Prop">
            {[...NON_KIT_PROPS, ...TOOL_MODELS].map((p) => (
              <PaletteItem
                key={p.key}
                active={propModel === p.key}
                onClick={() => {
                  setPropModel(p.key);
                  engine.setPlaceProp(p.key);
                }}
              >
                {prettyKey(p.key)}
              </PaletteItem>
            ))}
          </Palette>
        </>
      )}
      {tool === "placeNpc" && (
        <Palette title="NPC Model">
          {[...CHARACTERS, ...ANIMALS, ...CREATURES].map((c) => (
            <PaletteItem
              key={c.key}
              active={npcModel === c.key}
              onClick={() => {
                setNpcModel(c.key);
                engine.setPlaceNpc(c.key);
              }}
            >
              {prettyKey(c.key)}
            </PaletteItem>
          ))}
        </Palette>
      )}

      {/* Inspector */}
      <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-card-border bg-card/85 p-3 backdrop-blur">
        <Inspector engine={engine} selected={selected} key={`${selected?.id ?? "none"}-${rev}`} />
      </div>

      {/* Creator: custom foes / missions / movement presets */}
      <CreatorPanel engine={engine} rev={rev} onToast={onToast} />

      {/* Scene actions */}
      <div className="rounded-lg border border-card-border bg-card/85 p-2 backdrop-blur">
        <Field label="World Name">
          <input
            type="text"
            value={worldName}
            maxLength={60}
            onChange={(e) => setWorldName(e.target.value)}
            placeholder="My World"
            className={inputCls}
          />
        </Field>
        <div className="mt-2 grid grid-cols-3 gap-1">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => engine.setSpawnHere()}
            title="Set the Play-mode spawn point at the camera target"
            className="flex items-center justify-center gap-1"
          >
            <GameIcon name="rally" fallback="⚑" size={16} />
            Spawn
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={exportScene}
            title="Download this world as a file"
            className="flex items-center justify-center gap-1"
          >
            <GameIcon name="survey-map" fallback="⬇" size={16} />
            Export
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => fileRef.current?.click()}
            title="Load a world from a file"
            className="flex items-center justify-center gap-1"
          >
            <GameIcon name="load-cart" fallback="⬆" size={16} />
            Import
          </Button>
        </div>
        <Button
          size="sm"
          className="mt-1 flex w-full items-center justify-center gap-1"
          onClick={shareLink}
          disabled={share.isPending}
          title="Create a link others can open to load this world"
        >
          {share.isPending ? (
            "Creating link…"
          ) : (
            <>
              <GameIcon name="world-sync" fallback="🔗" size={16} />
              Share Link
            </>
          )}
        </Button>
        {shareUrl && (
          <div className="mt-2 flex items-center gap-1 rounded-md border border-card-border bg-background p-1.5">
            <input
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 bg-transparent font-mono text-[10px] outline-none"
            />
            <Button
              size="sm"
              variant="secondary"
              className="h-6 px-2 text-[10px]"
              onClick={() => {
                navigator.clipboard?.writeText(shareUrl).then(
                  () => onToast("🔗 Copied"),
                  () => undefined,
                );
              }}
            >
              Copy
            </Button>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importScene(f);
            e.target.value = "";
          }}
        />
        <p className="mt-2 font-mono text-[10px] leading-snug text-muted-foreground">
          Drag to orbit · click to use tool · right-click ends a path.
        </p>
      </div>
    </div>
  );
}

function Palette({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-card-border bg-card/85 p-2 backdrop-blur">
      <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto">
        {children}
      </div>
    </div>
  );
}

function PaletteItem({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
        active ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/70"
      }`}
    >
      {children}
    </button>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-0.5 block font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-md border border-card-border bg-background px-2 py-1 text-xs";

function NumberRow({
  label,
  value,
  step = 0.5,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        className={inputCls}
      />
    </Field>
  );
}

function Vec3Row({
  label,
  value,
  step = 0.5,
  onChange,
}: {
  label: string;
  value: { x: number; y: number; z: number };
  step?: number;
  onChange: (v: { x: number; y: number; z: number }) => void;
}) {
  return (
    <Field label={label}>
      <div className="grid grid-cols-3 gap-1">
        {(["x", "y", "z"] as const).map((axis) => (
          <input
            key={axis}
            type="number"
            step={step}
            value={Math.round(value[axis] * 100) / 100}
            onChange={(e) =>
              onChange({ ...value, [axis]: parseFloat(e.target.value) || 0 })
            }
            className={inputCls}
          />
        ))}
      </div>
    </Field>
  );
}

function Inspector({
  engine,
  selected,
}: {
  engine: VoxelEngine;
  selected: SceneObject | null;
}) {
  if (!selected) {
    return (
      <div className="font-mono text-[11px] leading-relaxed text-muted-foreground">
        <div className="mb-1 font-bold uppercase tracking-wider">Inspector</div>
        Nothing selected. Pick the <b>Select</b> tool and click an object, or
        place something with the other tools.
      </div>
    );
  }

  const up = (patch: Record<string, unknown>) =>
    engine.updateObject(selected.id, patch);
  const del = () => engine.deleteObject(selected.id);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider">
          {selected.kind}
        </span>
        <Button size="sm" variant="destructive" onClick={del}>
          Delete
        </Button>
      </div>

      {"pos" in selected && (
        <Vec3Row
          label="Position"
          value={selected.pos}
          onChange={(pos) => up({ pos })}
        />
      )}

      {(selected.kind === "prop" || selected.kind === "npc") && (
        <>
          <NumberRow
            label="Rotation (yaw)"
            value={selected.yaw}
            step={0.1}
            onChange={(yaw) => up({ yaw })}
          />
          <NumberRow
            label="Scale"
            value={selected.scale}
            step={0.1}
            onChange={(scale) => up({ scale: Math.max(0.1, scale) })}
          />
        </>
      )}

      {selected.kind === "npc" && (
        <>
          <Field label="Chat Personality">
            <select
              value={selected.npcId ?? ""}
              onChange={(e) => up({ npcId: e.target.value || null })}
              className={inputCls}
            >
              <option value="">— none —</option>
              {NPC_DEFS.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Behavior">
            <select
              value={selected.behavior}
              onChange={(e) => up({ behavior: e.target.value as NpcBehavior })}
              className={inputCls}
            >
              <option value="idle">Idle</option>
              <option value="patrol">Patrol (circle)</option>
              <option value="path">Follow Path</option>
              {/* Hostile behaviors route an NPC through the foe/boss combat AI,
                  which is built on the shared hero rig. Animals & creatures are
                  self-animated decorative models, so we keep them out of combat. */}
              {![...ANIMALS, ...CREATURES].some((d) => d.key === selected.model) && (
                <>
                  <option value="enemy">Enemy (hostile)</option>
                  <option value="boss">Boss (hostile)</option>
                </>
              )}
            </select>
          </Field>
          {(selected.behavior === "enemy" || selected.behavior === "boss") && (
            <Field label="Custom Foe (Creator)">
              <select
                value={selected.customFoeId ?? ""}
                onChange={(e) => up({ customFoeId: e.target.value || null })}
                className={inputCls}
              >
                <option value="">— default stats —</option>
                {(engine.getScene()?.custom?.foes ?? [])
                  .filter((f) => f.boss === (selected.behavior === "boss"))
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          {selected.behavior === "patrol" && (
            <>
              <NumberRow
                label="Patrol Radius"
                value={selected.patrolRadius ?? 3}
                onChange={(patrolRadius) => up({ patrolRadius })}
              />
              <NumberRow
                label="Patrol Speed"
                value={selected.patrolSpeed ?? 0.5}
                step={0.1}
                onChange={(patrolSpeed) => up({ patrolSpeed })}
              />
            </>
          )}
          {selected.behavior === "path" && (
            <PathPicker engine={engine} value={selected.pathId ?? ""} up={up} />
          )}
        </>
      )}

      {selected.kind === "prop" && (
        <PathPicker
          engine={engine}
          value={selected.pathId ?? ""}
          up={up}
          label="Move Along Path"
        />
      )}

      {(selected.kind === "collider" || selected.kind === "trigger") && (
        <Vec3Row
          label="Size"
          value={selected.size}
          onChange={(size) =>
            up({
              size: {
                x: Math.max(0.5, size.x),
                y: Math.max(0.5, size.y),
                z: Math.max(0.5, size.z),
              },
            })
          }
        />
      )}

      {selected.kind === "trigger" && (
        <TriggerFields engine={engine} trigger={selected} up={up} />
      )}

      {selected.kind === "path" && (
        <>
          <div className="font-mono text-[11px] text-muted-foreground">
            {selected.waypoints.length} waypoint
            {selected.waypoints.length === 1 ? "" : "s"}. Use the Path tool and
            click the ground to add more.
          </div>
          <NumberRow
            label="Speed"
            value={selected.speed}
            step={0.5}
            onChange={(speed) => up({ speed })}
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={selected.loop}
              onChange={(e) => up({ loop: e.target.checked })}
            />
            Loop
          </label>
        </>
      )}
    </div>
  );
}

function PathPicker({
  engine,
  value,
  up,
  label = "Path",
}: {
  engine: VoxelEngine;
  value: string;
  up: (patch: Record<string, unknown>) => void;
  label?: string;
}) {
  const scene = engine.getScene();
  const paths = scene?.paths ?? [];
  return (
    <Field label={label}>
      <select
        value={value}
        onChange={(e) => up({ pathId: e.target.value || null })}
        className={inputCls}
      >
        <option value="">— none —</option>
        {paths.map((p) => (
          <option key={p.id} value={p.id}>
            {p.id} ({p.waypoints.length} pts)
          </option>
        ))}
      </select>
    </Field>
  );
}

function TriggerFields({
  engine,
  trigger,
  up,
}: {
  engine: VoxelEngine;
  trigger: Extract<SceneObject, { kind: "trigger" }>;
  up: (patch: Record<string, unknown>) => void;
}) {
  return (
    <>
      <Field label="Event">
        <select
          value={trigger.event}
          onChange={(e) => up({ event: e.target.value as TriggerEvent })}
          className={inputCls}
        >
          {TRIGGER_EVENTS.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.emoji} {ev.name}
            </option>
          ))}
        </select>
      </Field>

      {trigger.event === "message" && (
        <Field label="Message">
          <textarea
            value={trigger.message ?? ""}
            onChange={(e) => up({ message: e.target.value })}
            rows={2}
            className={inputCls}
          />
        </Field>
      )}

      {trigger.event === "spawn" && (
        <Field label="Spawn Prop">
          <select
            value={trigger.spawnModel ?? ""}
            onChange={(e) => up({ spawnModel: e.target.value || undefined })}
            className={inputCls}
          >
            <option value="">— pick —</option>
            {[...PROPS, ...TOOL_MODELS].map((p) => (
              <option key={p.key} value={p.key}>
                {prettyKey(p.key)}
              </option>
            ))}
          </select>
        </Field>
      )}

      {trigger.event === "quest" && (
        <>
          <Field label="Quest Title">
            <input
              type="text"
              value={trigger.questTitle ?? ""}
              onChange={(e) => up({ questTitle: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="From NPC">
            <select
              value={trigger.questNpcId ?? ""}
              onChange={(e) => up({ questNpcId: e.target.value || undefined })}
              className={inputCls}
            >
              <option value="">— none —</option>
              {NPC_DEFS.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </Field>
        </>
      )}

      {trigger.event === "teleport" && (
        <Vec3Row
          label="Teleport To"
          value={trigger.teleport ?? { x: 0, y: 40, z: 0 }}
          onChange={(teleport) => up({ teleport })}
        />
      )}

      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={trigger.once}
          onChange={(e) => up({ once: e.target.checked })}
        />
        Fire only once
      </label>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Creator panel: author custom foes, missions & movement presets      */
/* ------------------------------------------------------------------ */

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`;

function CreatorPanel({
  engine,
  rev,
  onToast,
}: {
  engine: VoxelEngine;
  rev: number;
  onToast: (msg: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"foes" | "missions" | "movement">("foes");
  // which def is expanded for editing, per tab
  const [editId, setEditId] = useState<string | null>(null);
  void rev; // re-read engine scene state whenever the scene changes

  const custom: CustomContent = engine.getScene()?.custom ?? emptyCustom();
  const write = (next: CustomContent) => engine.setCustomContent(next);

  const counts = `${custom.foes.length} foes · ${custom.missions.length} missions · ${custom.movement.length} presets`;

  return (
    <div className="rounded-lg border border-card-border bg-card/85 p-2 backdrop-blur">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
      >
        <span>🛠 Creator</span>
        <span className="normal-case tracking-normal">
          {counts} {open ? "▾" : "▸"}
        </span>
      </button>
      {open && (
        <>
          <div className="mt-2 grid grid-cols-3 gap-1">
            {(
              [
                ["foes", "Foes"],
                ["missions", "Missions"],
                ["movement", "Movement"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => {
                  setTab(id);
                  setEditId(null);
                }}
                className={`rounded-md px-1 py-1 text-[10px] font-semibold transition ${
                  tab === id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted hover:bg-muted/70"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
            {tab === "foes" && (
              <FoesTab
                custom={custom}
                write={write}
                editId={editId}
                setEditId={setEditId}
                onToast={onToast}
              />
            )}
            {tab === "missions" && (
              <MissionsTab
                custom={custom}
                write={write}
                editId={editId}
                setEditId={setEditId}
                onToast={onToast}
              />
            )}
            {tab === "movement" && (
              <MovementTab
                custom={custom}
                write={write}
                editId={editId}
                setEditId={setEditId}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function CreatorRow({
  title,
  subtitle,
  active,
  onEdit,
  onDelete,
}: {
  title: string;
  subtitle: string;
  active: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 ${
        active ? "bg-primary/15" : "bg-muted"
      }`}
    >
      <button onClick={onEdit} className="min-w-0 flex-1 text-left">
        <div className="truncate text-[11px] font-semibold">{title}</div>
        <div className="truncate text-[10px] text-muted-foreground">{subtitle}</div>
      </button>
      <button
        onClick={onDelete}
        title="Delete"
        className="shrink-0 rounded px-1 text-[11px] text-destructive hover:bg-destructive/10"
      >
        ✕
      </button>
    </div>
  );
}

function LootEditor({
  loot,
  onChange,
  label,
}: {
  loot: CustomLootStack[];
  onChange: (loot: CustomLootStack[]) => void;
  label: string;
}) {
  return (
    <div>
      <div className="mb-0.5 flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <button
          onClick={() =>
            onChange([
              ...loot,
              { id: "gold", name: "Gold", emoji: "🪙", count: 1 },
            ])
          }
          disabled={loot.length >= 8}
          className="rounded bg-muted px-1.5 text-[10px] font-semibold hover:bg-muted/70 disabled:opacity-40"
        >
          + Add
        </button>
      </div>
      {loot.map((l, i) => (
        <div key={i} className="mb-1 grid grid-cols-[1fr_1fr_3rem_2.5rem_1.25rem] gap-1">
          <input
            value={l.id}
            placeholder="item id"
            list={KNOWN_ITEMS_DATALIST_ID}
            onChange={(e) => {
              const id = e.target.value;
              const next = [...loot];
              // Picking a known item auto-fills its display name + emoji
              // (and 3D-icon model for tools); free text keeps manual fields.
              const k = knownItem(id);
              next[i] = k
                ? { ...l, id, name: k.name, emoji: k.emoji, ...(k.model ? { model: k.model } : {}) }
                : { ...l, id };
              onChange(next);
            }}
            className={inputCls}
          />
          <input
            value={l.name}
            placeholder="name"
            onChange={(e) => {
              const next = [...loot];
              next[i] = { ...l, name: e.target.value };
              onChange(next);
            }}
            className={inputCls}
          />
          <input
            value={l.emoji}
            placeholder="🪙"
            onChange={(e) => {
              const next = [...loot];
              next[i] = { ...l, emoji: e.target.value };
              onChange(next);
            }}
            className={inputCls}
          />
          <input
            type="number"
            min={1}
            value={l.count}
            onChange={(e) => {
              const next = [...loot];
              next[i] = { ...l, count: Math.max(1, parseInt(e.target.value) || 1) };
              onChange(next);
            }}
            className={inputCls}
          />
          <button
            onClick={() => onChange(loot.filter((_, j) => j !== i))}
            className="text-[11px] text-destructive"
            title="Remove"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

function FoesTab({
  custom,
  write,
  editId,
  setEditId,
  onToast,
}: {
  custom: CustomContent;
  write: (c: CustomContent) => void;
  editId: string | null;
  setEditId: (id: string | null) => void;
  onToast: (msg: string) => void;
}) {
  const upFoe = (id: string, patch: Partial<CustomFoeDef>) =>
    write({
      ...custom,
      foes: custom.foes.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    });
  const add = (boss: boolean) => {
    if (custom.foes.length >= 32) {
      onToast("⚠ Foe limit reached (32).");
      return;
    }
    const def = defaultFoeDef(uid(boss ? "boss" : "foe"), boss);
    write({ ...custom, foes: [...custom.foes, def] });
    setEditId(def.id);
  };
  const editing = editId ? custom.foes.find((f) => f.id === editId) : undefined;
  return (
    <>
      <div className="grid grid-cols-2 gap-1">
        <Button size="sm" variant="secondary" onClick={() => add(false)}>
          + Foe
        </Button>
        <Button size="sm" variant="secondary" onClick={() => add(true)}>
          + Boss
        </Button>
      </div>
      {custom.foes.length === 0 && (
        <p className="py-1 text-center text-[10px] text-muted-foreground">
          Author a foe, then link it to an Enemy/Boss NPC in the inspector.
        </p>
      )}
      {custom.foes.map((f) => (
        <CreatorRow
          key={f.id}
          title={`${f.boss ? "👑 " : "⚔ "}${f.name}`}
          subtitle={`${f.hp} HP · ${f.dmg} dmg · ${f.boss ? `${f.stages} stage${f.stages > 1 ? "s" : ""}` : "basic"}`}
          active={editId === f.id}
          onEdit={() => setEditId(editId === f.id ? null : f.id)}
          onDelete={() => {
            write({ ...custom, foes: custom.foes.filter((x) => x.id !== f.id) });
            if (editId === f.id) setEditId(null);
          }}
        />
      ))}
      {editing && (
        <div className="space-y-1.5 rounded-md border border-card-border bg-background/60 p-2">
          <Field label="Name">
            <input
              value={editing.name}
              maxLength={40}
              onChange={(e) => upFoe(editing.id, { name: e.target.value })}
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-2 gap-1">
            <NumberRow label="HP" value={editing.hp} step={10} onChange={(hp) => upFoe(editing.id, { hp })} />
            <NumberRow label="Damage" value={editing.dmg} step={1} onChange={(dmg) => upFoe(editing.id, { dmg })} />
            <NumberRow label="Speed" value={editing.speed} step={0.2} onChange={(speed) => upFoe(editing.id, { speed })} />
            <NumberRow label="Reach" value={editing.reach} step={0.2} onChange={(reach) => upFoe(editing.id, { reach })} />
            <NumberRow label="Aggro Range" value={editing.aggro} step={1} onChange={(aggro) => upFoe(editing.id, { aggro })} />
            <NumberRow label="Windup (s)" value={editing.windup} step={0.05} onChange={(windup) => upFoe(editing.id, { windup })} />
          </div>
          <Field label="Attack Style">
            <select
              value={editing.style}
              onChange={(e) =>
                upFoe(editing.id, { style: e.target.value as CustomFoeDef["style"] })
              }
              className={inputCls}
            >
              <option value="auto">Auto (match model)</option>
              <option value="sword">Sword swings</option>
              <option value="unarmed">Unarmed punches</option>
            </select>
          </Field>
          <Field label="Held Weapon">
            <select
              value={editing.weaponModel ?? ""}
              onChange={(e) =>
                upFoe(editing.id, { weaponModel: e.target.value || null })
              }
              className={inputCls}
            >
              <option value="">Auto (match attack style)</option>
              {WEAPONS.map((w) => (
                <option key={w.key} value={w.key}>
                  {w.key.replace(/_/g, " ")}
                </option>
              ))}
              {TOOL_MODELS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.key.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </Field>
          {editing.boss && (
            <div className="grid grid-cols-2 gap-1">
              <Field label="Enrage Stages">
                <select
                  value={editing.stages}
                  onChange={(e) => upFoe(editing.id, { stages: parseInt(e.target.value) || 1 })}
                  className={inputCls}
                >
                  <option value={1}>1 (never)</option>
                  <option value={2}>2 (at 50% HP)</option>
                  <option value={3}>3 (50% + 25%)</option>
                </select>
              </Field>
              <NumberRow
                label="AOE Radius"
                value={editing.aoeRadius}
                step={0.5}
                onChange={(aoeRadius) => upFoe(editing.id, { aoeRadius })}
              />
            </div>
          )}
          <LootEditor
            label="Loot Drops"
            loot={editing.loot}
            onChange={(loot) => upFoe(editing.id, { loot })}
          />
        </div>
      )}
    </>
  );
}

function MissionsTab({
  custom,
  write,
  editId,
  setEditId,
  onToast,
}: {
  custom: CustomContent;
  write: (c: CustomContent) => void;
  editId: string | null;
  setEditId: (id: string | null) => void;
  onToast: (msg: string) => void;
}) {
  const upMission = (id: string, patch: Partial<CustomMissionDef>) =>
    write({
      ...custom,
      missions: custom.missions.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });
  const add = () => {
    if (custom.missions.length >= 32) {
      onToast("⚠ Mission limit reached (32).");
      return;
    }
    const def = defaultMissionDef(uid("mission"));
    write({ ...custom, missions: [...custom.missions, def] });
    setEditId(def.id);
  };
  const editing = editId
    ? custom.missions.find((m) => m.id === editId)
    : undefined;
  const setObjective = (id: string, objective: MissionObjective) =>
    upMission(id, { objective });
  return (
    <>
      <Button size="sm" variant="secondary" className="w-full" onClick={add}>
        + Mission
      </Button>
      {custom.missions.length === 0 && (
        <p className="py-1 text-center text-[10px] text-muted-foreground">
          Missions appear in the Quests tab for players to accept.
        </p>
      )}
      {custom.missions.map((m) => (
        <CreatorRow
          key={m.id}
          title={`🎯 ${m.title}`}
          subtitle={`${m.objective.type} · +${m.rewardXp} XP`}
          active={editId === m.id}
          onEdit={() => setEditId(editId === m.id ? null : m.id)}
          onDelete={() => {
            write({
              ...custom,
              missions: custom.missions.filter((x) => x.id !== m.id),
            });
            if (editId === m.id) setEditId(null);
          }}
        />
      ))}
      {editing && (
        <div className="space-y-1.5 rounded-md border border-card-border bg-background/60 p-2">
          <Field label="Title">
            <input
              value={editing.title}
              maxLength={60}
              onChange={(e) => upMission(editing.id, { title: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Description">
            <input
              value={editing.description}
              maxLength={240}
              onChange={(e) => upMission(editing.id, { description: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Objective">
            <select
              value={editing.objective.type}
              onChange={(e) => {
                const t = e.target.value;
                if (t === "kill")
                  setObjective(editing.id, { type: "kill", target: "any", count: 3 });
                else if (t === "collect")
                  setObjective(editing.id, {
                    type: "collect",
                    itemId: "wood",
                    itemName: "Wood",
                    count: 10,
                  });
                else
                  setObjective(editing.id, { type: "reach", x: 0, y: 40, z: 0, radius: 3 });
              }}
              className={inputCls}
            >
              <option value="kill">Defeat foes</option>
              <option value="collect">Collect items</option>
              <option value="reach">Reach a spot</option>
            </select>
          </Field>
          {editing.objective.type === "kill" && (
            <div className="grid grid-cols-2 gap-1">
              <Field label="Target">
                <select
                  value={editing.objective.target}
                  onChange={(e) =>
                    setObjective(editing.id, {
                      ...(editing.objective as { type: "kill"; target: string; count: number }),
                      target: e.target.value,
                    })
                  }
                  className={inputCls}
                >
                  <option value="any">Any foe</option>
                  <option value="boss">Bosses only</option>
                  {custom.foes.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </Field>
              <NumberRow
                label="Count"
                value={editing.objective.count}
                step={1}
                onChange={(count) =>
                  setObjective(editing.id, {
                    ...(editing.objective as { type: "kill"; target: string; count: number }),
                    count: Math.max(1, Math.round(count)),
                  })
                }
              />
            </div>
          )}
          {editing.objective.type === "collect" && (
            <div className="grid grid-cols-3 gap-1">
              <Field label="Item Id">
                <input
                  value={editing.objective.itemId}
                  list={KNOWN_ITEMS_DATALIST_ID}
                  onChange={(e) => {
                    const itemId = e.target.value;
                    const obj = editing.objective as {
                      type: "collect";
                      itemId: string;
                      itemName: string;
                      count: number;
                    };
                    // Picking a known item also fills the display name.
                    const k = knownItem(itemId);
                    setObjective(
                      editing.id,
                      k
                        ? { ...obj, itemId, itemName: k.name }
                        : { ...obj, itemId },
                    );
                  }}
                  className={inputCls}
                />
              </Field>
              <Field label="Item Name">
                <input
                  value={editing.objective.itemName}
                  onChange={(e) =>
                    setObjective(editing.id, {
                      ...(editing.objective as {
                        type: "collect";
                        itemId: string;
                        itemName: string;
                        count: number;
                      }),
                      itemName: e.target.value,
                    })
                  }
                  className={inputCls}
                />
              </Field>
              <NumberRow
                label="Count"
                value={editing.objective.count}
                step={1}
                onChange={(count) =>
                  setObjective(editing.id, {
                    ...(editing.objective as {
                      type: "collect";
                      itemId: string;
                      itemName: string;
                      count: number;
                    }),
                    count: Math.max(1, Math.round(count)),
                  })
                }
              />
            </div>
          )}
          {editing.objective.type === "reach" && (
            <>
              <Vec3Row
                label="Spot (x/y/z)"
                value={{
                  x: editing.objective.x,
                  y: editing.objective.y,
                  z: editing.objective.z,
                }}
                onChange={(v) =>
                  setObjective(editing.id, {
                    ...(editing.objective as {
                      type: "reach";
                      x: number;
                      y: number;
                      z: number;
                      radius: number;
                    }),
                    x: v.x,
                    y: v.y,
                    z: v.z,
                  })
                }
              />
              <NumberRow
                label="Radius"
                value={editing.objective.radius}
                step={0.5}
                onChange={(radius) =>
                  setObjective(editing.id, {
                    ...(editing.objective as {
                      type: "reach";
                      x: number;
                      y: number;
                      z: number;
                      radius: number;
                    }),
                    radius: Math.max(1, radius),
                  })
                }
              />
            </>
          )}
          <NumberRow
            label="Reward XP"
            value={editing.rewardXp}
            step={10}
            onChange={(rewardXp) =>
              upMission(editing.id, { rewardXp: Math.max(0, Math.round(rewardXp)) })
            }
          />
          <LootEditor
            label="Reward Items"
            loot={editing.rewardItems}
            onChange={(rewardItems) => upMission(editing.id, { rewardItems })}
          />
        </div>
      )}
    </>
  );
}

function MovementTab({
  custom,
  write,
  editId,
  setEditId,
}: {
  custom: CustomContent;
  write: (c: CustomContent) => void;
  editId: string | null;
  setEditId: (id: string | null) => void;
}) {
  const upPreset = (id: string, patch: Partial<MovementPreset>) =>
    write({
      ...custom,
      movement: custom.movement.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  const add = () => {
    if (custom.movement.length >= 32) return;
    const def = defaultMovementPreset(uid("move"));
    write({ ...custom, movement: [...custom.movement, def] });
    setEditId(def.id);
  };
  const editing = editId
    ? custom.movement.find((p) => p.id === editId)
    : undefined;
  return (
    <>
      <Button size="sm" variant="secondary" className="w-full" onClick={add}>
        + Preset
      </Button>
      <label className="flex items-center gap-2 rounded-md bg-muted px-1.5 py-1 text-[11px]">
        <input
          type="radio"
          checked={custom.activeMovementId === null}
          onChange={() => write({ ...custom, activeMovementId: null })}
        />
        Default movement
      </label>
      {custom.movement.map((p) => (
        <div key={p.id} className="flex items-center gap-1.5">
          <input
            type="radio"
            title="Use this preset in Play mode"
            checked={custom.activeMovementId === p.id}
            onChange={() => write({ ...custom, activeMovementId: p.id })}
          />
          <div className="min-w-0 flex-1">
            <CreatorRow
              title={`🏃 ${p.name}`}
              subtitle={`walk ${p.walkSpeed} · sprint ${p.sprintSpeed} · jump ${p.jumpPower}`}
              active={editId === p.id}
              onEdit={() => setEditId(editId === p.id ? null : p.id)}
              onDelete={() => {
                write({
                  ...custom,
                  movement: custom.movement.filter((x) => x.id !== p.id),
                  activeMovementId:
                    custom.activeMovementId === p.id ? null : custom.activeMovementId,
                });
                if (editId === p.id) setEditId(null);
              }}
            />
          </div>
        </div>
      ))}
      {editing && (
        <div className="space-y-1.5 rounded-md border border-card-border bg-background/60 p-2">
          <Field label="Name">
            <input
              value={editing.name}
              maxLength={40}
              onChange={(e) => upPreset(editing.id, { name: e.target.value })}
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-2 gap-1">
            <NumberRow label="Walk Speed" value={editing.walkSpeed} step={0.5} onChange={(walkSpeed) => upPreset(editing.id, { walkSpeed })} />
            <NumberRow label="Sprint Speed" value={editing.sprintSpeed} step={0.5} onChange={(sprintSpeed) => upPreset(editing.id, { sprintSpeed })} />
            <NumberRow label="Jump Power" value={editing.jumpPower} step={0.5} onChange={(jumpPower) => upPreset(editing.id, { jumpPower })} />
            <NumberRow label="Gravity" value={editing.gravity} step={1} onChange={(gravity) => upPreset(editing.id, { gravity })} />
            <NumberRow label="Swim Speed" value={editing.swimSpeed} step={0.5} onChange={(swimSpeed) => upPreset(editing.id, { swimSpeed })} />
            <NumberRow label="Chute Fall" value={editing.parachuteFall} step={0.2} onChange={(parachuteFall) => upPreset(editing.id, { parachuteFall })} />
            <NumberRow label="Chute Drift" value={editing.parachuteDrift} step={0.2} onChange={(parachuteDrift) => upPreset(editing.id, { parachuteDrift })} />
          </div>
          <p className="text-[10px] text-muted-foreground">
            The checked preset applies when anyone plays this world.
          </p>
        </div>
      )}
    </>
  );
}
