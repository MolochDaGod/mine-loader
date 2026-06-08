import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import type {
  AccountState,
  GameSave,
  InventoryItem,
  PlayerState,
  QuestEntry,
  WorldState,
} from "@/lib/gameTypes";
import {
  normalizeCrosshair,
  type CrosshairPref,
} from "@/lib/crosshairs";
import {
  clearAccount,
  loadAccount,
  loadSave,
  newGameSave,
  saveAccount,
  writeSave,
} from "@/lib/storage";
import { emptyScene, normalizeScene, type SceneDoc } from "@/lib/editorTypes";
import type { WorldFile } from "@/lib/worldShare";

interface GameContextValue {
  account: AccountState | null;
  player: PlayerState;
  world: WorldState;
  inventory: InventoryItem[];
  quests: QuestEntry[];
  scene: SceneDoc;
  lastSavedAt: number | null;
  /** active hotbar slot (0..HOTBAR_SIZE-1) — the item held in Play mode */
  heldSlot: number;
  setHeldSlot: Dispatch<SetStateAction<number>>;
  /** player's chosen Play-mode crosshair (color + base style), persisted */
  crosshair: CrosshairPref;
  setCrosshair: (next: CrosshairPref) => void;
  login: (username: string, guest: boolean, initialWorld?: WorldFile) => void;
  logout: () => void;
  setPlayer: (updater: (p: PlayerState) => PlayerState) => void;
  setWorld: (updater: (w: WorldState) => WorldState) => void;
  setInventory: (updater: (i: InventoryItem[]) => InventoryItem[]) => void;
  setScene: (next: SceneDoc) => void;
  /** Synchronously merge a scene into the save and write it to storage now. */
  flushScene: (next: SceneDoc) => void;
  /** Synchronously merge imported world params + scene and write them now. */
  flushWorld: (world: Partial<WorldState>, scene: SceneDoc) => void;
  acceptQuest: (quest: QuestEntry) => void;
  completeQuest: (questId: string) => void;
  saveGame: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountState | null>(() => loadAccount());
  const [save, setSave] = useState<GameSave>(() => {
    const acct = loadAccount();
    const base = acct
      ? (loadSave(acct.username) ?? newGameSave(acct.username))
      : newGameSave("Steve");
    return { ...base, scene: normalizeScene(base.scene) };
  });
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(save.savedAt ?? null);
  const [heldSlot, setHeldSlot] = useState(0);
  const saveRef = useRef(save);
  saveRef.current = save;

  const crosshair = useMemo(
    () => normalizeCrosshair(save.crosshair),
    [save.crosshair],
  );
  const setCrosshair = useCallback(
    (next: CrosshairPref) => {
      const merged = { ...saveRef.current, crosshair: normalizeCrosshair(next) };
      saveRef.current = merged;
      setSave(merged);
      if (account) {
        const stamped = { ...merged, savedAt: Date.now() };
        writeSave(account.username, stamped);
        setLastSavedAt(stamped.savedAt);
      }
    },
    [account],
  );

  const persist = useCallback(
    (next: GameSave) => {
      if (account) {
        const stamped = { ...next, savedAt: Date.now() };
        writeSave(account.username, stamped);
        setLastSavedAt(stamped.savedAt);
      }
    },
    [account],
  );

  const login = useCallback(
    (username: string, guest: boolean, initialWorld?: WorldFile) => {
      const acct: AccountState = { username, guest };
      saveAccount(acct);
      setAccount(acct);
      const existing = loadSave(username);
      const next = existing ?? newGameSave(username);
      next.player.name = username;
      next.scene = normalizeScene(next.scene);
      // Opening a shared world overrides the world params + authored scene so
      // the player drops straight into the creator's world.
      if (initialWorld) {
        next.world = {
          ...next.world,
          name: initialWorld.name,
          seed: initialWorld.world.seed,
          chunkIdx: initialWorld.world.chunkIdx,
          tod: initialWorld.world.tod,
        };
        next.scene = normalizeScene(initialWorld.scene);
      }
      setSave(next);
      writeSave(username, { ...next, savedAt: Date.now() });
      setLastSavedAt(Date.now());
    },
    [],
  );

  const logout = useCallback(() => {
    if (account) writeSave(account.username, { ...saveRef.current, savedAt: Date.now() });
    clearAccount();
    setAccount(null);
  }, [account]);

  const setPlayer = useCallback((updater: (p: PlayerState) => PlayerState) => {
    setSave((s) => ({ ...s, player: updater(s.player) }));
  }, []);
  const setWorld = useCallback((updater: (w: WorldState) => WorldState) => {
    setSave((s) => ({ ...s, world: updater(s.world) }));
  }, []);
  const setInventory = useCallback((updater: (i: InventoryItem[]) => InventoryItem[]) => {
    setSave((s) => ({ ...s, inventory: updater(s.inventory) }));
  }, []);
  const setScene = useCallback((next: SceneDoc) => {
    setSave((s) => ({ ...s, scene: next }));
  }, []);
  const flushScene = useCallback(
    (next: SceneDoc) => {
      const merged = { ...saveRef.current, scene: next };
      // Update the ref synchronously so a subsequent logout()/saveGame() in the
      // same handler sees the new scene (setState is async).
      saveRef.current = merged;
      setSave(merged);
      if (account) {
        const stamped = { ...merged, savedAt: Date.now() };
        writeSave(account.username, stamped);
        setLastSavedAt(stamped.savedAt);
      }
    },
    [account],
  );

  const flushWorld = useCallback(
    (world: Partial<WorldState>, scene: SceneDoc) => {
      const merged = {
        ...saveRef.current,
        world: { ...saveRef.current.world, ...world },
        scene,
      };
      // Mirror flushScene: update the ref synchronously so a following
      // logout()/saveGame() in the same handler sees the imported world.
      saveRef.current = merged;
      setSave(merged);
      if (account) {
        const stamped = { ...merged, savedAt: Date.now() };
        writeSave(account.username, stamped);
        setLastSavedAt(stamped.savedAt);
      }
    },
    [account],
  );

  const acceptQuest = useCallback((quest: QuestEntry) => {
    setSave((s) => {
      if (s.quests.some((q) => q.id === quest.id)) return s;
      return { ...s, quests: [...s.quests, quest] };
    });
  }, []);

  const completeQuest = useCallback((questId: string) => {
    setSave((s) => ({
      ...s,
      quests: s.quests.map((q) => (q.id === questId ? { ...q, completed: true } : q)),
      player: { ...s.player, xp: s.player.xp + 50 },
    }));
  }, []);

  const saveGame = useCallback(() => {
    persist(saveRef.current);
  }, [persist]);

  // Autosave every 20s when logged in
  useEffect(() => {
    if (!account) return;
    const t = setInterval(() => persist(saveRef.current), 20000);
    return () => clearInterval(t);
  }, [account, persist]);

  const value = useMemo<GameContextValue>(
    () => ({
      account,
      player: save.player,
      world: save.world,
      inventory: save.inventory,
      quests: save.quests,
      scene: save.scene ?? emptyScene(),
      lastSavedAt,
      heldSlot,
      setHeldSlot,
      crosshair,
      setCrosshair,
      login,
      logout,
      setPlayer,
      setWorld,
      setInventory,
      setScene,
      flushScene,
      flushWorld,
      acceptQuest,
      completeQuest,
      saveGame,
    }),
    [account, save, lastSavedAt, heldSlot, crosshair, setCrosshair, login, logout, setPlayer, setWorld, setInventory, setScene, flushScene, flushWorld, acceptQuest, completeQuest, saveGame],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used within GameProvider");
  return ctx;
}
