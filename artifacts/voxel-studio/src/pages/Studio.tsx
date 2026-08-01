import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { Link } from "wouter";
import {
  Engine,
  type EngineState,
  type Tool,
  type AiAction,
  type ModeInfo,
  type PlayerCharacterId,
  type PlayerHeadgear,
  PLAYER_CHARACTER_OPTIONS,
} from "@/engine/Engine";
import { emptyModeStatus } from "@/engine/modes/types";
import { BLOCK_GROUPS } from "@/engine/blocks/catalog";
import { AiAlly, type AiQuestRequest } from "@/components/AiAlly";
import { LoadingScreen } from "@/components/LoadingScreen";
import { IntroSplash } from "@/components/IntroSplash";
import { EffectsEditor } from "@/components/EffectsEditor";
import { useEffectPresets } from "@/effects/useEffectPresets";
import type { EffectConfig } from "@/effects/presets";
import { NpcChat } from "@/components/NpcChat";
import { DirectorPanel } from "@/components/DirectorPanel";
import { ShopPanel } from "@/components/ShopPanel";
import { WagonPanel } from "@/components/WagonPanel";
import { useWagonStash } from "@/rpg/wagonStash";
import { useEconomy, isVendor, GOLD_ID } from "@/rpg/economy";
import { GameUiRoot } from "@/components/game-ui/GameUiRoot";
import { FpsHud } from "@/components/game-ui/FpsHud";
import { CrosshairView, type CrosshairConfig } from "@/components/game-ui/CrosshairView";
import { clampStyleIndex, clampColorIndex } from "@/game-ui/crosshairs";
import { RpgQuestLog } from "@/components/game-ui/RpgQuestLog";
import { useRpg } from "@/rpg/useRpg";
import { useKeybindings } from "@/game-ui/useKeybindings";
import { KeybindingsPanel } from "@/components/game-ui/KeybindingsPanel";
import type { BindableAction } from "@/engine/input/keybindings";
import { GameArchitectChat } from "@/components/game-ui/GameArchitectChat";
import { ModeHud } from "@/components/game-ui/ModeHud";
import { MenuOverlay } from "@/components/game-ui/MenuOverlay";
import { useGameUi } from "@/game-ui/useGameUi";
import { summarizeGameUi } from "@/game-ui/operations";
import { MATERIAL_DEFINE_OPS } from "@/game-ui/materials";
import { GENRES, type EngineHudValues } from "@/game-ui/types";
import { THEMES } from "@/game-ui/themes";
import { saveProject, loadProject, clearProject } from "@/lib/storage";
import { getWorldName } from "@/lib/worldName";
import { useMultiplayer } from "@/net/useMultiplayer";
import {
  MultiplayerPanel,
  MultiplayerOverlay,
  readRoomFromUrl,
} from "@/components/MultiplayerPanel";
import { LobbyScreen } from "@/components/LobbyScreen";
import { TipToasts } from "@/components/TipToasts";
import { useIntroTips } from "@/tips/useIntroTips";

// Which equipped head-slot item id maps to which 3D headgear on the avatar.
// Items missing from this map (e.g. leather_cap) have no 3D form.
const HEADGEAR_BY_ITEM: Record<string, PlayerHeadgear> = {
  voxel_helmet: "helmet",
  royal_crown: "hatCrown",
  top_hat: "hatTophat",
  wizard_hat: "hatWizard",
};

const DIFFICULTIES: { label: string; val: number }[] = [
  { label: "Easy", val: 0.2 },
  { label: "Normal", val: 0.6 },
  { label: "Hard", val: 1 },
];

const TOOLS: { id: Tool; label: string; hint: string }[] = [
  { id: "add", label: "Build", hint: "Place blocks" },
  { id: "remove", label: "Mine", hint: "Remove blocks" },
  { id: "paint", label: "Paint", hint: "Recolor blocks" },
  { id: "fill", label: "Fill", hint: "Flood-fill a layer to its edges" },
  { id: "box", label: "Box", hint: "Drag to fill a region" },
  { id: "pick", label: "Pick", hint: "Sample a color" },
];

const CREATURES: { kind: string; label: string; count: number; hint: string }[] = [
  { kind: "critter", label: "Critter", count: 3, hint: "Peaceful wanderers that flee" },
  { kind: "stalker", label: "Stalker", count: 2, hint: "Aggressive hunters that chase you" },
  { kind: "swarmling", label: "Swarm", count: 30, hint: "Flocking enemy swarm" },
  { kind: "bird", label: "Birds", count: 20, hint: "Flocking peaceful flyers" },
  { kind: "dino", label: "Dino", count: 1, hint: "Heavy quadruped dino enemy" },
  { kind: "dino-juvenile", label: "Pebbling", count: 2, hint: "Small, fast juvenile dino" },
  { kind: "dino-alpha", label: "Alpha Dino", count: 1, hint: "Huge, tanky boss dino" },
  { kind: "golem", label: "Iron Golem", count: 1, hint: "Slow, tanky armoured guardian" },
  { kind: "werewolf", label: "Werewolf", count: 1, hint: "Fast aggressive bruiser" },
  { kind: "skeleton", label: "Skeleton", count: 2, hint: "Armed undead warrior" },
  { kind: "crocodile", label: "Crocodile", count: 1, hint: "Low, snapping reptile" },
  { kind: "rhino", label: "Rhino", count: 1, hint: "Heavy charging quadruped" },
  { kind: "cheetah", label: "Cheetah", count: 1, hint: "Very fast predator" },
  { kind: "karate-boss", label: "Karate Boss", count: 1, hint: "Giant humanoid boss" },
  { kind: "owl", label: "Owl", count: 2, hint: "Peaceful flyer" },
  { kind: "mini-dragon", label: "Mini Dragon", count: 1, hint: "Small aggressive flyer" },
  { kind: "drake", label: "Leathern Drake", count: 1, hint: "Fire-breathing flying dragon" },
  { kind: "ender-dragon", label: "Ender Dragon", count: 1, hint: "Huge flying dragon boss" },
  { kind: "end-enforcer", label: "End Enforcer", count: 1, hint: "Armoured ender boss" },
  { kind: "tusker-demon", label: "Tusker Demon", count: 2, hint: "Horned aggressive bruiser" },
  { kind: "tf2-sentry", label: "Sentry Turret", count: 1, hint: "Slow, tanky emplacement" },
  { kind: "javion", label: "Javion Dragonkin", count: 1, hint: "Fast draconid boss" },
  { kind: "clownfish", label: "Clownfish", count: 6, hint: "Tiny reef fish (spawns in ocean)" },
  { kind: "bluefish", label: "Blue Tang", count: 6, hint: "Small ocean fish (spawns in ocean)" },
  { kind: "ray", label: "Manta Ray", count: 2, hint: "Glides the seabed (spawns in ocean)" },
  { kind: "squid", label: "Squid", count: 2, hint: "Drifting cephalopod (spawns in ocean)" },
  { kind: "jellyfish", label: "Jellyfish", count: 3, hint: "Slow drifter (spawns in ocean)" },
  { kind: "shark", label: "Shark", count: 2, hint: "Ocean hunter (spawns in ocean)" },
  { kind: "hammershark", label: "Hammerhead", count: 1, hint: "Ocean hunter (spawns in ocean)" },
  { kind: "orca", label: "Orca", count: 1, hint: "Apex hunter (spawns in ocean)" },
  { kind: "whale", label: "Whale", count: 1, hint: "Gentle giant (spawns in ocean)" },
  { kind: "invader-soldier", label: "Invader Soldier", count: 4, hint: "Animated legion infantry" },
  { kind: "invader-archer", label: "Invader Archer", count: 3, hint: "Quick legion skirmisher" },
  { kind: "invader-brute", label: "Invader Brute", count: 2, hint: "Plated legion vanguard" },
  { kind: "invader-rider", label: "Invader Rider", count: 2, hint: "Fast mounted legionnaire" },
  { kind: "orc", label: "Orc", count: 3, hint: "Green humanoid bruiser" },
  { kind: "pirate", label: "Pirate", count: 3, hint: "Light raider" },
];

