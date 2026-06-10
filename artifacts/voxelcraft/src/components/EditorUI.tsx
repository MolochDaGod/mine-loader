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
import { CHARACTERS, PROPS, ANIMALS, CREATURES, TOOLS as TOOL_MODELS } from "@/lib/modelLibrary";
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
import { Button } from "@/components/ui/button";
import { GameIcon } from "@/components/GameIcon";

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
        <Palette title="Prop">
          {[...PROPS, ...TOOL_MODELS].map((p) => (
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
