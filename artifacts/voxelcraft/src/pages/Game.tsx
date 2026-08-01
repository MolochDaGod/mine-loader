import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useGame } from "@/hooks/useGame";
import { VoxelCanvas, type VoxelCanvasHandle } from "@/components/VoxelCanvas";
import { InventoryPanel } from "@/components/InventoryPanel";
import { PlayModeHud } from "@/components/play/PlayModeHud";
import { formatMcChunkWindow } from "@/lib/chunkWorld";
import { CHUNK_SIZES } from "@/lib/voxelEngine";
import {
  sessionBootTip,
  goalsToQuestEntries,
  applySessionProgress,
  SESSION_QUEST_PREFIX,
} from "@/lib/sessionGoals";
import { InteractContextMenu } from "@/components/play/InteractContextMenu";
import type {
  InteractAction,
  InteractMenuPayload,
  WorkbenchJobInstance,
} from "@/lib/interact";
import { grantProfessionXp } from "@/lib/harvest/professions";
import { NpcChat } from "@/components/NpcChat";
import { QuestLog } from "@/components/QuestLog";
import { WorldControls } from "@/components/WorldControls";
import { EditorUI } from "@/components/EditorUI";
import { HelpOverlay } from "@/components/HelpOverlay";
import { SettingsOverlay } from "@/components/SettingsOverlay";
import { CraftingBench } from "@/components/CraftingBench";
import { ContainerPanel } from "@/components/ContainerPanel";
import { blueprintRecipeId } from "@/lib/gridCraft";
import { CombatHUD } from "@/components/CombatHUD";
import { CharacterCard } from "@/components/mmo/CharacterCard";
import { SkillTreePanel } from "@/components/mmo/SkillTreePanel";
import { MmoTheme } from "@/components/mmo/MmoChrome";
import {
  NexusMainPanel,
  useNexusMainPanelHotkeys,
  useSettingsHotkey,
} from "@/components/mmo/NexusMainPanel";
import { MMO } from "@/lib/mmoUi";
import { GameIcon } from "@/components/GameIcon";
import { CoopPanel } from "@/components/CoopPanel";
import { WorldServerPanel } from "@/components/WorldServerPanel";
import { useCoop } from "@/hooks/useCoop";
import { useWorldServer } from "@/hooks/useWorldServer";
import type { WorldSnapshot } from "@/lib/coop";
import type { ProgressData, SceneBlob } from "@workspace/world-protocol";
import type { InventoryItem, PlayerState } from "@/lib/gameTypes";
import { normalizeScene } from "@/lib/editorTypes";
import { normalizeContent, type WorldContentConfig } from "@/lib/worldContent";
import { normalizeVillagers, type VillagerEntry } from "@/lib/villagers";
import {
  HOTBAR_SIZE,
  isRangedItem,
  countBolts,
  withBoltCount,
  countArrows,
  withArrowCount,
  addItem,
  removeItem,
  BOLT_ITEM_ID,
  ARROW_ITEM_ID,
  type LootStack,
} from "@/lib/items";
import { resolveHeldFromContent } from "@/lib/content";
import {
  FALLEN_KINGS_HORN_ID,
  FALLEN_KINGS_HORN_ITEM,
  FALLEN_KINGS_PORTAL_AOE,
  activateHorn,
  buildFallenKingBossArena,
  buildRealmChunk,
  completeBossRun,
  failBossRun,
  isFallenKingsHorn,
  loadProgress,
  markBossSlain,
  recordHornFound,
  saveProgress,
  entitiesInAoe,
} from "@/lib/fallenKingsHorn";
import { cloneScene } from "@/lib/editorTypes";
import type { HarvestSwingResult } from "@/lib/harvest";
import { Crosshair } from "@/components/Crosshair";
import {
  CROSSHAIR_HEX,
  resolveCrosshair,
  type CrosshairColor,
} from "@/lib/crosshairs";
import { hotbarSlotForToken, inputLabel } from "@/lib/keybindings";
import type {
  EditorTool,
  SceneDoc,
  SceneObject,
  TriggerObject,
} from "@/lib/editorTypes";
import type { EngineMode, CombatState } from "@/lib/voxelEngine";
import { applyMissionEvent, type MissionEvent } from "@/lib/missions";
import { summarizeEquipment } from "@/lib/characterEquipment";
import { parseDangerRoomQuery } from "@/lib/dangerRoom";
import {
  buildDragonIslandWorldFile,
  parseDragonIslandQuery,
} from "@/lib/dragonIslands";
import type { BossAspectId } from "@/lib/dangerRoom";
import {
  guestExplorerCharacter,
  pickActiveCharacter,
} from "@/lib/fleetCharacters";
import { ModeRadial } from "@/components/play/ModeRadial";
import { refineLoadMessage } from "@/lib/voxelPlayPractices";

type Tab = "world" | "chat" | "inventory" | "quests" | "character" | "skills";

const TABS: { id: Tab; label: string; icon: string; iconKey: string }[] = [
  { id: "world", label: "World", icon: "🌍", iconKey: "explore" },
  { id: "chat", label: "Villagers", icon: "💬", iconKey: "trade" },
  { id: "inventory", label: "Inventory", icon: "🎒", iconKey: "inventory" },
  { id: "character", label: "Hero", icon: "🛡️", iconKey: "equip" },
  { id: "skills", label: "Skills", icon: "✨", iconKey: "scriptable-skills" },
  { id: "quests", label: "Quests", icon: "📜", iconKey: "mission-log" },
];

function todClock(tod: number) {
  if (tod < 5 || tod >= 19) return "🌙";
  if (tod < 7) return "🌅";
  if (tod < 17) return "☀️";
  return "🌇";
}

/** Signature of a scene's authored content (everything the scene relay carries
 *  except block edits). Used both to decide when the host re-broadcasts and to
 *  PRIME the last-relayed signature when adopting a remote scene, so a joiner's
 *  commit of an adopted scene never echoes the identical payload back to the
 *  network (which would force a redundant authored rebuild on every peer). */
function sceneSigOf(s: SceneDoc): string {
  return JSON.stringify({
    props: s.props,
    npcs: s.npcs,
    colliders: s.colliders,
    triggers: s.triggers,
    paths: s.paths,
    spawn: s.spawn ?? null,
    custom: s.custom ?? null,
    content: s.content ?? null,
    villagers: s.villagers ?? null,
  });
}

/** Consume the pre-game setup screen's pending content selection for a shared
 *  world (stashed in sessionStorage because the shared scene lives server-side
 *  and is only available once the WS adoption delivers it). One-shot: the key
 *  is removed on read so a later rejoin doesn't re-apply a stale selection.
 *  Returns null when there is no pending selection at all (joiner path);
 *  a wrapper with `content: null` means "owner explicitly reset to default". */
function takePendingContent(worldId: string): {
  content: WorldContentConfig | null;
  /** undefined = setup didn't touch the roster; array/null = apply this. */
  villagers?: VillagerEntry[] | null;
} | null {
  const key = `vr_pending_content:${worldId}`;
  const raw = sessionStorage.getItem(key);
  if (raw == null) return null;
  sessionStorage.removeItem(key);
  try {
    const parsed = JSON.parse(raw) as { content?: unknown; villagers?: unknown };
    const out: {
      content: WorldContentConfig | null;
      villagers?: VillagerEntry[] | null;
    } = { content: normalizeContent(parsed?.content) };
    if ("villagers" in (parsed ?? {})) {
      out.villagers = normalizeVillagers(parsed.villagers);
    }
    return out;
  } catch {
    return null;
  }
}

