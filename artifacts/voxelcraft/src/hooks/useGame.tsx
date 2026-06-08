import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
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
  clearAccount,
  loadAccount,
  loadSave,
  newGameSave,
  saveAccount,
  writeSave,
} from "@/lib/storage";

interface GameContextValue {
  account: AccountState | null;
  player: PlayerState;
  world: WorldState;
  inventory: InventoryItem[];
  quests: QuestEntry[];
  lastSavedAt: number | null;
  login: (username: string, guest: boolean) => void;
  logout: () => void;
  setPlayer: (updater: (p: PlayerState) => PlayerState) => void;
  setWorld: (updater: (w: WorldState) => WorldState) => void;
  setInventory: (updater: (i: InventoryItem[]) => InventoryItem[]) => void;
  acceptQuest: (quest: QuestEntry) => void;
  completeQuest: (questId: string) => void;
  saveGame: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountState | null>(() => loadAccount());
  const [save, setSave] = useState<GameSave>(() => {
    const acct = loadAccount();
    if (acct) {
      return loadSave(acct.username) ?? newGameSave(acct.username);
    }
    return newGameSave("Steve");
  });
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(save.savedAt ?? null);
  const saveRef = useRef(save);
  saveRef.current = save;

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

  const login = useCallback((username: string, guest: boolean) => {
    const acct: AccountState = { username, guest };
    saveAccount(acct);
    setAccount(acct);
    const existing = loadSave(username);
    const next = existing ?? newGameSave(username);
    next.player.name = username;
    setSave(next);
    writeSave(username, { ...next, savedAt: Date.now() });
    setLastSavedAt(Date.now());
  }, []);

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
      lastSavedAt,
      login,
      logout,
      setPlayer,
      setWorld,
      setInventory,
      acceptQuest,
      completeQuest,
      saveGame,
    }),
    [account, save, lastSavedAt, login, logout, setPlayer, setWorld, setInventory, acceptQuest, completeQuest, saveGame],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used within GameProvider");
  return ctx;
}
