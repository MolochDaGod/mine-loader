import { useEffect, useImperativeHandle, useRef, forwardRef, useState } from "react";
import { VoxelEngine } from "@/lib/voxelEngine";
import type {
  SceneDoc,
  SceneObject,
  TriggerObject,
} from "@/lib/editorTypes";
import type {
  EngineMode,
  CombatState,
  RemoteBlockEdit,
  CoopAction,
  CoopHit,
} from "@/lib/voxelEngine";
import type { LootStack } from "@/lib/items";

export interface VoxelCanvasHandle {
  engine: VoxelEngine | null;
}

interface Props {
  seed: number;
  chunkIdx: number;
  tod: number;
  autoRotate: boolean;
  wireframe: boolean;
  scene?: SceneDoc | null;
  onProgress?: (pct: number, msg: string) => void;
  onStream?: (pct: number) => void;
  onReady?: () => void;
  onError?: () => void;
  onSceneChange?: (scene: SceneDoc) => void;
  onSelect?: (obj: SceneObject | null) => void;
  onTrigger?: (t: TriggerObject) => void;
  onModeChange?: (mode: EngineMode) => void;
  onCombat?: (s: CombatState) => void;
  onPrompt?: (text: string | null) => void;
  onLoot?: (loot: LootStack[]) => void;
  onHarvest?: (result: import("@/lib/harvest").HarvestSwingResult) => void;
  onOpenContainer?: (loot: LootStack[], dungeon: boolean) => void;
  onTrapPlaced?: (itemId: string) => void;
  onItemUsed?: (itemId: string) => void;
  onOpenForge?: () => void;
  onTalkVendor?: (id: string, label: string) => void;
  onTalkFriendly?: (id: string, label: string) => void;
  onCloseUi?: () => boolean;
  onQueryUiOpen?: () => boolean;
  onInteractMenu?: (
    menu: import("@/lib/interact").InteractMenuPayload | null,
  ) => void;
  /** Hold-Q harvest ↔ combat mode change from engine */
  onPlayHudModeChange?: (mode: "harvest" | "combat") => void;
  /** Hold-Q radial open/hover/confirm */
  onModeRadial?: (state: {
    open: boolean;
    hover: "combat" | "harvest" | null;
    confirmed?: "combat" | "harvest" | null;
  }) => void;
  /** Tap-Q weapon/tool hotbar cycle from engine */
  onHotbarSwap?: (slotIndex: number) => void;
  onWorkbenchJobDone?: (
    job: import("@/lib/interact").WorkbenchJobInstance,
    output: { itemId: string; name: string; emoji: string; count: number },
  ) => void;
  onFoeKilled?: (kill: {
    name: string;
    isBoss: boolean;
    customId: string | null;
  }) => void;
  onReachTarget?: (id: string) => void;
  /** Auto day-cycle / night edge (session survive_dusk). */
  onTimeOfDay?: (tod: number, isNight: boolean, nightEdge: boolean) => void;
  onBlockEdit?: (e: RemoteBlockEdit) => void;
  onCoopTransient?: (e: RemoteBlockEdit) => void;
  onCoopAction?: (a: CoopAction) => void;
  onCoopHit?: (h: CoopHit) => void;
  onCoopPlayerHit?: (
    id: string,
    foeIdx: number,
    dmg: number,
    aoe: boolean,
  ) => void;
  onCoopPlayerParry?: (foeIdx: number) => void;
  onCoopPvpHit?: (id: string, dmg: number) => void;
}