export default function Game() {
  const {
    account,
    world,
    setWorld,
    quests,
    scene,
    inventory,
    heldSlot,
    setHeldSlot,
    flushScene,
    flushWorld,
    lastSavedAt,
    logout,
    saveGame,
    acceptQuest,
    completeQuest,
    applyMissionUpdates,
    player,
    setPlayer,
    setInventory,
    crosshair,
    keybindings,
    totalDefense,
    equipment,
    cosmetics,
    takeContainerLoot,
    currentWorld,
    professions,
    setProfessions,
    setHarvestWorldSnapshot,
    fleetCharacters,
    selectFleetCharacter,
    refreshFleetCharacters,
  } = useGame();
  const [, navigate] = useLocation();
  const canvasRef = useRef<VoxelCanvasHandle>(null);
  const [tab, setTab] = useState<Tab>("world");
  const [panelOpen, setPanelOpen] = useState(true);
  const [mainPanelOpen, setMainPanelOpen] = useState(false);
  useNexusMainPanelHotkeys(mainPanelOpen, setMainPanelOpen);
  // settings hotkey O wired below after settingsOpen state
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState({ pct: 0, msg: "INITIALIZING..." });

  // Editor / Play mode state
  const [mode, setMode] = useState<EngineMode>("view");
  const [tool, setTool] = useState<EditorTool>("select");
  const [selected, setSelected] = useState<SceneObject | null>(null);
  const [sceneRev, setSceneRev] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Show the how-to-play guide automatically on a player's first visit.
  const [helpOpen, setHelpOpen] = useState(
    () => localStorage.getItem("vr_seen_help") !== "1",
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  useSettingsHotkey(settingsOpen, setSettingsOpen);
  const [benchOpen, setBenchOpen] = useState(false);
  // when the bench is opened by pressing E at a forge, open it on the Forged tab
  const [benchFromForge, setBenchFromForge] = useState(false);
  const [coopOpen, setCoopOpen] = useState(false);
  const [worldOpen, setWorldOpen] = useState(false);
  // Open chest container window: its remaining take-able stacks + dungeon flag.
  const [container, setContainer] = useState<{
    stacks: LootStack[];
    dungeon: boolean;
  } | null>(null);
  /** Harvest-mode RMB context menu (uMMORPG-style interactable dropdown). */
  const [interactMenu, setInteractMenu] = useState<InteractMenuPayload | null>(
    null,
  );

  const closeHelp = () => {
    setHelpOpen(false);
    localStorage.setItem("vr_seen_help", "1");
  };
  // The latest scene from the engine — persisted to the game save on exit.
  const liveScene = useRef(scene);
  // One-shot guard so we auto-join the lobby-selected world exactly once, after
  // the local engine is ready (the welcome handler then adopts the server world).
  const autoJoinedRef = useRef(false);
  // Signature of the last authored content we relayed to co-op peers, so we only
  // re-broadcast the scene when props/npcs/colliders/triggers/paths/spawn change
  // (block edits relay live via onBlockEdit and would otherwise force a needless
  // full authored rebuild on joiners every time a single block is placed).
  const lastSceneSig = useRef<string>("");
  // Debounce timer for re-broadcasting the world after time-of-day changes —
  // the slider fires continuously while dragging, so we coalesce to one push.
  const todBroadcastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live combat snapshot from the engine (Play mode only). Health is mirrored
  // into the persistent player save so the hearts HUD reflects combat damage.
  const [combat, setCombat] = useState<CombatState | null>(null);
  /** Hold-Q combat/harvest radial (top combat · bottom harvest). */
  const [modeRadial, setModeRadial] = useState<{
    open: boolean;
    hover: "combat" | "harvest" | null;
  }>({ open: false, hover: null });
  // Contextual play-mode hint pushed from the engine (e.g. "Press E to board").
  const [prompt, setPrompt] = useState<string | null>(null);
  const lastHealthRef = useRef<number>(player.health);
  // mirror the engine's live bolt count back into the inventory so the crossbow
  // draws from real ammo (consumed per shot, restocked by recovering bolts).
  const lastAmmoRef = useRef<number>(countBolts(inventory));
  // same mirror for the bow's arrow pool (bolts and arrows are separate stocks)
  const lastArrowsRef = useRef<number>(countArrows(inventory));
  const onCombat = (s: CombatState) => {
    setCombat(s);
    const h = Math.round(s.health);
    if (h !== lastHealthRef.current) {
      lastHealthRef.current = h;
      setPlayer((p) => ({ ...p, health: Math.max(0, Math.min(p.maxHealth, h)) }));
      // Death during Fallen Kings boss run → return home, portal stays pending
      if (h <= 0 && loadProgress().activeRun) {
        returnFromBossRun(false);
      }
    }
    if (s.active) {
      const a = Math.max(0, Math.round(s.ammo));
      if (a !== lastAmmoRef.current) {
        lastAmmoRef.current = a;
        setInventory((inv) => withBoltCount(inv, a));
      }
      const ar = Math.max(0, Math.round(s.arrows));
      if (ar !== lastArrowsRef.current) {
        lastArrowsRef.current = ar;
        setInventory((inv) => withArrowCount(inv, ar));
      }
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  };

  // Custom-mission tracking: engine callbacks fire from stable closures, so
  // read the current quest log through a ref (avoids stale-closure progress).
  const questsRef = useRef(quests);
  questsRef.current = quests;
  const fireMissionEvent = (ev: MissionEvent) => {
    const missions = liveScene.current?.custom?.missions;
    if (!missions?.length) return;
    const updates = applyMissionEvent(missions, questsRef.current, ev);
    if (updates.length) applyMissionUpdates(updates);
  };

  // Completion toasts key off the ACTUAL quest state (progress accumulates
  // inside the save's functional updater, so snapshots here can't predict
  // completion). First pass seeds already-completed quests without toasting.
  const toastedMissions = useRef<Set<string> | null>(null);
  useEffect(() => {
    const first = toastedMissions.current === null;
    const seen = (toastedMissions.current ??= new Set());
    for (const q of quests) {
      if (!q.missionId || !q.completed || seen.has(q.id)) continue;
      seen.add(q.id);
      if (first) continue;
      const m = liveScene.current?.custom?.missions?.find(
        (mm) => mm.id === q.missionId,
      );
      const xp = m?.rewardXp ?? 0;
      showToast(`🏆 Mission complete: ${q.title}${xp > 0 ? ` (+${xp} XP)` : ""}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quests]);

  // Co-op multiplayer (browser-hosted WebRTC P2P, no game server). The host's
  // browser is the world authority; joiners adopt the host's world on join.
  const coop = useCoop({
    getEngine: () => canvasRef.current?.engine ?? null,
    playerName: account?.guest ? "Guest" : (account?.username ?? "Player"),
    getWorldSnapshot: (): WorldSnapshot | null => {
      const eng = canvasRef.current?.engine;
      if (!eng) return null;
      const params = eng.getWorldParams();
      return { ...params, scene: liveScene.current ?? scene };
    },
    onAdoptWorld: (snap: WorldSnapshot, isUpdate: boolean) => {
      // adopt the host's shared world: persist params+scene, then regenerate.
      // `isUpdate` means the host changed the world after we joined (re-sync).
      liveScene.current = snap.scene;
      // prime the relay signature so committing the adopted scene doesn't echo
      // the identical payload back to the network.
      lastSceneSig.current = sceneSigOf(snap.scene);
      flushWorld(
        { seed: snap.seed, chunkIdx: snap.chunkIdx, tod: snap.tod },
        snap.scene,
      );
      const eng = canvasRef.current?.engine;
      if (!eng) return;
      setLoading(true);
      setProgress({
        pct: 0,
        msg: isUpdate ? "HOST CHANGED THE WORLD..." : "JOINING HOST'S WORLD...",
      });
      eng.cfg.chunkIdx = snap.chunkIdx;
      eng.setScene(snap.scene);
      eng.setTimeOfDay(snap.tod);
      eng.generate(snap.seed).catch(() => setLoading(false));
      showToast(
        isUpdate ? "🔄 Host changed the world" : "🌐 Joined the host's world",
      );
    },
    onAdoptScene: (s) => {
      // host edited authored content (props/npcs/colliders/triggers/paths/
      // spawn) — apply it live on top of our terrain without a full reload.
      const eng = canvasRef.current?.engine;
      if (!eng) return;
      // prime the relay signature so committing this adopted scene doesn't
      // echo the identical payload back to the network.
      lastSceneSig.current = sceneSigOf(s);
      eng.applyRemoteScene(s);
    },
  });

  // Build the local player's progress payload to persist server-side (shared
  // persistent world). Position comes from the engine's live local state.
  const buildWorldProgress = (): {
    data: SceneBlob;
    pos: ProgressData["pos"];
  } | null => {
    const eng = canvasRef.current?.engine;
    const s = eng?.getLocalPlayerState();
    return {
      data: {
        inventory,
        player: {
          level: player.level,
          xp: player.xp,
          xpToNext: player.xpToNext,
          health: player.health,
          maxHealth: player.maxHealth,
          hunger: player.hunger,
          maxHunger: player.maxHunger,
        },
        quests,
      },
      pos: s ? { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch } : null,
    };
  };

  // Restore server-persisted progress on first join to the shared world.
  const applyWorldProgress = (progress: ProgressData) => {
    const data = progress.data as {
      inventory?: InventoryItem[];
      player?: Partial<PlayerState>;
    };
    if (Array.isArray(data.inventory)) {
      setInventory(() => data.inventory!.map((it) => ({ ...it })));
      lastAmmoRef.current = countBolts(data.inventory);
      lastArrowsRef.current = countArrows(data.inventory);
    }
    if (data.player) {
      setPlayer((p) => ({ ...p, ...data.player }));
      if (typeof data.player.health === "number") {
        lastHealthRef.current = Math.round(data.player.health);
      }
    }
    // Restore the player's last position so they re-spawn where they left off
    // (applies now if already in Play, else consumed by the next enterPlay).
    if (progress.pos) {
      canvasRef.current?.engine?.restorePlayerTransform(progress.pos);
    }
  };

  // Server-authoritative persistent world (the one always-on shared realm).
  // Mirrors the co-op relay wiring but talks to the api-server over WS instead
  // of P2P; only one of the two paths is active at a time (each relay is a
  // no-op when its session is inactive), so both can be wired side by side.
  const worldNet = useWorldServer({
    getEngine: () => canvasRef.current?.engine ?? null,
    getToken: () => account?.sessionToken ?? null,
    getWorldId: () => currentWorld?.id ?? null,
    playerName: account?.guest ? "Guest" : (account?.username ?? "Player"),
    onAdoptWorld: (snap, isUpdate) => {
      let s = normalizeScene(snap.scene);
      // If the owner just came through the pre-game setup screen, merge their
      // content selection into the adopted scene and relay it once so every
      // joiner (and the server-persisted scene) picks up the new gating.
      // Joiners have no pending key, so they adopt the server scene untouched.
      const pending = currentWorld?.id
        ? takePendingContent(currentWorld.id)
        : null;
      let contentChanged = false;
      if (pending) {
        const merged = { ...s, content: pending.content ?? undefined };
        // roster edits from Setup ride the same pending stash; undefined means
        // the owner never touched the Villagers tab, so keep the server's copy.
        if (pending.villagers !== undefined) {
          merged.villagers = pending.villagers;
        }
        contentChanged = sceneSigOf(merged) !== sceneSigOf(s);
        s = merged;
      }
      liveScene.current = s;
      // prime the relay signature so committing the adopted scene doesn't echo
      // the identical payload back to the shared-world server.
      lastSceneSig.current = sceneSigOf(s);
      flushWorld(
        { seed: snap.seed, chunkIdx: snap.chunkIdx, tod: snap.tod },
        s,
      );
      if (contentChanged) worldNet.relayScene(s);
      const eng = canvasRef.current?.engine;
      if (!eng) return;
      setLoading(true);
      setProgress({
        pct: 0,
        msg: isUpdate ? "SHARED WORLD UPDATED..." : "JOINING SHARED WORLD...",
      });
      eng.cfg.chunkIdx = snap.chunkIdx;
      eng.setScene(s);
      eng.setTimeOfDay(snap.tod);
      eng.generate(snap.seed).catch(() => setLoading(false));
      showToast(
        isUpdate ? "🔄 Shared world updated" : "🌍 Joined the shared world",
      );
    },
    onAdoptScene: (s) => {
      const n = normalizeScene(s);
      // prime the relay signature so committing this adopted scene doesn't
      // echo the identical payload back to the shared-world server.
      lastSceneSig.current = sceneSigOf(n);
      canvasRef.current?.engine?.applyRemoteScene(n);
    },
    onRestoreProgress: applyWorldProgress,
    getProgress: buildWorldProgress,
  });

  // Harvest profession + anim feedback (nodes + profession-mapped blocks).
  const onHarvest = (result: HarvestSwingResult) => {
    if (!result.hit) {
      if (result.reason === "skill_gate") {
        showToast("🔒 Profession level too low for that node");
      } else if (result.reason === "wrong_tool") {
        showToast("🔧 Wrong tool for this harvestable");
      } else if (result.reason === "time_gate") {
        showToast("🌙 Only available at certain hours");
      }
      return;
    }
    if (result.professions) {
      setProfessions(result.professions);
      const eng = canvasRef.current?.engine;
      eng?.setHarvestState(result.professions);
    }
    if (result.levelsGained && result.levelsGained > 0 && result.professionId) {
      showToast(
        `⭐ ${result.professionId} +${result.levelsGained} level${result.levelsGained > 1 ? "s" : ""}`,
      );
    }
    // Anim intent is applied in-engine (IK / swing); post FX can hook later
    if (result.broken && result.locationId) {
      console.debug("[harvest] broken", result.locationId, result.defId);
      const def = (result.defId || "").toLowerCase();
      const woodLike =
        /tree|wood|log|palm|redwood|oak|pine|bush/.test(def);
      const updated = applySessionProgress(questsRef.current, {
        type: "harvest",
        defId: result.defId,
        woodLike,
      });
      if (updated) {
        for (const q of updated) {
          if (q.id.startsWith(SESSION_QUEST_PREFIX) && q.completed) {
            completeQuest(q.id);
            showToast(`✅ ${q.title}`);
          } else if (q.id.startsWith(SESSION_QUEST_PREFIX)) {
            // re-accept with progress via applyMissionUpdates-style fold
            acceptQuest(q);
          }
        }
      }
    }
  };

  // Loot from mining a block — fold each stack into the inventory. Bolts also
  // re-sync the engine's live ammo (the Play-mode authority) so the crossbow can
  // use them immediately without the onCombat mirror fighting back. (Chest loot
  // now goes through onOpenContainer → a take-able container window instead.)
  const onLoot = (loot: LootStack[]) => {
    // Session: mining stone/ore advances mine_stone goal
    const updated = applySessionProgress(questsRef.current, {
      type: "mine",
      block: loot.map((l) => l.id || l.name || "").join(" "),
    });
    if (updated) {
      for (const q of updated) {
        if (q.id.startsWith(SESSION_QUEST_PREFIX)) {
          if (q.completed) {
            completeQuest(q.id);
            showToast(`✅ ${q.title}`);
          } else acceptQuest(q);
        }
      }
    }
    if (!loot.length) return;
    setInventory((inv) => {
      let next = inv;
      for (const stack of loot) {
        next = addItem(next, { ...stack });
      }
      return next;
    });
    if (loot.some((l) => l.id === FALLEN_KINGS_HORN_ID)) {
      saveProgress(recordHornFound(loadProgress()));
    }
    const bolts = loot
      .filter((l) => l.id === BOLT_ITEM_ID)
      .reduce((n, l) => n + l.count, 0);
    if (bolts > 0) {
      const newTotal = lastAmmoRef.current + bolts;
      lastAmmoRef.current = newTotal;
      canvasRef.current?.engine?.setAmmo(newTotal);
    }
    const arrows = loot
      .filter((l) => l.id === ARROW_ITEM_ID)
      .reduce((n, l) => n + l.count, 0);
    if (arrows > 0) {
      const newTotal = lastArrowsRef.current + arrows;
      lastArrowsRef.current = newTotal;
      canvasRef.current?.engine?.setAmmo(lastAmmoRef.current, newTotal);
    }
    const summary = loot.map((l) => `${l.count} ${l.name}`).join(", ");
    showToast(`📦 Found ${summary}`);
    // advance any accepted collect missions (functional updates compose with
    // the inventory fold above; see applyMissionUpdates)
    for (const stack of loot) {
      fireMissionEvent({ type: "collect", itemId: stack.id, count: stack.count });
    }
    // After Fallen King is slain, chest loot seals the portal link home
    const run = loadProgress().activeRun;
    if (run?.bossSlain && loot.length > 0) {
      setTimeout(() => {
        if (loadProgress().activeRun?.bossSlain) returnFromBossRun(true);
      }, 600);
    }
  };

  // An opened chest's contents — surface them in a take-able container window
  // (the engine has already paused Play + released pointer lock).
  const onOpenContainer = (loot: LootStack[], dungeon: boolean) => {
    setContainer({ stacks: loot, dungeon });
  };

  // Re-sync the engine's live ammo authority after bolts/arrows are folded into
  // the bag (takeContainerLoot returns how many of each were taken).
  const syncAmmo = (taken: { bolts: number; arrows: number }) => {
    if (taken.bolts <= 0 && taken.arrows <= 0) return;
    if (taken.bolts > 0) lastAmmoRef.current += taken.bolts;
    if (taken.arrows > 0) lastArrowsRef.current += taken.arrows;
    canvasRef.current?.engine?.setAmmo(
      lastAmmoRef.current,
      lastArrowsRef.current,
    );
  };

  const takeFromContainer = (index: number) => {
    if (!container) return;
    const stack = container.stacks[index];
    if (!stack) return;
    const recipeId = blueprintRecipeId(stack.id);
    syncAmmo(takeContainerLoot([stack]));
    if (recipeId) showToast(`📜 Learned: ${stack.name.replace(/^Blueprint:\s*/, "")}`);
    fireMissionEvent({ type: "collect", itemId: stack.id, count: stack.count });
    setContainer({
      ...container,
      stacks: container.stacks.filter((_, i) => i !== index),
    });
  };

  const takeAllFromContainer = () => {
    if (!container) return;
    syncAmmo(takeContainerLoot(container.stacks));
    if (container.stacks.some((s) => blueprintRecipeId(s.id))) {
      showToast("📜 Blueprint learned!");
    }
    for (const stack of container.stacks) {
      fireMissionEvent({ type: "collect", itemId: stack.id, count: stack.count });
    }
    setContainer({ ...container, stacks: [] });
  };

  const closeContainer = () => {
    setContainer(null);
    // resume Play-mode sim/input the engine paused when the chest opened
    canvasRef.current?.engine?.setPlayPaused(false);
  };

  const onTrigger = (t: TriggerObject) => {
    if (t.event === "message") showToast(t.message || "…");
    else if (t.event === "teleport") showToast("🌀 Teleported");
    else if (t.event === "spawn") showToast("✨ Something appeared");
    else if (t.event === "quest" && t.questTitle) {
      acceptQuest({
        id: `trg_${t.id}`,
        npcId: t.questNpcId ?? "",
        title: t.questTitle,
        accepted: true,
        completed: false,
      });
      showToast(`📜 New quest: ${t.questTitle}`);
    }
  };

  /** Selected 4-slot hero or default Explorer → engine play body + loco mixer. */
  const pushPlayCharacter = () => {
    const eng = canvasRef.current?.engine;
    if (!eng?.setFleetPlayer) return;
    const active = pickActiveCharacter(
      fleetCharacters ?? [],
      account?.characterId,
      account?.username || "Explorer",
    );
    eng.setFleetPlayer(active ?? guestExplorerCharacter(account?.username));
  };

  const switchMode = (next: EngineMode) => {
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    // entering Play heals to full at the player's current max health; resync the
    // health-mirror ref so the first combat snapshot isn't skipped by a stale value
    if (next === "play") {
      // Bind selected / default Explorer *before* enterPlay so bootstrap
      // never races an empty fleetPlayer (all #/play game modes).
      pushPlayCharacter();
      eng.setCombatMaxHealth(player.maxHealth);
      lastHealthRef.current = player.maxHealth;
      // draw the crossbow/bow from the player's real bolt+arrow stock; the
      // engine becomes the authority during Play and mirrors back via onCombat.
      const bolts = countBolts(inventory);
      const arrows = countArrows(inventory);
      lastAmmoRef.current = bolts;
      lastArrowsRef.current = arrows;
      eng.setAmmo(bolts, arrows);
      // Session quest chain + tip (clear game loop)
      try {
        const hasMap = !!(liveScene.current?.map ?? scene?.map);
        const mode = hasMap ? "island" : "survival";
        const key = `vr_goals_${world.seed}`;
        if (sessionStorage.getItem(key) !== "1") {
          sessionStorage.setItem(key, "1");
          const entries = goalsToQuestEntries(mode);
          for (const q of entries) acceptQuest(q);
          const tip = sessionBootTip(mode);
          setTimeout(() => showToast(tip), 600);
          setTimeout(
            () => showToast("📜 Session quests in Quests tab — clear them to finish the loop"),
            2800,
          );
        }
      } catch {
        /* ignore */
      }
    }
    eng.setMode(next);
  };

  useEffect(() => {
    if (!account) navigate("/");
  }, [account, navigate]);

  // Show the selected hotbar item in the player's hand during Play mode; clear
  // it in any other mode. Content SSOT (create→assign→render→script) resolves
  // model, place type, combat, consume, and throw for every inventoriable id.
  useEffect(() => {
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    eng.setHeldSlot?.(heldSlot);
    if (mode === "play") {
      const held = resolveHeldFromContent(inventory[heldSlot]);
      eng.setHeldItem(held.modelKey, {
        damage: held.damage ?? undefined,
        ranged: held.ranged,
        gun: held.gun,
        ammo: held.ammo,
        magic: held.magic,
        trap: held.trap,
        trapItemId: held.trap ? held.itemId : null,
        trapCount: held.trap ? held.count : 0,
        consume: held.consume,
        throwSpec: held.throwSpec,
        useItemId:
          held.consume || held.throwSpec || held.placeType
            ? held.itemId
            : null,
        useCount:
          held.consume || held.throwSpec || held.placeType ? held.count : 0,
        placeType: held.placeType,
        placeItemId: held.placeType ? held.itemId : null,
        placeCount: held.placeType ? held.count : 0,
        itemId: held.itemId,
      });
    } else {
      eng.setHeldItem(null);
    }
  }, [mode, heldSlot, inventory]);

  // Mirror the equipped-armor defense into the engine so Play-mode incoming
  // damage is reduced (and the combat HUD shows the shield value).
  useEffect(() => {
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    eng.setArmorDefense(totalDefense);
  }, [mode, totalDefense]);

  // Sync harvest professions + snapshot into the engine on enter Play.
  useEffect(() => {
    const eng = canvasRef.current?.engine;
    if (!eng || mode !== "play") return;
    eng.setHarvestState(professions);
    eng.ensureHarvestField(world.seed);
    // Persist snapshot periodically via save is handled on logout/saveGame;
    // push current world into save when leaving play.
  }, [mode, professions, world.seed]);

  useEffect(() => {
    if (mode === "play") return;
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    try {
      setHarvestWorldSnapshot(eng.getHarvestWorld().toSnapshot());
    } catch {
      /* engine may be mid-dispose */
    }
  }, [mode, setHarvestWorldSnapshot]);

  // Mirror the visual equipment (armor tiers + cosmetics) onto the engine so
  // the third-person avatar — and co-op/shared-world peers — show what's worn.
  useEffect(() => {
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    eng.setEquipment(summarizeEquipment(equipment, cosmetics));
  }, [mode, equipment, cosmetics]);

  // Fleet 4-slot / guest Explorer → third-person avatar + beam palette.
  // Always push a character (never null) so play/maps/boss/rooms spawn a body.
  useEffect(() => {
    pushPlayCharacter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, fleetCharacters, account?.characterId, account?.username]);

  // A crafted trap was placed in the world — consume one from the inventory.
  const onTrapPlaced = (itemId: string) => {
    setInventory((inv) => removeItem(inv, itemId, 1));
  };

  /**
   * Load a WorldFile mid-play (boss arena / dragon island / new realm).
   * Must eng.setScene before generate so map + blockEdits (mountain bowl) mesh.
   */
  const loadWorldFileLive = (
    file: {
      world: { seed: number; chunkIdx: number; tod: number };
      scene: import("@/lib/editorTypes").SceneDoc;
      name?: string;
    },
    opts?: { enterPlay?: boolean },
  ): Promise<void> => {
    const eng = canvasRef.current?.engine;
    liveScene.current = file.scene;
    flushWorld(
      {
        seed: file.world.seed,
        chunkIdx: file.world.chunkIdx,
        tod: file.world.tod,
        name: file.name ?? world.name,
        biome: world.biome,
      },
      file.scene,
    );
    if (!eng) return Promise.resolve();
    setLoading(true);
    setProgress({ pct: 0, msg: "OPENING PORTAL..." });
    eng.cfg.chunkIdx = file.world.chunkIdx;
    eng.setScene(file.scene);
    eng.setWorldDisplayName(file.name ?? world.name ?? "");
    eng.setTimeOfDay(file.world.tod);
    return eng
      .generate(file.world.seed)
      .then(() => {
        const sp = file.scene.spawn;
        if (sp) {
          eng.restorePlayerTransform({
            x: sp.x,
            y: sp.y,
            z: sp.z,
            yaw: 0,
            pitch: 0,
          });
        }
        eng.setTimeOfDay(file.world.tod);
        if (opts?.enterPlay && eng.mode !== "play") {
          // Selected explorer (or default) before combat bootstrap
          pushPlayCharacter();
          eng.setMode("play");
        }
      })
      .catch(() => setLoading(false));
  };

  // Dragon mountain-bowl islands: #/play?boss=usurper | ?island=dragon-namma
  // Terrain + harvest + roost; enterPlay spawns god-dragon at map.boss.
  const dragonIslandLoaded = useRef(false);
  useEffect(() => {
    if (dragonIslandLoaded.current || loading) return;
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    const islandQ = parseDragonIslandQuery();
    const { boss } = parseDangerRoomQuery();
    let aspect: BossAspectId | null = islandQ;
    if (!aspect && boss && boss !== "all") aspect = boss;
    if (!aspect) return;
    dragonIslandLoaded.current = true;
    const file = buildDragonIslandWorldFile(aspect);
    showToast(`⛰️ ${file.name} — mountain bowl roost`);
    void loadWorldFileLive(file, { enterPlay: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const returnFromBossRun = (won: boolean) => {
    const prog = loadProgress();
    const run = prog.activeRun;
    if (!run) return;
    if (won) {
      const done = completeBossRun(prog);
      if (!done) return;
      saveProgress(done.progress);
      const portal = done.progress.portals.find((p) => p.id === run.portalId);
      flushWorld(
        {
          seed: run.returnSeed,
          chunkIdx: run.returnChunkIdx,
          tod: run.returnTod,
        },
        run.returnScene,
      );
      const eng = canvasRef.current?.engine;
      if (eng) {
        setLoading(true);
        setProgress({ pct: 0, msg: "RETURNING HOME..." });
        eng.cfg.chunkIdx = run.returnChunkIdx;
        eng.generate(run.returnSeed).then(() => {
          eng.restorePlayerTransform({
            x: run.returnPos.x,
            y: run.returnPos.y,
            z: run.returnPos.z,
            yaw: 0,
            pitch: 0,
          });
          const realmFile = buildRealmChunk({
            realmIndex: done.newRealmIndex,
            seed: done.linkedSeed,
            chunkIdx: done.linkedChunkIdx,
            returnPortalPos: portal?.pos,
          });
          showToast(
            `📯 Portal linked · Realm ${done.newRealmIndex} opens — one Horn waits ahead.`,
          );
          setTimeout(() => loadWorldFileLive(realmFile), 800);
        });
      }
    } else {
      saveProgress(failBossRun(prog));
      flushWorld(
        {
          seed: run.returnSeed,
          chunkIdx: run.returnChunkIdx,
          tod: run.returnTod,
        },
        run.returnScene,
      );
      const eng = canvasRef.current?.engine;
      if (eng) {
        setLoading(true);
        setProgress({ pct: 0, msg: "FLEEING THE ARENA..." });
        eng.cfg.chunkIdx = run.returnChunkIdx;
        eng.generate(run.returnSeed).then(() => {
          eng.restorePlayerTransform({
            x: run.returnPos.x,
            y: run.returnPos.y,
            z: run.returnPos.z,
            yaw: 0,
            pitch: 0,
          });
          showToast("💀 Defeated — portal still waits for another try.");
        });
      }
    }
  };

  // A held consumable/throwable was used (eaten, drunk, or thrown) — consume
  // one from the inventory (same contract as onTrapPlaced).
  // Fallen Kings Horn: one-time portal blast → boss arena (AOE radius).
  const onItemUsed = (itemId: string) => {
    setInventory((inv) => removeItem(inv, itemId, 1));
    if (!isFallenKingsHorn(itemId)) return;

    const eng = canvasRef.current?.engine;
    const st = eng?.getLocalPlayerState?.();
    const pos = st
      ? { x: st.x, y: st.y, z: st.z }
      : { x: player.pos.x, y: player.pos.y, z: player.pos.z };

    // Solo always hits self; co-op local client always teleports (peers would
    // need a host world-share of the arena — toast notes AOE radius).
    const hit = entitiesInAoe(pos, FALLEN_KINGS_PORTAL_AOE, [
      { id: "local", pos },
    ]);
    const prog = loadProgress();
    const { progress, portal } = activateHorn({
      progress: prog,
      pos,
      realmIndex: prog.realmIndex,
      returnSeed: world.seed,
      returnChunkIdx: world.chunkIdx,
      returnTod: world.tod,
      returnScene: cloneScene(scene),
    });
    const nextScene = cloneScene(scene);
    nextScene.props = [
      ...(nextScene.props ?? []),
      {
        id: portal.id,
        kind: "prop",
        model: FALLEN_KINGS_HORN_ITEM.model!,
        pos: { ...portal.pos },
        yaw: 0,
        scale: 1.4,
      },
    ];
    if (progress.activeRun) progress.activeRun.returnScene = nextScene;
    saveProgress(progress);
    flushScene(nextScene);

    showToast(
      `📯 Horn sounds — ${hit.length} in AOE (${FALLEN_KINGS_PORTAL_AOE}m) pulled to the Fallen King!`,
    );
    const arena = buildFallenKingBossArena(Date.now() % 1_000_000);
    loadWorldFileLive(arena);
  };

  // Push the player's custom control scheme into the engine so its Play-mode
  // input handlers route through the remapped tokens.
  useEffect(() => {
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    eng.setBindings(keybindings);
  }, [mode, keybindings]);

  // Hotbar: combat mode fires weapon skills 1–5; harvest selects inventory.
  // Wheel always cycles held tool slot.
  useEffect(() => {
    if (mode !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const slot = hotbarSlotForToken(e.key.toLowerCase(), keybindings);
      if (slot === null) return;
      const eng = canvasRef.current?.engine;
      // Combat HUD mode: 1–5 = skill kit (standard / combo / move / uniques)
      if (combat?.hudMode === "combat" && slot >= 0 && slot < 5) {
        eng?.tryWeaponSkillSlot?.(slot + 1);
        setHeldSlot(slot);
        return;
      }
      setHeldSlot(slot);
    };
    const onWheel = (e: WheelEvent) => {
      setHeldSlot((s) => (s + (e.deltaY > 0 ? 1 : -1) + HOTBAR_SIZE) % HOTBAR_SIZE);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
    };
  }, [mode, setHeldSlot, keybindings, combat?.hudMode]);

  // Keep the engine's reach-mission targets synced with accepted, incomplete
  // reach quests (target id = mission id). sceneRev re-runs this when the
  // Creator edits missions; mode re-runs it when a Play session starts.
  useEffect(() => {
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    const missions = liveScene.current?.custom?.missions ?? [];
    const targets: {
      id: string;
      x: number;
      y: number;
      z: number;
      radius: number;
    }[] = [];
    for (const q of quests) {
      if (!q.missionId || q.completed || !q.accepted) continue;
      const m = missions.find((mm) => mm.id === q.missionId);
      if (!m || m.objective.type !== "reach") continue;
      targets.push({
        id: m.id,
        x: m.objective.x,
        y: m.objective.y,
        z: m.objective.z,
        radius: m.objective.radius,
      });
    }
    eng.setReachTargets(targets);
  }, [quests, sceneRev, mode, loading]);

  useEffect(() => {
    return () => {
      // Persist any editor changes when leaving the page.
      if (liveScene.current) flushScene(liveScene.current);
      if (todBroadcastTimer.current) clearTimeout(todBroadcastTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!account) return null;

  const regenerate = (seed: number, chunkIdx: number) => {
    const eng = canvasRef.current?.engine;
    if (!eng) return;
    setLoading(true);
    setProgress({ pct: 0, msg: "REBUILDING WORLD..." });
    eng.cfg.chunkIdx = chunkIdx;
    eng
      .generate(seed)
      .then(() => {
        // host-only: re-share the freshly generated world so co-op joiners
        // regenerate to match instead of being stranded in the old world
        if (coop.isHost) coop.broadcastWorld();
      })
      .catch(() => {
        // generation failed — drop the load screen so the UI isn't stuck on it
        setLoading(false);
      });
  };

  // Change time of day locally; when hosting co-op, re-share the world so
  // joiners' sky/lighting re-sync to the host's clock. The broadcast is
  // debounced because the slider fires continuously while dragging — we only
  // want to push (and make joiners regenerate) once the host settles.
  const changeTimeOfDay = (tod: number) => {
    canvasRef.current?.engine?.setTimeOfDay(tod);
    // Persistent shared world: relay the clock to the server (debounced) so
    // every connected player's sky re-syncs and the server persists it.
    if (worldNet.connected) {
      if (todBroadcastTimer.current) clearTimeout(todBroadcastTimer.current);
      todBroadcastTimer.current = setTimeout(() => {
        todBroadcastTimer.current = null;
        worldNet.relayMeta(tod);
      }, 400);
      return;
    }
    if (!coop.isHost) return;
    if (todBroadcastTimer.current) clearTimeout(todBroadcastTimer.current);
    todBroadcastTimer.current = setTimeout(() => {
      todBroadcastTimer.current = null;
      coop.broadcastWorld();
    }, 400);
  };

  const activeQuests = quests.filter((q) => !q.completed).length;

  // Pre-game setup gate: hide the Villagers (AI chat) tab when this world's
  // content config disables villager chat. Content rides the persisted scene
  // (updated by flushWorld on shared-world adoption), so this tracks re-joins.
  const chatDisabled = scene.content?.villagerChat === false;
  const visibleTabs = chatDisabled
    ? TABS.filter((t) => t.id !== "chat")
    : TABS;
  useEffect(() => {
    if (chatDisabled && tab === "chat") setTab("world");
  }, [chatDisabled, tab]);

  return (
    <div className="relative h-screen w-full overflow-hidden bg-black">
      <VoxelCanvas
        ref={canvasRef}
        seed={world.seed}
        chunkIdx={world.chunkIdx}
        tod={world.tod}
        autoRotate
        wireframe={false}
        scene={scene}
        onProgress={(pct, msg) =>
          setProgress({ pct, msg: refineLoadMessage(pct, msg) })
        }
        onReady={() => {
          setLoading(false);
          // Seed selected / default Explorer as soon as the engine exists so
          // the first Play entry (any map/boss/room) already has identity.
          pushPlayCharacter();
          // Auto-join the world chosen in the lobby (public or a private/friend
          // world) once the local engine is ready — the server welcome then
          // adopts the authoritative world on top. Guests have no currentWorld.
          if (
            !autoJoinedRef.current &&
            account?.sessionToken &&
            currentWorld &&
            worldNet.status === "offline"
          ) {
            autoJoinedRef.current = true;
            worldNet.join();
          }
        }}
        onSceneChange={(s) => {
          liveScene.current = s;
          setSceneRev((r) => r + 1);
          // host-only: relay live authored edits so co-op joiners stay in sync
          // (no-op when not hosting; block edits relay via onBlockEdit instead).
          // Only re-broadcast when the authored content actually changed so a
          // stream of block edits doesn't keep rebuilding authored entities on
          // joiners.
          const sig = sceneSigOf(s);
          if (sig !== lastSceneSig.current) {
            lastSceneSig.current = sig;
            coop.relayScene(s);
            worldNet.relayScene(s);
          }
        }}
        onSelect={(o) => setSelected(o)}
        onTrigger={onTrigger}
        onModeChange={(m) => {
          setMode(m);
          if (m !== "editor") setSelected(null);
          if (m !== "play") setCombat(null);
          if (m !== "play") setPrompt(null);
        }}
        onCombat={onCombat}
        onPrompt={setPrompt}
        onLoot={onLoot}
        onHarvest={onHarvest}
        onOpenContainer={onOpenContainer}
        onTrapPlaced={onTrapPlaced}
        onItemUsed={onItemUsed}
        onOpenForge={() => {
          setBenchFromForge(true);
          setBenchOpen(true);
        }}
        onInteractMenu={setInteractMenu}
        onPlayHudModeChange={(m) => {
          if (m === "combat") setInteractMenu(null);
        }}
        onModeRadial={(s) => {
          setModeRadial({ open: s.open, hover: s.hover });
          if (s.confirmed === "combat") setInteractMenu(null);
        }}
        onHotbarSwap={(slotIndex) => {
          // Tap-Q weapon/tool swap — cycle held hotbar slot
          if (slotIndex >= 0 && slotIndex < HOTBAR_SIZE) setHeldSlot(slotIndex);
        }}
        onWorkbenchJobDone={(
          job: WorkbenchJobInstance,
          output: { itemId: string; name: string; emoji: string; count: number },
        ) => {
          setInventory((inv) =>
            addItem(inv, {
              id: output.itemId,
              name: output.name,
              emoji: output.emoji,
              count: output.count,
              kind: "material",
            }),
          );
          const prof =
            job.family === "lumber"
              ? "woodcutting"
              : job.family === "ore"
                ? "mining"
                : job.family === "mystic"
                  ? "herbalism"
                  : job.family === "cooking"
                    ? "farming"
                    : "building";
          const { bag } = grantProfessionXp(professions, prof, 18);
          setProfessions(bag);
          showToast(`${output.emoji} ${output.name} ×${output.count} ready`);
        }}
        onFoeKilled={(kill) => {
          fireMissionEvent({
            type: "kill",
            customId: kill.customId,
            isBoss: kill.isBoss,
          });
          const sk = applySessionProgress(questsRef.current, { type: "kill" });
          if (sk) {
            for (const q of sk) {
              if (q.id.startsWith(SESSION_QUEST_PREFIX)) {
                if (q.completed) {
                  completeQuest(q.id);
                  showToast(`✅ ${q.title}`);
                } else acceptQuest(q);
              }
            }
          }
          if (kill.isBoss && loadProgress().activeRun) {
            saveProgress(markBossSlain(loadProgress()));
            showToast("👑 Fallen King defeated — open the chest to seal the portal link.");
          }
        }}
        onReachTarget={(missionId) => fireMissionEvent({ type: "reach", missionId })}
        onTimeOfDay={(todHour, _isNight, nightEdge) => {
          // Keep React world clock roughly in sync with auto day-cycle
          if (Math.abs((world.tod ?? 12) - todHour) > 0.25) {
            setWorld((w) => ({ ...w, tod: todHour }));
          }
          if (!nightEdge) return;
          const sk = applySessionProgress(questsRef.current, { type: "night" });
          if (sk) {
            for (const q of sk) {
              if (q.id.startsWith(SESSION_QUEST_PREFIX)) {
                if (q.completed) {
                  completeQuest(q.id);
                  showToast(`✅ ${q.title} — night has fallen`);
                } else acceptQuest(q);
              }
            }
          }
        }}
        onBlockEdit={(e) => {
          coop.relayBlock(e);
          worldNet.relayBlock(e);
        }}
        onCoopTransient={(e) => {
          coop.relayTransient(e);
          worldNet.relayTransient(e);
        }}
        onCoopAction={(a) => {
          coop.relayAction(a);
          worldNet.relayAction(a);
        }}
        onCoopHit={(h) => {
          coop.relayHit(h);
          worldNet.relayHit(h);
        }}
        onCoopPlayerHit={(id, foeIdx, dmg, aoe) => {
          coop.relayPlayerHit(id, foeIdx, dmg, aoe);
          worldNet.relayPlayerHit(id, foeIdx, dmg, aoe);
        }}
        onCoopPlayerParry={(foeIdx) => {
          coop.relayPlayerParry(foeIdx);
          worldNet.relayPlayerParry(foeIdx);
        }}
        onCoopPvpHit={(id, dmg) => {
          coop.relayPvpHit(id, dmg);
          worldNet.relayPvpHit(id, dmg);
        }}
      />

      {/* Top bar — z-30 so it stays above the side panel (z-20), whose empty
          top padding would otherwise swallow clicks on these buttons. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 p-3 [&_button]:pointer-events-auto [&>div]:pointer-events-auto">
        <div className="flex items-center gap-2 rounded-lg border border-card-border bg-card/80 px-3 py-1.5 backdrop-blur">
          <span className="text-lg">🧊</span>
          <div className="leading-tight">
            <div className="font-mono text-xs font-black uppercase tracking-tight">
              Voxel Realms
            </div>
            <div className="font-mono text-[10px] text-muted-foreground">
              {world.name} · {account.guest ? "Guest" : account.username}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Mode switcher */}
          <div className="flex gap-2">
            {(
              [
                { id: "view", label: "View", icon: "👁️", iconKey: "camera" },
                { id: "editor", label: "Edit", icon: "🛠️", iconKey: "world-editor" },
                { id: "play", label: "Play", icon: "🎮", iconKey: "combat-pad" },
              ] as { id: EngineMode; label: string; icon: string; iconKey: string }[]
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => switchMode(m.id)}
                className={`btn-pop px-3 py-1.5 font-mono text-[11px] font-black uppercase tracking-wide ${
                  mode === m.id
                    ? "btn-pop-active bg-primary text-primary-foreground"
                    : "bg-card text-foreground hover:bg-muted"
                }`}
              >
                <GameIcon
                  name={m.iconKey}
                  fallback={m.icon}
                  size={16}
                  className="mr-1 inline-block align-middle"
                />
                <span className="hidden sm:inline align-middle">{m.label}</span>
              </button>
            ))}
          </div>
          <div className="hidden items-center gap-1.5 rounded-lg border border-card-border bg-card/80 px-3 py-1.5 font-mono text-xs backdrop-blur sm:flex">
            <span>{todClock(world.tod)}</span>
            <span className="text-muted-foreground">Day {world.dayCount}</span>
          </div>
          <button
            onClick={() => setBenchOpen(true)}
            aria-label="Crafting bench"
            title="Crafting bench"
            className="btn-pop flex h-9 w-9 items-center justify-center bg-card text-base text-foreground hover:bg-muted"
          >
            <GameIcon name="item-creator" fallback="⚒️" size={22} />
          </button>
          <button
            onClick={() => setMainPanelOpen(true)}
            aria-label="Main panel (I)"
            title="Main panel · I — equipment, professions, inventory"
            className="btn-pop flex h-9 w-9 items-center justify-center bg-card font-mono text-xs font-black text-foreground hover:bg-muted"
          >
            I
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings (O)"
            title="Settings · O"
            className="btn-pop flex h-9 w-9 items-center justify-center bg-card text-base text-foreground hover:bg-muted"
          >
            <GameIcon name="hud-settings" fallback="⚙️" size={22} />
          </button>
          <button
            onClick={() => setHelpOpen(true)}
            aria-label="How to play"
            title="How to play"
            className="btn-pop flex h-9 w-9 items-center justify-center bg-card font-mono text-base font-black text-foreground hover:bg-muted"
          >
            ?
          </button>
          <button
            onClick={() => navigate("/defs")}
            aria-label="Codex"
            title="Codex / Definitions"
            className="btn-pop flex h-9 w-9 items-center justify-center bg-card text-base text-foreground hover:bg-muted"
          >
            <GameIcon name="clip-library" fallback="📖" size={22} />
          </button>
          <button
            onClick={() => setCoopOpen(true)}
            aria-label="Co-op multiplayer"
            title="Co-op multiplayer"
            className={`btn-pop relative flex h-9 w-9 items-center justify-center text-base hover:bg-muted ${
              coop.status === "connected"
                ? "bg-emerald-500/20 text-emerald-300"
                : coop.status !== "offline"
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-card text-foreground"
            }`}
          >
            <GameIcon name="co-op-party" fallback="🌐" size={22} />
            {coop.status !== "offline" && (
              <span
                className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-0.5 text-[9px] font-black ${
                  coop.status === "connected"
                    ? "bg-emerald-400 text-black"
                    : "bg-amber-400 text-black"
                }`}
              >
                {coop.peers.length + 1}
              </span>
            )}
          </button>
          <button
            onClick={() => setWorldOpen(true)}
            aria-label="Shared world"
            title="Shared persistent world"
            className={`btn-pop relative flex h-9 w-9 items-center justify-center text-base hover:bg-muted ${
              worldNet.status === "connected"
                ? "bg-emerald-500/20 text-emerald-300"
                : worldNet.status !== "offline"
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-card text-foreground"
            }`}
          >
            <GameIcon name="globe" fallback="🌍" size={22} />
            {worldNet.status !== "offline" && (
              <span
                className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-0.5 text-[9px] font-black ${
                  worldNet.status === "connected"
                    ? "bg-emerald-400 text-black"
                    : "bg-amber-400 text-black"
                }`}
              >
                {worldNet.peers.length + 1}
              </span>
            )}
          </button>
          <button
            onClick={() => {
              if (liveScene.current) flushScene(liveScene.current);
              else saveGame();
              logout();
              navigate("/");
            }}
            className="btn-pop bg-destructive px-3.5 py-1.5 font-mono text-[11px] font-black uppercase tracking-wide text-destructive-foreground"
          >
            Exit
          </button>
        </div>
      </div>

      {/* Production play HUD — craftpix 896711 part_3 harvest/combat bars */}
      {mode === "play" && (
        <PlayModeHud
          combat={combat}
          worldMeta={{
            seed: world.seed,
            chunkIdx: world.chunkIdx,
            name: currentWorld?.name,
            windowBlocks: CHUNK_SIZES[world.chunkIdx] ?? 128,
            mcLabel: formatMcChunkWindow(CHUNK_SIZES[world.chunkIdx] ?? 128),
          }}
          onHudModeChange={(m) => {
            canvasRef.current?.engine?.setPlayHudMode(m);
            if (m === "combat") setInteractMenu(null);
          }}
        />
      )}
      {mode === "play" && (
        <ModeRadial open={modeRadial.open} hover={modeRadial.hover} />
      )}
      {/* Harvest-mode RMB asset menu (open chest, jobs, deck, unit orders) */}
      {mode === "play" && (
        <InteractContextMenu
          menu={interactMenu}
          onClose={() => {
            setInteractMenu(null);
            canvasRef.current?.engine?.setPlayPaused(false);
          }}
          onAction={(action: InteractAction, menu: InteractMenuPayload) => {
            const eng = canvasRef.current?.engine;
            const msg = eng?.runInteractAction(action.id, menu.target) ?? null;
            setInteractMenu(null);
            if (msg) showToast(msg);
          }}
        />
      )}
      {/* Boss / hurt / spell overlay keeps sitting above the part_3 chrome */}
      {mode === "play" && <CombatHUD combat={combat} />}
      {/* Attached character MainPanel (I) — equipment, professions, inventory */}
      <NexusMainPanel
        open={mainPanelOpen}
        onClose={() => setMainPanelOpen(false)}
        contextLabel={
          mode === "play"
            ? combat?.boss
              ? "Boss Fight"
              : "Survival · Arena"
            : "Nexus"
        }
      />

      {/* Play-mode crosshair + hint */}
      {mode === "play" && (
        <>
          {/* zoom vignette while aiming a ranged shot (ADS) */}
          {combat?.ads && (
            <div
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                background:
                  "radial-gradient(circle at center, transparent 30%, rgba(0,0,0,0.55) 100%)",
              }}
            />
          )}
          {/* image crosshair — shape follows context (melee / precise ADS),
              color follows the player's choice (red when an enemy is in arc) */}
          {(() => {
            // weapons/tools carry a 3D model; blocks use place reticle; food none
            const heldResolved = resolveHeldFromContent(inventory[heldSlot]);
            const heldIsTool = heldResolved.behavior === "melee" || heldResolved.behavior === "magic";
            const heldIsRanged = isRangedItem(inventory[heldSlot]);
            const heldIsPlace = heldResolved.behavior === "place";
            const ctx = combat?.ads
              ? "ads"
              : heldIsRanged
                ? "ranged"
                : combat?.aiming
                  ? "hot"
                  : heldIsPlace
                    ? "place"
                    : heldIsTool
                      ? "default"
                      : "place";
            const { style, color } = resolveCrosshair(crosshair, ctx);
            return (
              <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
                <Crosshair style={style} color={color} size={combat?.ads ? 32 : 40} />
              </div>
            );
          })()}
          {/* lock-on reticle + target name (tinted to the chosen color) */}
          {combat?.lockOn && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
              <div
                className="h-7 w-7 rotate-45 rounded-sm border-2"
                style={{
                  borderColor: CROSSHAIR_HEX[crosshair.color as CrosshairColor],
                  boxShadow: `0 0 8px ${CROSSHAIR_HEX[crosshair.color as CrosshairColor]}99`,
                }}
              />
              {combat.lockName && (
                <div className="absolute left-1/2 top-8 -translate-x-1/2 whitespace-nowrap rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-amber-300">
                  🔒 {combat.lockName}
                </div>
              )}
            </div>
          )}
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-card-border bg-card/80 px-3 py-1.5 font-mono text-[11px] text-muted-foreground backdrop-blur">
            Hold {inputLabel(keybindings.modeHold)} mode · Tap{" "}
            {inputLabel(keybindings.weaponSwap)} swap ·{" "}
            {inputLabel(keybindings.attack)} atk · {inputLabel(keybindings.aim)}{" "}
            focus · {inputLabel(keybindings.block)} block ·{" "}
            {inputLabel(keybindings.parry)} parry · AA/DD dodge ·{" "}
            {inputLabel(keybindings.roll)} roll · {inputLabel(keybindings.classAbility)}{" "}
            class · {inputLabel(keybindings.ultimate)} ult ·{" "}
            {inputLabel(keybindings.lockon)} lock · {inputLabel(keybindings.interact)}{" "}
            interact · {inputLabel(keybindings.camera)} view · I panel · O settings
          </div>
          {prompt && (
            <div className="pointer-events-none absolute left-1/2 top-[58%] z-20 -translate-x-1/2 rounded-md border border-primary/40 bg-card/90 px-3 py-1.5 font-mono text-xs font-bold text-primary shadow-lg backdrop-blur">
              {prompt}
            </div>
          )}
        </>
      )}

      {/* Trigger / event toast */}
      {toast && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-40 max-w-md -translate-x-1/2 rounded-lg border border-card-border bg-card/95 px-4 py-2 text-center font-mono text-sm shadow-lg backdrop-blur">
          {toast}
        </div>
      )}

      {/* Side panel toggle (hidden during play) */}
      {mode !== "play" && (
        <button
          onClick={() => setPanelOpen((o) => !o)}
          className="absolute right-3 top-1/2 z-30 -translate-y-1/2 rounded-l-lg border border-card-border bg-card/90 px-1.5 py-4 backdrop-blur md:hidden"
          style={{ right: panelOpen ? undefined : 0 }}
        >
          {panelOpen ? "›" : "‹"}
        </button>
      )}

      {/* Side panel */}
      {mode !== "play" && (
        <div
          className={`absolute right-0 top-0 z-20 flex h-full w-full max-w-sm flex-col gap-3 p-3 pt-16 transition-transform ${
            panelOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {mode === "editor" && canvasRef.current?.engine ? (
            <EditorUI
              engine={canvasRef.current.engine}
              tool={tool}
              setTool={setTool}
              selected={selected}
              rev={sceneRev}
              world={{
                seed: world.seed,
                chunkIdx: world.chunkIdx,
                tod: world.tod,
              }}
              onWorldImport={(w, importedScene) => {
                liveScene.current = importedScene;
                flushWorld(w, importedScene);
              }}
              onToast={showToast}
            />
          ) : (
            <>
              <MmoTheme>
              <div className="flex flex-wrap gap-1.5">
                {visibleTabs.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`relative min-w-[4.5rem] flex-1 px-2 py-2 font-mono text-[10px] font-black uppercase tracking-wide ${
                      tab === t.id ? "brightness-110" : "opacity-80 hover:opacity-100"
                    }`}
                    style={{
                      backgroundImage: `url(${
                        tab === t.id ? MMO.menuBtnHover : MMO.menuBtn
                      })`,
                      backgroundSize: "100% 100%",
                      color: "#1a1208",
                      border: 0,
                      minHeight: "2.1rem",
                    }}
                  >
                    <GameIcon
                      name={t.iconKey}
                      fallback={t.icon}
                      size={16}
                      className="mr-1 inline-block align-middle"
                    />
                    <span className="hidden sm:inline align-middle">{t.label}</span>
                    {t.id === "quests" && activeQuests > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[9px] font-black text-black">
                        {activeQuests}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              </MmoTheme>

              <div
                className="min-h-0 flex-1 overflow-y-auto rounded-md border border-amber-900/40 p-3 backdrop-blur"
                style={{
                  backgroundImage: `url(${MMO.windowBg})`,
                  backgroundSize: "100% 100%",
                  backgroundColor: "rgba(12,10,8,0.88)",
                }}
              >
                {tab === "world" && (
                  <WorldControls
                    onRegenerate={regenerate}
                    onTod={changeTimeOfDay}
                    onToggleRotate={(v) =>
                      canvasRef.current?.engine?.setAutoRotate(v)
                    }
                    onToggleWireframe={(v) =>
                      canvasRef.current?.engine?.setWireframe(v)
                    }
                  />
                )}
                {tab === "chat" && (
                  <NpcChat
                    villagers={
                      liveScene.current?.villagers ?? scene.villagers ?? null
                    }
                    villageCount={
                      canvasRef.current?.engine?.getVillageCount() ?? 0
                    }
                    onChange={(next) => {
                      const eng = canvasRef.current?.engine;
                      if (eng) {
                        // updates the live world + commits the scene, which
                        // flows back through onSceneChange (persist + relay).
                        eng.applyVillagers(next);
                      } else {
                        const s = {
                          ...(liveScene.current ?? scene),
                          villagers: next,
                        };
                        liveScene.current = s;
                        flushScene(s);
                      }
                    }}
                  />
                )}
                {tab === "inventory" && <InventoryPanel />}
                {tab === "character" && <CharacterCard />}
                {tab === "skills" && <SkillTreePanel />}
                {tab === "quests" && (
                  <QuestLog
                    missions={liveScene.current?.custom?.missions ?? []}
                    rev={sceneRev}
                  />
                )}
              </div>

              {lastSavedAt && (
                <div className="text-center font-mono text-[10px] text-muted-foreground">
                  ☁ Saved {new Date(lastSavedAt).toLocaleTimeString()}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Loading overlay — looping animation covers the scene so the 3D render
          loop can pause and spend that power on world generation instead. */}
      {loading && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black">
          <img
            src={`${import.meta.env.BASE_URL}loading.gif`}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-black/40" />
          <div className="relative z-10 font-mono text-sm font-bold uppercase tracking-widest text-white drop-shadow-lg">
            {progress.msg}
          </div>
          <div className="relative z-10 h-2 w-64 overflow-hidden rounded-full border border-white/20 bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-chart-1 to-primary transition-all"
              style={{ width: `${progress.pct}%` }}
            />
          </div>
          <div className="relative z-10 font-mono text-xs text-white/70">
            {Math.round(progress.pct)}%
          </div>
        </div>
      )}

      {/* How-to-play guide (first-run + reopenable via the ? button) */}
      {helpOpen && !loading && <HelpOverlay onClose={closeHelp} />}

      {/* Settings / options (crosshair picker), reopenable via the ⚙️ button */}
      {settingsOpen && <SettingsOverlay onClose={() => setSettingsOpen(false)} />}

      {/* Crafting bench (weapons/armor/traps/tools), reopenable via the ⚒️ button */}
      {benchOpen && (
        <CraftingBench
          initialCategory={benchFromForge ? "forged" : "weapon"}
          onClose={() => {
            setBenchOpen(false);
            setBenchFromForge(false);
            // resume Play-mode sim/input if the bench was opened from a forge
            canvasRef.current?.engine?.setPlayPaused(false);
          }}
        />
      )}

      {/* Chest container window — take-able loot (blueprints learn recipes) */}
      {container && (
        <ContainerPanel
          stacks={container.stacks}
          dungeon={container.dungeon}
          onTake={takeFromContainer}
          onTakeAll={takeAllFromContainer}
          onClose={closeContainer}
        />
      )}

      {/* Co-op multiplayer panel (host / join / room code / peers) */}
      {coopOpen && <CoopPanel coop={coop} onClose={() => setCoopOpen(false)} />}
      {worldOpen && (
        <WorldServerPanel
          world={worldNet}
          canJoin={!!account?.sessionToken}
          onClose={() => setWorldOpen(false)}
        />
      )}
    </div>
  );
}