const NPCS: { id: string; label: string; hint: string }[] = [
  { id: "guide", label: "Aria", hint: "Wayfinder — warm, helpful guide" },
  { id: "merchant", label: "Bram", hint: "Wandering Merchant — drops trade hints" },
  { id: "elder", label: "Mira", hint: "Village Elder — wise, lore & quests" },
  { id: "guard", label: "Doran", hint: "Watch Captain — gruff, warns of danger" },
];

const SPELLS: { name: string; label: string }[] = [
  { name: "fireball", label: "Fireball" },
  { name: "inferno", label: "Inferno" },
  { name: "chain_lightning", label: "Chain Lightning" },
  { name: "lightning_bolt", label: "Lightning Bolt" },
  { name: "frost_nova", label: "Frost Nova" },
  { name: "heal", label: "Heal Burst" },
  { name: "arcane_nova", label: "Arcane Nova" },
];

/** localStorage key for persisted cinematic camera keyframes. */
const KEYFRAMES_KEY = "voxelforge.keyframes.v1";

export default function Studio() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [state, setState] = useState<EngineState>({
    mode: "edit",
    blockCount: 0,
    fps: 0,
    health: 100,
    score: 0,
    ammo: 30,
    weapon: {
      name: "Pistol",
      index: 0,
      mag: 12,
      reserve: 96,
      magSize: 12,
      reloading: false,
      aiming: false,
      automatic: false,
      melee: false,
      stamina: 1,
    },
    stance: "combat",
    arsenal: [],
    spread: 0,
    hitTick: 0,
    targets: 0,
    creatures: 0,
    target: null,
    pointerLocked: false,
    cameraRig: "orbit",
    edit: { canUndo: false, canRedo: false, hasSelection: false, hasClipboard: false },
    drawCalls: 0,
    triangles: 0,
    entities: 0,
    entitiesVisible: 0,
    gameMode: emptyModeStatus(),
    strategy: { active: false, selected: 0, selRect: null },
    shooter: {
      element: "solar",
      elementCss: "#ff7a1e",
      grenadeReadyAt: 0,
      grenadeCooldownMs: 8000,
      super: 0,
      superMax: 100,
      charge: 0,
    },
    nearbyNpc: null,
    activeNpc: null,
    activeNpcAlly: false,
    followers: { count: 0, cap: 3 },
    mounted: false,
    train: { riding: false, canBoard: false, stop: null, next: null },
    boat: { riding: false, canBoard: false },
    wagon: { hitched: false, near: false },
    director: {
      active: false,
      escalation: 0,
      beat: "Quiet",
      source: "deterministic",
      nextBeatIn: 0,
      log: [],
    },
    mana: 100,
    manaMax: 100,
    skills: [],
  });
  const [modes, setModes] = useState<ModeInfo[]>([]);
  const [difficulty, setDifficulty] = useState(0.6);
  const [tool, setTool] = useState<Tool>("add");
  const [color, setColor] = useState("#5fa24b");
  const [brush, setBrush] = useState(1);
  const [keyframes, setKeyframes] = useState(0);
  const [animDuration, setAnimDuration] = useState(8);
  const [saved, setSaved] = useState<string | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [rail, setRail] = useState<"world" | "game">("world");
  const [playerCharacter, setPlayerCharacterState] = useState<PlayerCharacterId>("box");
  const gameUi = useGameUi();
  const rpg = useRpg(gameUi);
  const economy = useEconomy(gameUi);
  const [shopVendor, setShopVendor] = useState<string | null>(null);
  const wagonStash = useWagonStash(gameUi);
  const [wagonOpen, setWagonOpen] = useState(false);
  const fx = useEffectPresets();
  const [fxOverlay, setFxOverlay] = useState(false);
  const getEngine = useCallback(() => engineRef.current, []);
  const mp = useMultiplayer(getEngine);
  const kb = useKeybindings(getEngine);
  const [kbOpen, setKbOpen] = useState(false);
  const [kbListening, setKbListening] = useState<BindableAction | null>(null);
  // Boot flow: intro video splash + loading overlay → lobby (flyover
  // backdrop) → world (editor). The splash plays the Voxel Grudge intro
  // artifact over the loader while the engine boots underneath.
  const [screen, setScreen] = useState<"loading" | "lobby" | "world">("loading");
  const [introDone, setIntroDone] = useState(false);
  const [bootReady, setBootReady] = useState(false);
  const [bootProgress, setBootProgress] = useState({ done: 0, total: 0 });
  const urlRoom = useMemo(() => readRoomFromUrl(), []);
  const tips = useIntroTips();
  /** Block count at world entry — first increase fires the "build" tip. */
  const tipBlockBaseline = useRef<number | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    let engine: Engine | null = null;
    try {
      engine = new Engine(mountRef.current, setState);
      engineRef.current = engine;
      void engine.ready.then(() => setBootReady(true));
      kb.applyToEngine();
      setModes(engine.listModes());
      const existing = loadProject();
      if (existing) engine.importWorld(existing);
      try {
        const rawKf = localStorage.getItem(KEYFRAMES_KEY);
        if (rawKf) {
          const data = JSON.parse(rawKf);
          if (Array.isArray(data)) {
            engine.loadKeyframes(data);
            setKeyframes(engine.keyframeCount);
          }
        }
      } catch {
        /* ignore corrupt keyframe storage */
      }
    } catch (err) {
      setScreen("world");
      setEngineError(
        err instanceof Error && /webgl/i.test(err.message)
          ? "Your browser or device could not start WebGL, which VoxelForge needs to render 3D. Try a different browser or enable hardware acceleration."
          : "The 3D engine failed to start. Please reload the page.",
      );
    }
    return () => engine?.dispose();
  }, []);

  // Loading screen: poll boot preload progress only while the overlay is up
  // and the engine hasn't reported ready — the interval stops itself after.
  useEffect(() => {
    if (screen !== "loading" || bootReady) return;
    const iv = setInterval(() => {
      const e = engineRef.current;
      if (!e) return;
      const next = e.bootProgress();
      setBootProgress((prev) =>
        prev.done === next.done && prev.total === next.total ? prev : next,
      );
    }, 300);
    return () => clearInterval(iv);
  }, [screen, bootReady]);

  const eng = () => engineRef.current;

  // Lobby backdrop: once the engine is ready and the lobby is up, loop the
  // slow cinematic flyover of the world behind the menu.
  useEffect(() => {
    if (screen !== "lobby" || !bootReady || engineError) return;
    eng()?.startIntroFlyover();
  }, [screen, bootReady, engineError]);

  /** Leave the lobby for the world: blend the camera out of the flyover. */
  const enterWorld = useCallback(() => {
    eng()?.stopIntroFlyover();
    tipBlockBaseline.current = null; // captured from state once in the world
    setScreen("world");
    tips.trigger("welcome");
  }, [tips]);

  // Joining/hosting a room from the lobby drops straight into the shared world.
  useEffect(() => {
    if (screen === "lobby" && mp.status === "connected") enterWorld();
  }, [screen, mp.status, enterWorld]);

  // First-run tip triggers, fired from real engine state changes.
  // Build: the first block-count increase after entering the world.
  useEffect(() => {
    if (screen !== "world" || state.mode !== "edit") return;
    if (tipBlockBaseline.current === null) {
      tipBlockBaseline.current = state.blockCount;
      return;
    }
    if (state.blockCount > tipBlockBaseline.current) tips.trigger("build");
  }, [screen, state.mode, state.blockCount, tips]);
  // Play: first time entering play mode (inventory tip queues right behind).
  useEffect(() => {
    if (screen !== "world" || state.mode !== "play") return;
    tips.trigger("play");
    tips.trigger("inventory");
  }, [screen, state.mode, tips]);
  // NPC: first time a talkable character is in range.
  useEffect(() => {
    if (screen !== "world" || !state.nearbyNpc) return;
    tips.trigger("npc");
  }, [screen, state.nearbyNpc, tips]);

  // Bridge the engine's RPG event stream into the React progression layer.
  useEffect(() => {
    const e = eng();
    if (!e) return;
    e.setRpgEventSink(rpg.onEvent);
    return () => e.setRpgEventSink(null);
  }, [rpg.onEvent]);

  // Define the harvestable material items so mined-block drops (routed through
  // the pickup path) can land — giveItem only succeeds for pre-defined items.
  // Re-applied whenever the genre changes because switching genre rebuilds the
  // game-ui state from its preset, wiping these definitions.
  useEffect(() => {
    gameUi.applyOps(MATERIAL_DEFINE_OPS);
  }, [gameUi.state.genre]);

  // Push FPS option settings into the engine whenever they change.
  const settings = gameUi.state.settings;
  useEffect(() => {
    const e = eng();
    if (!e) return;
    const val = (id: string, fallback: number) =>
      settings.find((s) => s.id === id)?.value ?? fallback;
    e.setLookSensitivity(val("sensitivity", 5) / 5);
    e.setInvertY(val("invert_y", 0) === 1);
    e.setAdsSensitivity(val("ads_sensitivity", 6) / 10);
    e.setBaseFov(val("fov", 72));
    e.setAdsToggle(val("ads_mode", 0) === 1);
    e.setAutoReload(val("auto_reload", 1) === 1);
    // Over-the-shoulder third-person tuning (shoulder offset stored in tenths).
    e.setThirdPersonShoulderSide(val("tp_shoulder_side", 0) === 1);
    e.setThirdPersonDistance(val("tp_distance", 3));
    e.setThirdPersonShoulder(val("tp_shoulder", 7) / 10);
    // Shoulder-swap duration stored in hundredths of a second (0 = instant snap).
    e.setThirdPersonSwapSeconds(val("tp_swap_speed", 20) / 100);
  }, [settings]);
  // Over-the-shoulder swap: B flips the camera shoulder on the fly while in
  // third person. Routed through the persisted setting so the change sticks and
  // the settings select stays in sync (the settings effect above pushes it to
  // the engine, which eases the camera across).
  useEffect(() => {
    if (state.mode !== "play" || state.cameraRig !== "thirdPerson") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyB") return;
      const cur = settings.find((s) => s.id === "tp_shoulder_side")?.value ?? 0;
      gameUi.setSetting("tp_shoulder_side", cur > 0 ? 0 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.mode, state.cameraRig, settings, gameUi]);
  // Storage wagon: T toggles the stash panel while standing near (or towing)
  // the wagon; Esc closes it. Play-mode only, mirroring the vendor shop flow.
  // (G is taken by Throw Cube, I/C by the inventory overlay.)
  useEffect(() => {
    if (state.mode !== "play") {
      setWagonOpen(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        setWagonOpen(false);
        return;
      }
      if (e.code !== "KeyT") return;
      setWagonOpen((open) => {
        if (open) return false;
        return state.wagon.near || state.wagon.hitched;
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.mode, state.wagon.near, state.wagon.hitched]);
  // Mirror the equipped head item onto the player avatar: the gold voxel helm
  // is procedural, the crown/top hat/wizard hat are GLB models; head items
  // without a 3D form (e.g. leather cap) simply leave the head bare.
  const headItem = gameUi.state.equipment.head;
  useEffect(() => {
    eng()?.setHeadgear(headItem ? (HEADGEAR_BY_ITEM[headItem] ?? null) : null);
  }, [headItem]);
  // Mirror the equipped back item: the wings attach as an animated GLB on the
  // avatar's upper-spine bone (flap clip loops while equipped).
  const backItem = gameUi.state.equipment.back;
  useEffect(() => {
    eng()?.setBackItem(backItem === "voxel_wings");
  }, [backItem]);

  const crosshairCfg: CrosshairConfig = useMemo(() => {
    const val = (id: string, fallback: number) =>
      settings.find((s) => s.id === id)?.value ?? fallback;
    return {
      show: val("crosshair", 1) === 1,
      style: clampStyleIndex(val("crosshair_style", 0)),
      color: clampColorIndex(val("crosshair_color", 0)),
      size: val("crosshair_size", 24),
      opacity: val("crosshair_opacity", 100) / 100,
    };
  }, [settings]);

  const pickTool = (t: Tool) => {
    setTool(t);
    if (eng()) eng()!.tool = t;
  };
  const pickColor = (c: string) => {
    setColor(c);
    if (eng()) eng()!.color = c;
  };
  const pickBrush = (b: number) => {
    setBrush(b);
    if (eng()) eng()!.brush = b;
  };

  // keep local color synced if engine eyedropper changed it
  useEffect(() => {
    const id = setInterval(() => {
      const e = eng();
      if (e && e.color !== color) setColor(e.color);
    }, 400);
    return () => clearInterval(id);
  }, [color]);

  const persistKeyframes = useCallback(() => {
    const e = eng();
    if (!e) return;
    try {
      localStorage.setItem(KEYFRAMES_KEY, JSON.stringify(e.exportKeyframes()));
    } catch {
      /* ignore storage quota errors */
    }
  }, []);

  const applyActions = useCallback(
    (actions: AiAction[]) => {
      const e = eng();
      if (!e) return 0;
      const applied = e.applyActions(actions);
      // AI batches can author/clear camera keyframes — mirror + persist them.
      setKeyframes(e.keyframeCount);
      persistKeyframes();
      return applied;
    },
    [persistKeyframes],
  );

  const worldSummary = useCallback(() => eng()?.worldSummary() ?? "empty", []);

  // AI-authored missions ("quest" op): convert the clamped request into a
  // QuestDef and register it with the RPG progression layer as active.
  const aiQuestSeq = useRef(0);
  const addQuestRef = useRef(rpg.addQuest);
  addQuestRef.current = rpg.addQuest;
  const onAiQuest = useCallback((q: AiQuestRequest): boolean => {
    const id = `ai-${Date.now().toString(36)}-${aiQuestSeq.current++}`;
    const label =
      q.goal === "kill" ? `${q.target} defeated (${q.count})` : `Speak to the ${q.target}`;
    return addQuestRef.current({
      id,
      title: q.title,
      giver: "ai",
      summary: q.summary || q.title,
      objective: { kind: q.goal, target: q.target, count: q.count, label },
      reward: { xp: q.xp },
    });
  }, []);

  // Live-preview an effect config through the engine's shared EffectsSystem.
  const previewEffect = useCallback((cfg: EffectConfig) => {
    eng()?.previewEffect(cfg);
  }, []);
  // Arm/disarm "click to preview here": clicking the editor world then plays
  // the config at that point (same previewEffect → EffectsSystem path).
  const armEffectPreview = useCallback((cfg: EffectConfig | null) => {
    eng()?.setEffectPreviewPlacement(cfg);
  }, []);
  // Persist an AI-authored ("savefx") effect preset into the shared library.
  const saveEffectPreset = useCallback(
    (name: string, cfg: EffectConfig) => {
      fx.save(name, cfg);
    },
    [fx],
  );

  const pickPlayerCharacter = (id: PlayerCharacterId) => {
    eng()?.setPlayerCharacter(id);
    setPlayerCharacterState(id);
  };
  const enterPlay = () => eng()?.setMode("play");
  const exitPlay = () => eng()?.setMode("edit");

  const doSave = () => {
    const e = eng();
    if (!e) return;
    saveProject(e.exportWorld());
    setSaved(new Date().toLocaleTimeString());
  };
  const doClear = () => {
    if (eng() && confirm("Clear the entire world?")) eng()!.clearWorld();
  };
  const doResetMap = () => {
    if (
      !confirm(
        `Reset the map? This discards the saved world and rebuilds ${getWorldName()} from scratch. (The old save is kept as a backup.)`,
      )
    )
      return;
    try {
      const saved = localStorage.getItem("voxelforge.project.v1");
      if (saved !== null) {
        localStorage.setItem("voxelforge.project.backup.reset", saved);
      }
    } catch {
      /* backup is best-effort */
    }
    clearProject();
    window.location.reload();
  };
  const spawnCreature = (kind: string, count = 1) => eng()?.spawnCreatures(kind, count);
  const clearCreatures = () => eng()?.clearCreatures();
  const startMode = (id: string) => eng()?.startMode(id, difficulty);
  const restartMode = () => eng()?.restartMode();
  const exitMode = () => {
    eng()?.stopMode();
    exitPlay();
  };
  const spawnNpc = (defId: string) => eng()?.spawnNpc(defId);
  const clearNpcs = () => eng()?.clearNpcs();
  const endNpcChat = () => {
    setShopVendor(null);
    eng()?.endNpcConversation();
  };
  const castSpell = (name: string) => eng()?.castSpell(name);
  const addKeyframe = () => {
    eng()?.addCameraKeyframe();
    setKeyframes(eng()?.keyframeCount ?? 0);
    persistKeyframes();
  };
  const clearKeyframes = () => {
    eng()?.clearKeyframes();
    setKeyframes(0);
    persistKeyframes();
  };
  const playAnim = () => eng()?.playAnimation(animDuration);
  const stopAnim = () => eng()?.stopAnimation();

  const [stressOn, setStressOn] = useState(false);
  const spawnStress = () => {
    eng()?.spawnStressScene(2000);
    setStressOn(true);
  };
  const clearStress = () => {
    eng()?.clearStressScene();
    setStressOn(false);
  };

  const playing = state.mode === "play";
  const strategizing = state.mode === "strategy";
  const isStrategic = state.cameraRig === "strategic";
  const isFollow =
    state.cameraRig === "firstPerson" || state.cameraRig === "thirdPerson";
  const cycleCamera = () => eng()?.cycleCamera();
  const viewLabel: Record<string, string> = {
    firstPerson: "First person",
    thirdPerson: "Third person",
    strategic: "Top-down",
  };

  const engineHud: EngineHudValues = {
    health: state.health,
    score: state.score,
    ammo: state.ammo,
    targets: state.targets,
    blockCount: state.blockCount,
    fps: state.fps,
  };

  const inWorld = screen === "world";

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background text-foreground">
      {/* top bar — hidden while the lobby/loading screens own the viewport */}
      {inWorld && (
      <header className="flex items-center justify-between border-b border-border bg-card px-4 py-2">
        <div className="flex items-center gap-3">
          <img
            src="/brand/voxel-grudge-logo.png"
            alt="Voxel Grudge"
            className="h-8 w-8 object-contain"
          />
          <div>
            <h1 className="text-sm font-bold leading-none tracking-tight">
              VoxelForge Studio
            </h1>
            <p className="text-[11px] leading-none text-muted-foreground">
              Browser voxel sandbox
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/characters"
            className="rounded-md bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            Characters
          </Link>
          <button
            onClick={() => {
              setKbListening(null);
              setKbOpen(true);
            }}
            className="rounded-md bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            Controls
          </button>
          <div className="mx-1 h-6 w-px bg-border" />
          <Stat label="Blocks" value={state.blockCount.toLocaleString()} />
          <Stat label="FPS" value={String(state.fps)} />
          <div className="mx-1 h-6 w-px bg-border" />
          <button
            onClick={doSave}
            className="rounded-md bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            Save
          </button>
          {saved && (
            <span className="text-[11px] text-muted-foreground">saved {saved}</span>
          )}
          {playing ? (
            <button
              onClick={exitPlay}
              className="rounded-md bg-destructive px-4 py-1.5 text-xs font-semibold text-destructive-foreground hover:opacity-90"
            >
              Exit Play
            </button>
          ) : strategizing ? (
            <button
              onClick={exitMode}
              className="rounded-md bg-destructive px-4 py-1.5 text-xs font-semibold text-destructive-foreground hover:opacity-90"
            >
              Exit Match
            </button>
          ) : (
            <button
              onClick={enterPlay}
              className="rounded-md bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
            >
              Play
            </button>
          )}
        </div>
      </header>
      )}

      <div className="flex min-h-0 flex-1">
        {/* left tools */}
        {inWorld && !playing && !strategizing && (
          <aside className="flex w-56 flex-col gap-4 overflow-y-auto border-r border-border bg-card p-3">
            <Section title="Tools">
              <div className="grid grid-cols-1 gap-1">
                {TOOLS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => pickTool(t.id)}
                    title={t.hint}
                    className={`flex items-center justify-between rounded-md px-3 py-2 text-sm transition-colors ${
                      tool === t.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary hover:bg-muted"
                    }`}
                  >
                    <span>{t.label}</span>
                    <span className="text-[10px] opacity-60">{t.hint}</span>
                  </button>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-2 gap-1">
                <button
                  onClick={() => eng()?.undoEdit()}
                  disabled={!state.edit.canUndo}
                  title="Undo (Ctrl+Z)"
                  className="rounded-md bg-secondary px-3 py-1.5 text-xs transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Undo
                </button>
                <button
                  onClick={() => eng()?.redoEdit()}
                  disabled={!state.edit.canRedo}
                  title="Redo (Ctrl+Y)"
                  className="rounded-md bg-secondary px-3 py-1.5 text-xs transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Redo
                </button>
              </div>
            </Section>

            <Section title="Brush size">
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={brush}
                  onChange={(e) => pickBrush(Number(e.target.value))}
                  className="flex-1 accent-[hsl(var(--primary))]"
                />
                <span className="w-6 text-center text-sm tabular-nums">{brush}</span>
              </div>
            </Section>

            <Section title="Palette">
              <div className="space-y-1.5">
                {BLOCK_GROUPS.map((group, gi) => (
                  <details key={group.category} open={gi === 0} className="group">
                    <summary className="flex cursor-pointer select-none items-center justify-between rounded px-1 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground">
                      <span>{group.category}</span>
                      <span className="opacity-50">{group.blocks.length}</span>
                    </summary>
                    <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                      {group.blocks.map((b) => (
                        <button
                          key={b.hex}
                          title={b.name}
                          onClick={() => pickColor(b.hex)}
                          className={`aspect-square rounded-md border transition-transform hover:scale-110 ${
                            color.toLowerCase() === b.hex.toLowerCase()
                              ? "border-white ring-2 ring-primary"
                              : "border-black/30"
                          }`}
                          style={{ backgroundColor: b.hex }}
                        />
                      ))}
                    </div>
                  </details>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => pickColor(e.target.value)}
                  className="h-8 w-8 cursor-pointer rounded border border-border bg-transparent"
                />
                <span className="font-mono text-xs text-muted-foreground">
                  {color}
                </span>
              </div>
            </Section>

            <Section title="Life">
              <div className="grid grid-cols-2 gap-1">
                {CREATURES.map((c) => (
                  <button
                    key={c.kind}
                    onClick={() => spawnCreature(c.kind, c.count)}
                    title={c.hint}
                    className="rounded-md bg-secondary px-2 py-1.5 text-xs hover:bg-muted"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">
                  {state.creatures} alive
                </span>
                <button
                  onClick={clearCreatures}
                  className="rounded-md bg-secondary px-2 py-1 text-[11px] hover:bg-muted"
                >
                  Clear
                </button>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                Critters wander, stalkers hunt you, swarms flock. Enter Play to
                fight them.
              </p>
            </Section>

            <Section title="Character">
              <div className="grid grid-cols-2 gap-1">
                {PLAYER_CHARACTER_OPTIONS.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => pickPlayerCharacter(c.id)}
                    className={
                      "rounded-md px-2 py-1.5 text-xs " +
                      (playerCharacter === c.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary hover:bg-muted")
                    }
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                Your avatar in third-person Play. Switches instantly, even
                mid-Play.
              </p>
            </Section>

            <Section title="Spells">
              <div className="grid grid-cols-2 gap-1">
                {SPELLS.map((s, i) => (
                  <button
                    key={s.name}
                    onClick={() => castSpell(s.name)}
                    title={`Cast ${s.label}${i < 9 ? ` (key ${i + 1} in Play)` : ""}`}
                    className="rounded-md bg-secondary px-2 py-1.5 text-xs hover:bg-muted"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                {playing
                  ? "Casts at your aim point. Press 1–7 to cast while playing."
                  : "Previews at the view centre. Enter Play to cast at your aim."}
              </p>
            </Section>

            <Section title="Effects & Impacts" collapsible defaultOpen={false}>
              <EffectsEditor
                presets={fx.presets}
                onPreview={previewEffect}
                onPlacementChange={armEffectPreview}
                onSave={fx.save}
                onRemove={fx.remove}
                onRename={fx.rename}
                onReorder={fx.reorder}
                onRestoreDefaults={fx.restoreDefaults}
              />
            </Section>

            <Section title="Game Modes">
              <div className="mb-2 flex items-center gap-1">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.label}
                    onClick={() => setDifficulty(d.val)}
                    className={`flex-1 rounded-md px-2 py-1 text-[11px] transition-colors ${
                      difficulty === d.val
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary hover:bg-muted"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-1">
                {modes.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">No modes registered.</p>
                ) : (
                  modes.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => startMode(m.id)}
                      title={m.description}
                      className="rounded-md bg-secondary px-3 py-2 text-left hover:bg-muted"
                    >
                      <span className="block text-xs font-medium">{m.label}</span>
                      <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                        {m.description}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </Section>

            <Section title="NPCs">
              <div className="grid grid-cols-2 gap-1">
                {NPCS.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => spawnNpc(n.id)}
                    title={n.hint}
                    className="rounded-md bg-secondary px-2 py-1.5 text-xs hover:bg-muted"
                  >
                    {n.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">
                  Talkable characters
                </span>
                <button
                  onClick={clearNpcs}
                  className="rounded-md bg-secondary px-2 py-1 text-[11px] hover:bg-muted"
                >
                  Clear
                </button>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                Enter Play, walk up to an NPC and press{" "}
                <kbd className="rounded bg-muted px-1">E</kbd> to chat. They reply
                in-character via AI.
              </p>
            </Section>

            <Section title="World">
              <button
                onClick={doClear}
                className="w-full rounded-md bg-secondary px-3 py-2 text-xs hover:bg-muted"
              >
                Clear world
              </button>
              <button
                onClick={doResetMap}
                className="mt-2 w-full rounded-md bg-secondary px-3 py-2 text-xs hover:bg-muted"
              >
                Reset map (rebuild the starter world)
              </button>
            </Section>

            <Section title="Multiplayer">
              <MultiplayerPanel mp={mp} />
            </Section>

          </aside>
        )}

        {/* viewport */}
        <main className="relative min-w-0 flex-1">
          <div ref={mountRef} className="absolute inset-0" />

          {inWorld && <MultiplayerOverlay mp={mp} />}

          {screen === "loading" && !engineError && (
            <LoadingScreen
              progress={bootProgress}
              ready={bootReady}
              onFinished={() => setScreen("lobby")}
            />
          )}

          {/* opening intro video — plays over the loader while the engine
              boots; skippable, self-dismisses if the intro app is down */}
          {!introDone && !engineError && (
            <IntroSplash onDone={() => setIntroDone(true)} />
          )}

          {/* lobby: menu over the looping intro flyover */}
          {screen === "lobby" && !engineError && (
            <LobbyScreen
              characters={PLAYER_CHARACTER_OPTIONS}
              characterId={playerCharacter}
              onSelectCharacter={pickPlayerCharacter}
              modes={modes}
              onStartMode={(id, diff) => {
                setDifficulty(diff);
                enterWorld();
                eng()?.startMode(id, diff);
              }}
              onPlay={enterWorld}
              mp={mp}
              urlRoom={urlRoom}
              tips={tips}
            />
          )}

          {engineError && (
            <div className="absolute inset-0 flex items-center justify-center p-6">
              <div className="max-w-md rounded-xl border border-border bg-card p-6 text-center">
                <p className="text-base font-semibold">3D engine unavailable</p>
                <p className="mt-2 text-sm text-muted-foreground">{engineError}</p>
              </div>
            </div>
          )}

          {/* data-driven game UI overlay (HUD, panels, menus) — live in both modes */}
          {!engineError && inWorld && (
            <GameUiRoot
              ui={gameUi}
              engine={engineHud}
              engineState={state}
              onCastSkill={(slot) => eng()?.castSkillSlot(slot)}
              onQuit={exitPlay}
              onCrafted={rpg.onCraft}
              onUseItem={(plan) => {
                const e = eng();
                if (!e) return;
                if (plan.heal > 0) e.healPlayer(plan.heal);
                e.fireItemTriggers(plan.def.triggers, "onUse");
              }}
            />
          )}

          {/* FPS shooter overlay — crosshair, hitmarker, weapon + ammo */}
          {!engineError && playing && state.cameraRig === "firstPerson" && (
            <FpsHud
              state={state}
              accent={gameUi.state.accent}
              crosshair={crosshairCfg}
              onReload={() => eng()?.reloadWeapon()}
              onSelectWeapon={(i) => eng()?.selectWeapon(i)}
            />
          )}

          {/* edit hint */}
          {inWorld && !playing && !strategizing && (
            <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 rounded-full border border-border bg-card/80 px-4 py-1.5 text-[11px] text-muted-foreground backdrop-blur">
              {state.cameraRig === "fly" ? (
                <>
                  Flying · WASD to move · Space / Shift up & down · Ctrl to sprint ·
                  Scroll for speed · <kbd className="rounded bg-muted px-1 py-0.5">Y</kbd> to exit
                </>
              ) : (
                <>
                  Left-click to {tool} · Right-drag to orbit · Ctrl+drag to select ·
                  Ctrl+Z/Y undo/redo · Ctrl+C/X/V copy/cut/paste ·{" "}
                  <kbd className="rounded bg-muted px-1 py-0.5">Y</kbd> to fly · I for inventory
                </>
              )}
            </div>
          )}

          {/* play crosshair + lock prompt + view toggle */}
          {playing && (
            <>
              {!isStrategic && state.cameraRig !== "firstPerson" && (
                <CrosshairView config={crosshairCfg} />
              )}

              {/* mount / dismount the steed (first/third-person only) */}
              {!isStrategic && (
                <button
                  onClick={() => eng()?.toggleMount()}
                  className={`pointer-events-auto absolute left-4 top-4 z-40 flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium backdrop-blur transition-colors ${
                    state.mounted
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card/80 hover:bg-card"
                  }`}
                >
                  {state.mounted ? "Dismount" : "Ride"}
                </button>
              )}

              {/* world orchestrator (Director) status + toggle */}
              {!isStrategic && (
                <div className="absolute left-4 top-16 z-40">
                  <DirectorPanel
                    status={state.director}
                    enemies={state.creatures}
                    setActive={(on) => eng()?.setDirectorActive(on)}
                    applyDirectives={(list) =>
                      eng()?.applyDirectorDirectives(list) ?? 0
                    }
                  />
                </div>
              )}

              {/* camera view toggle */}
              <button
                onClick={cycleCamera}
                className="pointer-events-auto absolute right-4 top-4 z-40 flex items-center gap-2 rounded-md border border-border bg-card/80 px-3 py-1.5 text-xs font-medium backdrop-blur transition-colors hover:bg-card"
              >
                <CameraIcon />
                {viewLabel[state.cameraRig] ?? "View"}
                <span className="text-muted-foreground">· V</span>
              </button>

              {/* in-game effects editor toggle */}
              <button
                onClick={() => setFxOverlay((v) => !v)}
                className={`pointer-events-auto absolute right-4 top-14 z-50 flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium backdrop-blur transition-colors ${
                  fxOverlay
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card/80 hover:bg-card"
                }`}
              >
                <SparkleIcon />
                Effects
              </button>

              {/* in-game effects editor panel — out-ranks the click-to-play prompt */}
              {fxOverlay && (
                <div className="pointer-events-auto absolute right-4 top-24 z-50 max-h-[75vh] w-72 overflow-y-auto rounded-xl border border-border bg-card/95 p-3 shadow-xl backdrop-blur">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-semibold tracking-tight">
                      Effects & Impacts
                    </span>
                    <button
                      onClick={() => setFxOverlay(false)}
                      className="rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      ✕
                    </button>
                  </div>
                  <EffectsEditor
                    presets={fx.presets}
                    onPreview={previewEffect}
                    onSave={fx.save}
                    onRemove={fx.remove}
                    onRename={fx.rename}
                    onReorder={fx.reorder}
                    onRestoreDefaults={fx.restoreDefaults}
                  />
                </div>
              )}

              {/* strategic / top-down controls hint */}
              {isStrategic && (
                <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 rounded-full border border-border bg-card/80 px-4 py-1.5 text-[11px] text-muted-foreground backdrop-blur">
                  WASD or screen edges to pan · Q/E to rotate · Scroll to zoom · V to change view
                </div>
              )}

              {/* over-the-shoulder hint */}
              {state.cameraRig === "thirdPerson" && (
                <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 rounded-full border border-border bg-card/80 px-4 py-1.5 text-[11px] text-muted-foreground backdrop-blur">
                  Press <kbd className="rounded bg-muted px-1 py-0.5">B</kbd> to swap shoulder · V to change view
                </div>
              )}

              {/* NPC proximity prompt — only when not already chatting */}
              {state.nearbyNpc && !state.activeNpc && (
                <div className="pointer-events-none absolute bottom-28 left-1/2 z-40 -translate-x-1/2 rounded-full border border-primary/40 bg-card/90 px-4 py-1.5 text-xs font-medium backdrop-blur">
                  Press <kbd className="rounded bg-muted px-1.5 py-0.5">E</kbd> to
                  talk to {state.nearbyNpc.name}
                  <span className="text-muted-foreground"> · {state.nearbyNpc.role}</span>
                </div>
              )}

              {/* train boarding prompt — the parked train takes priority over NPC talk */}
              {state.train.canBoard && !state.train.riding && !state.activeNpc && (
                <div className="pointer-events-none absolute bottom-36 left-1/2 z-40 -translate-x-1/2 rounded-full border border-primary/40 bg-card/90 px-4 py-1.5 text-xs font-medium backdrop-blur">
                  Press <kbd className="rounded bg-muted px-1.5 py-0.5">E</kbd> to board
                  the train
                  {state.train.stop && (
                    <span className="text-muted-foreground"> · at {state.train.stop}</span>
                  )}
                </div>
              )}

              {/* boat boarding prompt — moored harbor boats, boarded like the train */}
              {state.boat.canBoard && !state.boat.riding && !state.train.canBoard && !state.activeNpc && (
                <div className="pointer-events-none absolute bottom-36 left-1/2 z-40 -translate-x-1/2 rounded-full border border-primary/40 bg-card/90 px-4 py-1.5 text-xs font-medium backdrop-blur">
                  Press <kbd className="rounded bg-muted px-1.5 py-0.5">E</kbd> to board
                  the boat
                </div>
              )}

              {/* storage wagon prompt — hitch/drop with E, open the stash with T */}
              {(state.wagon.near || state.wagon.hitched) &&
                !state.boat.canBoard &&
                !state.train.canBoard &&
                !state.activeNpc &&
                !wagonOpen && (
                  <div className="pointer-events-none absolute bottom-36 left-1/2 z-40 -translate-x-1/2 rounded-full border border-primary/40 bg-card/90 px-4 py-1.5 text-xs font-medium backdrop-blur">
                    Press <kbd className="rounded bg-muted px-1.5 py-0.5">E</kbd> to{" "}
                    {state.wagon.hitched ? "drop the wagon" : "hitch the wagon"}
                    <span className="text-muted-foreground">
                      {" "}
                      · <kbd className="rounded bg-muted px-1 py-0.5">T</kbd> storage
                    </span>
                  </div>
                )}

              {/* sailing: steer hint + exit */}
              {state.boat.riding && (
                <div className="pointer-events-none absolute bottom-28 left-1/2 z-40 -translate-x-1/2 rounded-full border border-border bg-card/90 px-4 py-1.5 text-xs font-medium backdrop-blur">
                  WASD / arrows to steer
                  <span className="text-muted-foreground">
                    {" "}
                    · Press <kbd className="rounded bg-muted px-1 py-0.5">E</kbd> to step off
                  </span>
                </div>
              )}

              {/* riding the train: destination banner + exit hint */}
              {state.train.riding && (
                <div className="pointer-events-none absolute bottom-28 left-1/2 z-40 -translate-x-1/2 rounded-full border border-border bg-card/90 px-4 py-1.5 text-xs font-medium backdrop-blur">
                  {state.train.stop ? (
                    <>Now stopped at {state.train.stop}</>
                  ) : (
                    <>Next stop: {state.train.next ?? "—"}</>
                  )}
                  <span className="text-muted-foreground">
                    {" "}
                    · Press <kbd className="rounded bg-muted px-1 py-0.5">E</kbd> to hop off
                  </span>
                </div>
              )}

              {/* mouse-look lock prompt — only for follow rigs (hidden while chatting) */}
              {isFollow && !state.pointerLocked && !state.activeNpc && (
                <button
                  onClick={() => eng()?.requestLock()}
                  className="absolute inset-0 z-40 flex items-center justify-center bg-background/70 backdrop-blur-sm"
                >
                  <div className="rounded-xl border border-border bg-card px-8 py-6 text-center">
                    <p className="text-lg font-semibold">Click to play</p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      WASD to move · Space to jump · Mouse to look · Click to shoot
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Press Esc to release the mouse · V to change view · I for inventory
                    </p>
                  </div>
                </button>
              )}

              {/* active mode HUD: objectives, timer, wave, score, resources */}
              <ModeHud status={state.gameMode} />
            </>
          )}

          {/* strategy (RTS / MOBA): drag-box, action bar, HUD, controls hint */}
          {strategizing && (
            <>
              {/* drag-select rectangle (normalized 0..1, top-left origin) */}
              {state.strategy.selRect && (
                <div
                  className="pointer-events-none absolute z-30 border border-primary bg-primary/15"
                  style={{
                    left: `${state.strategy.selRect.x * 100}%`,
                    top: `${state.strategy.selRect.y * 100}%`,
                    width: `${state.strategy.selRect.w * 100}%`,
                    height: `${state.strategy.selRect.h * 100}%`,
                  }}
                />
              )}

              {/* selection count badge */}
              {state.strategy.selected > 0 && (
                <div className="pointer-events-none absolute left-4 top-4 z-40 rounded-md border border-border bg-card/80 px-3 py-1.5 text-xs font-medium backdrop-blur">
                  {state.strategy.selected} selected
                </div>
              )}

              {/* objectives + resource HUD */}
              <ModeHud status={state.gameMode} />

              {/* action bar: train units / hero abilities */}
              {state.gameMode.actions.length > 0 && (
                <div className="pointer-events-auto absolute bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2">
                  {state.gameMode.actions.map((a, i) => (
                    <button
                      key={a.id}
                      onClick={() => eng()?.strategyAction(a.id)}
                      disabled={!a.enabled}
                      title={a.label}
                      className={`relative flex w-20 flex-col items-center gap-0.5 overflow-hidden rounded-md border border-border px-2 py-1.5 text-center transition-colors ${
                        a.enabled
                          ? "bg-card/80 backdrop-blur hover:bg-card"
                          : "cursor-not-allowed bg-card/40 opacity-50"
                      }`}
                    >
                      {a.ready !== undefined && a.ready < 1 && (
                        <span
                          className="absolute inset-x-0 bottom-0 bg-primary/25"
                          style={{ height: `${(1 - a.ready) * 100}%` }}
                        />
                      )}
                      <span className="relative text-xs font-medium leading-tight">
                        {a.label}
                      </span>
                      <span className="relative text-[10px] text-muted-foreground">
                        {a.hotkey ? `${a.hotkey}` : `${i + 1}`}
                        {a.cost !== undefined ? ` · ${a.cost}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* controls hint */}
              <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 rounded-full border border-border bg-card/80 px-4 py-1.5 text-[11px] text-muted-foreground backdrop-blur">
                Left-drag to select · Right-click to move / attack · WASD or edges to pan · 1–6 actions
              </div>
            </>
          )}

          {/* win / lose end screen — reuses the shared menu overlay */}
          {(state.gameMode.phase === "won" || state.gameMode.phase === "lost") && (
            <MenuOverlay
              menu={{
                id: "mode-result",
                kind: "custom",
                name:
                  state.gameMode.resultMessage ||
                  (state.gameMode.phase === "won" ? "Victory" : "Defeat"),
                buttons: [
                  { id: "again", label: "Play again" },
                  { id: "exit", label: "Exit to editor" },
                ],
              }}
              accent={state.gameMode.phase === "won" ? "#34d399" : "#f87171"}
              onButton={(id) => (id === "again" ? restartMode() : exitMode())}
              onClose={exitMode}
            />
          )}

          {/* RPG quest log + XP/level (third-person RPG mode only) */}
          {playing && rpg.active && (
            <RpgQuestLog
              quests={rpg.quests}
              level={rpg.level}
              xp={rpg.xp}
              xpForNext={rpg.xpForNext}
              log={rpg.log}
            />
          )}

          {/* NPC conversation overlay */}
          {playing && state.activeNpc && (
            <NpcChat
              npc={state.activeNpc}
              worldSummary={worldSummary}
              onClose={endNpcChat}
              offeredQuest={rpg.active ? rpg.offeredQuestFor(state.activeNpc.id) : null}
              onAcceptQuest={rpg.acceptQuest}
              onTalk={rpg.active ? rpg.onTalk : undefined}
              isAlly={state.activeNpcAlly}
              canRecruit={state.followers.count < state.followers.cap}
              followers={state.followers}
              onRecruit={() => eng()?.recruitActiveNpc()}
              onDismiss={() => eng()?.dismissActiveNpc()}
              canTrade={
                isVendor(state.activeNpc.id) &&
                gameUi.state.items.some((i) => i.id === GOLD_ID)
              }
              onTrade={() => setShopVendor(state.activeNpc!.id)}
            />
          )}

          {/* Vendor shop overlay */}
          {playing && shopVendor && (
            <ShopPanel
              vendorId={shopVendor}
              economy={economy}
              onClose={() => setShopVendor(null)}
            />
          )}

          {/* Storage-wagon overlay (opened with T near the wagon) */}
          {playing && wagonOpen && (
            <WagonPanel
              wagon={wagonStash}
              gameUi={gameUi}
              onClose={() => setWagonOpen(false)}
            />
          )}

          {/* first-run intro tips */}
          {inWorld && !engineError && <TipToasts tips={tips} />}
        </main>

        {/* right rail: AI + animation */}
        {inWorld && !playing && !strategizing && (
          <aside className="flex w-80 flex-col border-l border-border bg-card">
            <div className="grid grid-cols-2 gap-1 border-b border-border p-2">
              <button
                onClick={() => setRail("world")}
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                  rail === "world"
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-muted"
                }`}
              >
                World Builder
              </button>
              <button
                onClick={() => setRail("game")}
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                  rail === "game"
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-muted"
                }`}
              >
                Game UX
              </button>
            </div>
            <div className="min-h-0 flex-1">
              {rail === "world" ? (
                <AiAlly
                  worldSummary={worldSummary}
                  onActions={applyActions}
                  effectPresets={fx.presets}
                  onSaveEffectPreset={saveEffectPreset}
                  onQuest={onAiQuest}
                />
              ) : (
                <div className="flex h-full flex-col">
                  <div className="border-b border-border p-2">
                    <label className="mb-1 block text-[10px] uppercase tracking-wide text-muted-foreground">
                      Genre preset
                    </label>
                    <select
                      value={gameUi.state.genre}
                      onChange={(e) =>
                        gameUi.setGenre(e.target.value as (typeof GENRES)[number]["id"])
                      }
                      className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground"
                    >
                      {GENRES.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label} — {g.blurb}
                        </option>
                      ))}
                    </select>
                    <label className="mb-1 mt-3 block text-[10px] uppercase tracking-wide text-muted-foreground">
                      Theme / skin
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      {THEMES.map((t) => {
                        const active = gameUi.state.theme === t.id;
                        return (
                          <button
                            key={t.id}
                            onClick={() => gameUi.setTheme(t.id)}
                            title={t.blurb}
                            className={`rounded-md border px-2 py-1.5 text-left text-xs transition-colors ${
                              active
                                ? "border-primary bg-primary/15 text-foreground"
                                : "border-border bg-background text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            <span className="block font-medium">{t.label}</span>
                            <span className="block text-[10px] opacity-70">
                              {t.blurb}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="min-h-0 flex-1">
                    <GameArchitectChat
                      genre={gameUi.state.genre}
                      uiSummary={() => summarizeGameUi(gameUi.state)}
                      onOps={gameUi.applyOps}
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="max-h-[42%] shrink-0 space-y-3 overflow-y-auto border-t border-border p-3">
              <Section title="Cinematic timeline" collapsible defaultOpen={false}>
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <button
                      onClick={addKeyframe}
                      className="flex-1 rounded-md bg-secondary px-2 py-1.5 text-xs hover:bg-muted"
                    >
                      + Keyframe
                    </button>
                    <button
                      onClick={clearKeyframes}
                      className="rounded-md bg-secondary px-2 py-1.5 text-xs hover:bg-muted"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.max(keyframes, 1) }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-2 flex-1 rounded-full ${
                          i < keyframes ? "bg-primary" : "bg-secondary"
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Duration</span>
                    <input
                      type="range"
                      min={2}
                      max={20}
                      value={animDuration}
                      onChange={(e) => setAnimDuration(Number(e.target.value))}
                      className="flex-1 accent-[hsl(var(--primary))]"
                    />
                    <span className="tabular-nums">{animDuration}s</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={playAnim}
                      disabled={keyframes < 2}
                      className="flex-1 rounded-md bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"
                    >
                      Play camera
                    </button>
                    <button
                      onClick={stopAnim}
                      className="rounded-md bg-secondary px-2 py-1.5 text-xs hover:bg-muted"
                    >
                      Stop
                    </button>
                  </div>
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    Frame a shot, add a keyframe, repeat, then play a smooth
                    fly-through. Needs at least two keyframes.
                  </p>
                </div>
              </Section>
              <div className="mt-3">
                <Section title="Performance" collapsible>
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <button
                        onClick={spawnStress}
                        className="flex-1 rounded-md bg-secondary px-2 py-1.5 text-xs hover:bg-muted"
                      >
                        Stress test +2000
                      </button>
                      <button
                        onClick={clearStress}
                        disabled={!stressOn}
                        className="rounded-md bg-secondary px-2 py-1.5 text-xs hover:bg-muted disabled:opacity-40"
                      >
                        Clear
                      </button>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <dt>FPS</dt>
                      <dd className="text-right tabular-nums text-foreground">{state.fps}</dd>
                      <dt>Draw calls</dt>
                      <dd className="text-right tabular-nums text-foreground">{state.drawCalls}</dd>
                      <dt>Triangles</dt>
                      <dd className="text-right tabular-nums text-foreground">
                        {state.triangles.toLocaleString()}
                      </dd>
                      <dt>Props (vis/total)</dt>
                      <dd className="text-right tabular-nums text-foreground">
                        {state.entitiesVisible}/{state.entities}
                      </dd>
                    </dl>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      Spawns thousands of instanced props with frustum + distance
                      culling and LOD. Orbit the camera — off-screen props stop
                      drawing and animating while draw calls stay low.
                    </p>
                  </div>
                </Section>
              </div>
            </div>
          </aside>
        )}
      </div>

      {kbOpen && (
        <KeybindingsPanel
          bindings={kb.bindings}
          setBinding={kb.setBinding}
          resetAction={kb.resetAction}
          reset={kb.reset}
          conflicts={kb.conflicts}
          isDefault={kb.isDefault}
          listening={kbListening}
          setListening={setKbListening}
          onClose={() => {
            setKbListening(null);
            setKbOpen(false);
          }}
        />
      )}
    </div>
  );
}

function Section({
  title,
  children,
  collapsible = false,
  defaultOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (!collapsible) {
    return (
      <div>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        {children}
      </div>
    );
  }
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="mb-2 flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
      >
        <span>{title}</span>
        <ChevronIcon open={open} />
      </button>
      {open && children}
    </div>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`transition-transform ${open ? "" : "-rotate-90"}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-end">
      <span className="text-sm font-semibold leading-none tabular-nums">{value}</span>
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
    </div>
  );
}

function CameraIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 3 11 8l5 1.5L11 11l-1.5 5L8 11l-5-1.5L8 8z" />
      <path d="M18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z" />
    </svg>
  );
}