export const VoxelCanvas = forwardRef<VoxelCanvasHandle, Props>(function VoxelCanvas(
  {
    seed,
    chunkIdx,
    tod,
    autoRotate,
    wireframe,
    scene,
    onProgress,
    onStream,
    onReady,
    onError,
    onSceneChange,
    onSelect,
    onTrigger,
    onModeChange,
    onCombat,
    onPrompt,
    onLoot,
    onHarvest,
    onOpenContainer,
    onTrapPlaced,
    onItemUsed,
    onOpenForge,
    onTalkVendor,
    onTalkFriendly,
    onCloseUi,
    onQueryUiOpen,
    onInteractMenu,
    onPlayHudModeChange,
    onModeRadial,
    onHotbarSwap,
    onWorkbenchJobDone,
    onFoeKilled,
    onReachTarget,
    onTimeOfDay,
    onBlockEdit,
    onCoopTransient,
    onCoopAction,
    onCoopHit,
    onCoopPlayerHit,
    onCoopPlayerParry,
    onCoopPvpHit,
  },
  ref,
) {
  const glRef = useRef<HTMLCanvasElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<VoxelEngine | null>(null);
  const [failed, setFailed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  useImperativeHandle(ref, () => ({ get engine() { return engineRef.current; } }), []);

  useEffect(() => {
    if (!glRef.current || !skyRef.current) return;
    let engine: VoxelEngine;
    try {
      engine = new VoxelEngine(glRef.current, skyRef.current);
    } catch {
      setFailed(true);
      onReady?.();
      onError?.();
      return;
    }
    engineRef.current = engine;
    engine.onProgress = onProgress;
    engine.onStream = onStream;
    engine.onReady = onReady;
    engine.onSceneChange = onSceneChange;
    engine.onSelect = onSelect;
    engine.onTrigger = onTrigger;
    engine.onModeChange = onModeChange;
    engine.onCombat = onCombat;
    engine.onPrompt = onPrompt;
    engine.onLoot = onLoot;
    engine.onHarvest = onHarvest;
    engine.onOpenContainer = onOpenContainer;
    engine.onTrapPlaced = onTrapPlaced;
    engine.onItemUsed = onItemUsed;
    engine.onOpenForge = onOpenForge;
    engine.onTalkVendor = onTalkVendor;
    engine.onTalkFriendly = onTalkFriendly;
    engine.onCloseUi = onCloseUi;
    engine.onQueryUiOpen = onQueryUiOpen;
    engine.onInteractMenu = onInteractMenu;
    engine.onPlayHudModeChange = onPlayHudModeChange;
    engine.onModeRadial = onModeRadial;
    engine.onHotbarSwap = onHotbarSwap;
    engine.onWorkbenchJobDone = onWorkbenchJobDone;
    engine.onFoeKilled = onFoeKilled;
    engine.onReachTarget = onReachTarget;
    engine.onTimeOfDay = onTimeOfDay;
    engine.onContextLost = () => setContextLost(true);
    engine.onBlockEdit = onBlockEdit;
    engine.onCoopTransient = onCoopTransient;
    engine.onCoopAction = onCoopAction;
    engine.onCoopHit = onCoopHit;
    engine.onCoopPlayerHit = onCoopPlayerHit;
    engine.onCoopPlayerParry = onCoopPlayerParry;
    engine.onCoopPvpHit = onCoopPvpHit;
    engine.cfg.chunkIdx = chunkIdx;
    engine.cfg.tod = tod;
    engine.cfg.autoRotate = autoRotate;
    engine.cfg.wireframe = wireframe;
    engine.setTimeOfDay(tod);
    engine.setAutoRotate(autoRotate);
    if (scene) engine.setScene(scene);
    engine.resize();
    requestAnimationFrame(() => engine.resize());
    void engine.generate(seed).catch(() => {
      setFailed(true);
      onReady?.();
      onError?.();
    });

    const onResize = () => engine.resize();
    window.addEventListener("resize", onResize);
    const parent = glRef.current?.parentElement;
    const ro = parent && typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    if (parent && ro) ro.observe(parent);
    return () => {
      window.removeEventListener("resize", onResize);
      ro?.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep engine callbacks current (parent re-creates closures each render).
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.onCombat = onCombat;
    engine.onPrompt = onPrompt;
    engine.onLoot = onLoot;
    engine.onHarvest = onHarvest;
    engine.onOpenContainer = onOpenContainer;
    engine.onTrapPlaced = onTrapPlaced;
    engine.onItemUsed = onItemUsed;
    engine.onOpenForge = onOpenForge;
    engine.onTalkVendor = onTalkVendor;
    engine.onTalkFriendly = onTalkFriendly;
    engine.onCloseUi = onCloseUi;
    engine.onQueryUiOpen = onQueryUiOpen;
    engine.onInteractMenu = onInteractMenu;
    engine.onPlayHudModeChange = onPlayHudModeChange;
    engine.onModeRadial = onModeRadial;
    engine.onHotbarSwap = onHotbarSwap;
    engine.onWorkbenchJobDone = onWorkbenchJobDone;
    engine.onFoeKilled = onFoeKilled;
    engine.onReachTarget = onReachTarget;
    engine.onTimeOfDay = onTimeOfDay;
    engine.onBlockEdit = onBlockEdit;
    engine.onCoopTransient = onCoopTransient;
    engine.onCoopAction = onCoopAction;
    engine.onCoopHit = onCoopHit;
    engine.onCoopPlayerHit = onCoopPlayerHit;
    engine.onCoopPlayerParry = onCoopPlayerParry;
    engine.onCoopPvpHit = onCoopPvpHit;
    engine.onModeChange = onModeChange;
    engine.onSceneChange = onSceneChange;
    engine.onSelect = onSelect;
    engine.onTrigger = onTrigger;
  });

  if (failed) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#1a2a4a] via-[#2a3a2a] to-[#10140f] p-6 text-center">
        <div className="text-5xl opacity-60">🧊</div>
        <p className="max-w-sm font-mono text-sm text-white/80">
          3D rendering isn't available in this browser. Hardware acceleration / WebGL
          may be disabled.
        </p>
        <p className="max-w-sm text-xs text-white/50">
          The rest of the game still works — chat with villagers, manage your inventory,
          and track quests from the panel.
        </p>
      </div>
    );
  }

  return (
    <div className="absolute inset-0">
      <canvas ref={skyRef} className="pointer-events-none absolute inset-0 z-0 block h-full w-full" />
      <canvas ref={glRef} className="absolute inset-0 z-[1] block h-full w-full" />
      {contextLost && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center backdrop-blur-sm">
          <div className="text-5xl opacity-70">🧊</div>
          <p className="max-w-sm font-mono text-sm text-white/90">
            The 3D graphics context was lost (the GPU reset or the tab was idle too
            long). Reload to jump back into your world.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500"
          >
            Reload
          </button>
        </div>
      )}
    </div>
  );
});
