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
  ArmorSlot,
  CosmeticSlot,
  GameSave,
  InventoryItem,
  PlayerState,
  QuestEntry,
  WorldState,
} from "@/lib/gameTypes";
import {
  addItem,
  removeItem,
  totalDefense as sumDefense,
  HOTBAR_SIZE,
  BOLT_ITEM_ID,
  ARROW_ITEM_ID,
  type LootStack,
} from "@/lib/items";
import { applyCraft, type Recipe } from "@/lib/recipes";
import type { MissionUpdate } from "@/lib/missions";
import {
  craftFromGrid,
  blueprintRecipeId,
  type Grid,
  type GridCraftResult,
} from "@/lib/gridCraft";
import {
  normalizeCrosshair,
  type CrosshairPref,
} from "@/lib/crosshairs";
import {
  normalizeBindings,
  DEFAULT_BINDINGS,
  type Bindings,
  type GameAction,
} from "@/lib/keybindings";
import {
  clearAccount,
  loadAccount,
  loadCurrentWorld,
  loadSave,
  loadSaveByKey,
  newGameSave,
  saveAccount,
  writeCurrentWorld,
  writeSave,
  writeSaveByKey,
  type CurrentWorld,
} from "@/lib/storage";
import { emptyScene, normalizeScene, type SceneDoc } from "@/lib/editorTypes";
import type { WorldFile } from "@/lib/worldShare";
import {
  clearGrudgeSession,
  grudgeLogout,
  loadGrudgeSession,
  getSelectedCharacterId,
  setSelectedCharacterId,
  type GrudgeSession,
} from "@/lib/grudgeAuth";
import {
  fetchFleetCharacters,
  pickActiveCharacter,
  ensureVoxelExplorerHero,
  type FleetCharacter,
} from "@/lib/fleetCharacters";
import { setAuthTokenGetter, setBaseUrl } from "@workspace/api-client-react";
import { assignItemToInventory, createInventoryItem } from "@/lib/content";
import {
  normalizeProfessions,
  type ProfessionBag,
} from "@/lib/harvest";
import type { HarvestWorldSnapshot } from "@/lib/harvest";
import {
  bannedRecipeIdsFromScene,
  mergeLearned,
} from "@/lib/recipeBookLaw";
import {
  fetchAccountRecipes,
  fetchWorldBannedRecipes,
  postAccountRecipes,
} from "@/lib/accountRecipes";
import { capturePlayHandoff, worldFileFromHandoff } from "@/lib/playHandoff";
import { worldFileFromDeployment, seedById } from "@/lib/seedRegistry";

/** The localStorage save id for an account: Grudge accounts key by stable id
 *  (`grudge:<id>`), offline accounts reproduce the legacy lowercased username. */
function saveIdOf(account: AccountState): string {
  return account.saveKey ?? account.username.toLowerCase();
}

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
  /** player's remapped Play-mode controls (action → input token), persisted */
  keybindings: Bindings;
  /** rebind a single action to an input token. Persists synchronously. */
  setBinding: (action: GameAction, token: string) => void;
  /** replace the whole binding map (e.g. imported config). Persists synchronously. */
  setBindings: (next: Bindings) => void;
  /** restore the default control scheme. Persists synchronously. */
  resetBindings: () => void;
  /** equipped armor by slot — reduces Play-mode damage; persisted */
  equipment: Partial<Record<ArmorSlot, InventoryItem>>;
  /** sum of equipped armor defense points */
  totalDefense: number;
  /** Equip an armor piece into its slot (any piece already there is returned to
   *  the inventory). Persists synchronously. */
  equipArmor: (piece: InventoryItem) => void;
  /** Unequip the piece in `slot` back into the inventory. Persists synchronously. */
  unequipArmor: (slot: ArmorSlot) => void;
  /** equipped cosmetics by slot — purely visual (hat/cape); persisted */
  cosmetics: Partial<Record<CosmeticSlot, InventoryItem>>;
  /** Equip a cosmetic wearable into its slot (any piece already there is
   *  returned to the inventory). Persists synchronously. */
  equipCosmetic: (piece: InventoryItem) => void;
  /** Unequip the cosmetic in `slot` back into the inventory. Persists synchronously. */
  unequipCosmetic: (slot: CosmeticSlot) => void;
  /** Craft a recipe: consume ingredients, add the output, and (for hand-usable
   *  weapons/tools/traps) drop the result into the selected hotbar slot so it can
   *  be held in Play mode right away. Persists synchronously. */
  craftItem: (recipe: Recipe) => void;
  /** grid-crafting recipe ids the player has learned (drives the ??? recipe book) */
  discovered: string[];
  /** This server's banned recipe ids (account still knows them). */
  bannedRecipeIds: string[];
  /** Mark a recipe learned (e.g. a found/looted blueprint). Persists. */
  discoverRecipe: (recipeId: string) => void;
  /** Craft from the 5x5 bench board. Consumes the board's ingredients, adds the
   *  output, auto-learns experiment recipes, and (for hand-usable results) drops
   *  the item into the held hotbar slot. Returns the result, or null if the board
   *  can't be crafted. Persists synchronously. */
  craftGrid: (grid: Grid) => GridCraftResult | null;
  /** Atomically fold a set of looted stacks into the save: normal items add to
   *  the bag, `blueprint:*` stacks learn their recipe, and bolt stacks add to the
   *  bag. Returns the number of bolts added so the caller can re-sync the engine's
   *  live ammo authority. Persists synchronously in one transaction. */
  takeContainerLoot: (stacks: LootStack[]) => { bolts: number; arrows: number };
  /** The lobby world the player is set to enter (drives the realtime join).
   *  null for offline guests / before a world is chosen. Persisted. */
  currentWorld: CurrentWorld | null;
  /** Choose the active lobby world (persists to localStorage). */
  setCurrentWorld: (world: CurrentWorld | null) => void;
  login: (username: string, guest: boolean, initialWorld?: WorldFile) => void;
  /** Sign in with a verified Grudge ID session: keys the save by the stable
   *  Grudge user id, migrating a legacy name-keyed save on first login. */
  loginWithGrudge: (session: GrudgeSession, initialWorld?: WorldFile) => void;
  logout: () => void;
  /** Builder Postgres hero roster (fleet SSOT) — empty for guests. */
  fleetCharacters: FleetCharacter[];
  /** Refresh roster from `/api/characters` (same SSOT as Open / Warlords). */
  refreshFleetCharacters: () => Promise<FleetCharacter[]>;
  /** Select active fleet character (writes shared selectedCharacterId keys). */
  selectFleetCharacter: (id: string | null) => void;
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
  /** Fold custom-mission progress/completions + rewards into one save write. */
  applyMissionUpdates: (updates: MissionUpdate[]) => void;
  saveGame: () => void;
  /**
   * Create + assign a content registry id into inventory (Codex Grant / Create).
   * Returns the granted stack, or null if the id is not inventoriable.
   */
  grantContent: (id: string, count?: number) => InventoryItem | null;
  /** Harvest profession levels (mining, woodcutting, …). */
  professions: ProfessionBag;
  setProfessions: (next: ProfessionBag) => void;
  /** Persist harvest world snapshot (nodes + timers). */
  setHarvestWorldSnapshot: (snap: HarvestWorldSnapshot | null) => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountState | null>(() => {
    const acct = loadAccount();
    if (!acct) return null;
    // Re-bind shared fleet character id if present
    const cid = acct.characterId || getSelectedCharacterId();
    return cid ? { ...acct, characterId: cid } : acct;
  });
  const [save, setSave] = useState<GameSave>(() => {
    const acct = loadAccount();
    const base = acct
      ? (loadSaveByKey(saveIdOf(acct)) ?? newGameSave(acct.username))
      : newGameSave("Steve");
    let next = { ...base, scene: normalizeScene(base.scene) };
    try {
      const handoff = capturePlayHandoff();
      const file =
        worldFileFromHandoff(handoff) ||
        (!base.savedAt ? worldFileFromDeployment(seedById("grudge-plains")!) : null);
      if (file) {
        next = {
          ...next,
          world: {
            ...next.world,
            seed: file.world.seed,
            chunkIdx: file.world.chunkIdx,
            tod: file.world.tod,
          },
          scene: normalizeScene(file.scene),
        };
      }
    } catch {
      /* keep local save */
    }
    return next;
  });
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(save.savedAt ?? null);
  const [currentWorld, setCurrentWorldState] = useState<CurrentWorld | null>(
    () => loadCurrentWorld(),
  );
  const [fleetCharacters, setFleetCharacters] = useState<FleetCharacter[]>([]);
  const [heldSlot, setHeldSlot] = useState(0);
  const [lobbyBannedRecipeIds, setLobbyBannedRecipeIds] = useState<string[]>([]);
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
        writeSaveByKey(saveIdOf(account), stamped);
        setLastSavedAt(stamped.savedAt);
      }
    },
    [account],
  );

  const persist = useCallback(
    (next: GameSave) => {
      if (account) {
        const stamped = { ...next, savedAt: Date.now() };
        writeSaveByKey(saveIdOf(account), stamped);
        setLastSavedAt(stamped.savedAt);
      }
    },
    [account],
  );

  const keybindings = useMemo(
    () => normalizeBindings(save.keybindings),
    [save.keybindings],
  );
  // Synchronous-persist (mirrors setCrosshair): write the new binding map onto the
  // save and storage immediately so a remap survives a refresh and is picked up by
  // the engine on the next frame.
  const writeBindings = useCallback(
    (next: Bindings) => {
      const merged = { ...saveRef.current, keybindings: next };
      saveRef.current = merged;
      setSave(merged);
      persist(merged);
    },
    [persist],
  );
  const setBinding = useCallback(
    (action: GameAction, token: string) => {
      const cur = normalizeBindings(saveRef.current.keybindings);
      writeBindings({ ...cur, [action]: token.toLowerCase() });
    },
    [writeBindings],
  );
  const setBindings = useCallback(
    (next: Bindings) => writeBindings(normalizeBindings(next)),
    [writeBindings],
  );
  const resetBindings = useCallback(
    () => writeBindings({ ...DEFAULT_BINDINGS }),
    [writeBindings],
  );

  const equipment = useMemo(
    () => save.equipment ?? {},
    [save.equipment],
  );
  const totalDefenseVal = useMemo(() => sumDefense(equipment), [equipment]);

  // Synchronous-persist (mirrors setCrosshair): equip moves a piece from the
  // inventory into its slot, returning any displaced piece to the inventory.
  const equipArmor = useCallback(
    (piece: InventoryItem) => {
      if (!piece.armorSlot) return;
      const slot = piece.armorSlot;
      const cur = saveRef.current;
      const eq = { ...(cur.equipment ?? {}) };
      // remove one of this piece from the inventory
      let inv = removeItem(cur.inventory, piece.id, 1);
      // return the currently-equipped piece (if any) to the inventory
      const prev = eq[slot];
      if (prev) inv = addItem(inv, { ...prev, count: 1 });
      eq[slot] = { ...piece, count: 1 };
      const merged = { ...cur, inventory: inv, equipment: eq };
      saveRef.current = merged;
      setSave(merged);
      persist(merged);
    },
    [persist],
  );

  const unequipArmor = useCallback(
    (slot: ArmorSlot) => {
      const cur = saveRef.current;
      const eq = { ...(cur.equipment ?? {}) };
      const piece = eq[slot];
      if (!piece) return;
      delete eq[slot];
      const inv = addItem(cur.inventory, { ...piece, count: 1 });
      const merged = { ...cur, inventory: inv, equipment: eq };
      saveRef.current = merged;
      setSave(merged);
      persist(merged);
    },
    [persist],
  );

  const cosmetics = useMemo(() => save.cosmetics ?? {}, [save.cosmetics]);

  // Cosmetic wearables mirror the armor equip flow but live in their own slots
  // (purely visual — no defense contribution).
  const equipCosmetic = useCallback(
    (piece: InventoryItem) => {
      if (!piece.cosmeticSlot) return;
      const slot = piece.cosmeticSlot;
      const cur = saveRef.current;
      const cos = { ...(cur.cosmetics ?? {}) };
      let inv = removeItem(cur.inventory, piece.id, 1);
      const prev = cos[slot];
      if (prev) inv = addItem(inv, { ...prev, count: 1 });
      cos[slot] = { ...piece, count: 1 };
      const merged = { ...cur, inventory: inv, cosmetics: cos };
      saveRef.current = merged;
      setSave(merged);
      persist(merged);
    },
    [persist],
  );

  const unequipCosmetic = useCallback(
    (slot: CosmeticSlot) => {
      const cur = saveRef.current;
      const cos = { ...(cur.cosmetics ?? {}) };
      const piece = cos[slot];
      if (!piece) return;
      delete cos[slot];
      const inv = addItem(cur.inventory, { ...piece, count: 1 });
      const merged = { ...cur, inventory: inv, cosmetics: cos };
      saveRef.current = merged;
      setSave(merged);
      persist(merged);
    },
    [persist],
  );

  // Synchronous-persist craft: consume ingredients + add the output, then make
  // hand-usable results (weapons/tools/traps) immediately holdable by swapping
  // the new stack into the selected hotbar slot (the first 9 inventory slots).
  const craftItem = useCallback(
    (recipe: Recipe) => {
      const cur = saveRef.current;
      const next = applyCraft(recipe, cur.inventory);
      if (next === cur.inventory) return; // missing ingredients — no-op
      const out = recipe.output;
      const handUsable =
        out.kind === "weapon" ||
        out.kind === "tool" ||
        out.kind === "trap" ||
        !!out.trap ||
        !!out.model;
      let inv = next;
      if (handUsable) {
        const idx = inv.findIndex((it) => it.id === out.id);
        // only relocate when the output landed in the backpack (>= hotbar size)
        if (idx >= HOTBAR_SIZE) {
          const slot = Math.min(Math.max(0, heldSlot), HOTBAR_SIZE - 1);
          inv = inv.slice();
          [inv[slot], inv[idx]] = [inv[idx], inv[slot]];
        }
      }
      const merged = { ...cur, inventory: inv };
      saveRef.current = merged;
      setSave(merged);
      persist(merged);
    },
    [heldSlot, persist],
  );

  const discoverRecipe = useCallback(
    (recipeId: string) => {
      const cur = saveRef.current;
      const learned = cur.discovered ?? [];
      if (learned.includes(recipeId)) return;
      const merged = { ...cur, discovered: [...learned, recipeId] };
      saveRef.current = merged;
      setSave(merged);
      persist(merged);
      if (account && !account.guest) {
        void postAccountRecipes([recipeId]).then((remote) => {
          if (!remote.length) return;
          const nextIds = mergeLearned(saveRef.current.discovered ?? [], remote);
          const stamped = { ...saveRef.current, discovered: nextIds };
          saveRef.current = stamped;
          setSave(stamped);
          persist(stamped);
        });
      }
    },
    [account, persist],
  );

  // Craft from the 5x5 bench board. Mirrors craftItem's synchronous persist +
  // hotbar relocation, and auto-learns experiment recipes on first craft.
  const craftGrid = useCallback(
    (grid: Grid): GridCraftResult | null => {
      const cur = saveRef.current;
      const learned = cur.discovered ?? [];
      const banned = [
        ...bannedRecipeIdsFromScene(cur.scene),
        ...lobbyBannedRecipeIds,
      ];
      const res = craftFromGrid(grid, cur.inventory, learned, banned);
      if (!res) return null;
      const out = res.result.recipe.output;
      const handUsable =
        out.kind === "weapon" ||
        out.kind === "tool" ||
        out.kind === "trap" ||
        !!out.trap ||
        !!out.model;
      let inv = res.inv;
      if (handUsable) {
        const idx = inv.findIndex((it) => it.id === out.id);
        if (idx >= HOTBAR_SIZE) {
          const slot = Math.min(Math.max(0, heldSlot), HOTBAR_SIZE - 1);
          inv = inv.slice();
          [inv[slot], inv[idx]] = [inv[idx], inv[slot]];
        }
      }
      const discovered = res.result.newlyDiscovered
        ? [...learned, res.result.recipe.id]
        : learned;
      const merged = { ...cur, inventory: inv, discovered };
      saveRef.current = merged;
      setSave(merged);
      persist(merged);
      if (res.result.newlyDiscovered && account && !account.guest) {
        void postAccountRecipes([res.result.recipe.id]);
      }
      return res.result;
    },
    [account, heldSlot, lobbyBannedRecipeIds, persist],
  );

  // Take looted stacks into the save in ONE atomic transaction. Mixing per-stack
  // setInventory updaters with discoverRecipe writes in a single event would let
  // the last write clobber the others — so all inventory + discovery changes are
  // folded together here. Returns the bolt count for engine ammo re-sync.
  const takeContainerLoot = useCallback(
    (stacks: LootStack[]): { bolts: number; arrows: number } => {
      const cur = saveRef.current;
      let inv = cur.inventory;
      const learned = [...(cur.discovered ?? [])];
      let bolts = 0;
      let arrows = 0;
      for (const stack of stacks) {
        const recipeId = blueprintRecipeId(stack.id);
        if (recipeId) {
          if (!learned.includes(recipeId)) learned.push(recipeId);
          continue;
        }
        inv = addItem(inv, {
          id: stack.id,
          name: stack.name,
          emoji: stack.emoji,
          count: stack.count,
          model: stack.model,
          kind: stack.kind,
          cosmeticSlot: stack.cosmeticSlot,
        });
        if (stack.id === BOLT_ITEM_ID) bolts += stack.count;
        if (stack.id === ARROW_ITEM_ID) arrows += stack.count;
      }
      const merged = { ...cur, inventory: inv, discovered: learned };
      saveRef.current = merged;
      setSave(merged);
      persist(merged);
      const gained = learned.filter((id) => !(cur.discovered ?? []).includes(id));
      if (gained.length && account && !account.guest) {
        void postAccountRecipes(gained);
      }
      return { bolts, arrows };
    },
    [account, persist],
  );

  // Apply a (possibly shared) initial world onto a save, in place.
  const applyInitialWorld = useCallback(
    (next: GameSave, initialWorld?: WorldFile) => {
      // Opening a shared world overrides the world params + authored scene so
      // the player drops straight into the creator's world.
      if (initialWorld) {
        next.world = {
          ...next.world,
          name: initialWorld.name,
          seed: initialWorld.world.seed,
          chunkIdx: initialWorld.world.chunkIdx,
          tod: initialWorld.world.tod,
          loreSky: initialWorld.world.loreSky,
        };
        next.scene = normalizeScene(initialWorld.scene);
      }
    },
    [],
  );

  const setCurrentWorld = useCallback((world: CurrentWorld | null) => {
    writeCurrentWorld(world);
    setCurrentWorldState(world);
    if (!world?.id) {
      setLobbyBannedRecipeIds([]);
      return;
    }
    void fetchWorldBannedRecipes(world.id).then(setLobbyBannedRecipeIds);
  }, []);

  const login = useCallback(
    (username: string, guest: boolean, initialWorld?: WorldFile) => {
      // Guests always play as default Explorer (full mesh + loco + combat clips)
      if (guest) {
        setSelectedCharacterId("guest_explorer");
      }
      const acct: AccountState = {
        username,
        guest,
        saveKey: username.toLowerCase(),
        characterId: guest
          ? "guest_explorer"
          : getSelectedCharacterId() || undefined,
      };
      saveAccount(acct);
      setAccount(acct);
      setFleetCharacters([]);
      const existing = loadSaveByKey(saveIdOf(acct));
      const next = existing ?? newGameSave(username);
      next.player.name = username;
      next.scene = normalizeScene(next.scene);
      applyInitialWorld(next, initialWorld);
      saveRef.current = next;
      setSave(next);
      writeSaveByKey(saveIdOf(acct), { ...next, savedAt: Date.now() });
      setLastSavedAt(Date.now());
    },
    [applyInitialWorld],
  );

  const loginWithGrudge = useCallback(
    (session: GrudgeSession, initialWorld?: WorldFile) => {
      const { user, sessionToken } = session;
      if (sessionToken) setAuthTokenGetter(() => sessionToken);
      const displayName = user.displayName || user.username || "Player";
      const saveKey = `grudge:${user.id}`;
      const characterId = getSelectedCharacterId();
      const acct: AccountState = {
        username: displayName,
        guest: false,
        id: user.id,
        grudgeId: user.grudgeId ?? null,
        sessionToken: sessionToken ?? undefined,
        characterId,
        saveKey,
      };
      saveAccount(acct);
      setAccount(acct);

      // Prefer the Grudge-keyed save; on first login adopt any legacy save that
      // was keyed by the player's name so no progress is lost.
      // Browser save remains a device cache — Builder characters are fleet SSOT.
      let existing = loadSaveByKey(saveKey);
      if (!existing) {
        existing =
          (user.username ? loadSave(user.username) : null) ??
          loadSave(displayName);
      }
      const next = existing ?? newGameSave(displayName);
      next.player.name = displayName;
      next.scene = normalizeScene(next.scene);
      applyInitialWorld(next, initialWorld);
      saveRef.current = next;
      setSave(next);
      writeSaveByKey(saveKey, { ...next, savedAt: Date.now() });
      setLastSavedAt(Date.now());

      void fetchAccountRecipes().then((remote) => {
        const local = saveRef.current.discovered ?? [];
        const mergedIds = mergeLearned(local, remote);
        if (mergedIds.join("\0") !== local.join("\0")) {
          const stamped = { ...saveRef.current, discovered: mergedIds };
          saveRef.current = stamped;
          setSave(stamped);
          persist(stamped);
        }
        if (mergedIds.length) void postAccountRecipes(mergedIds);
      });

      // Pull Builder Postgres roster (async; does not block play)
      void fetchFleetCharacters().then(async (roster) => {
        setFleetCharacters(roster);
        let active = pickActiveCharacter(roster, characterId);
        if (active.id === "guest_explorer") {
          const minted = await ensureVoxelExplorerHero({ name: displayName });
          if (minted) {
            setFleetCharacters((prev) => {
              const rest = prev.filter((c) => c.id !== minted.id);
              return [minted, ...rest];
            });
            active = minted;
          }
        }
        if (active.id !== "guest_explorer") {
          setAccount((prev) => {
            if (!prev) return prev;
            const nextAcct = { ...prev, characterId: active.id };
            if (active.name && active.name !== "Hero") {
              nextAcct.username = active.name;
            }
            saveAccount(nextAcct);
            return nextAcct;
          });
        }
      });
    },
    [applyInitialWorld, persist],
  );

  const refreshFleetCharacters = useCallback(async () => {
    const roster = await fetchFleetCharacters();
    // Don't clobber a good in-memory roster with empty on flaky network
    if (roster.length || fleetCharacters.length === 0) {
      setFleetCharacters(roster.length ? roster : fleetCharacters);
    }
    const effective = roster.length ? roster : fleetCharacters;
    const active = pickActiveCharacter(effective, account?.characterId);
    if (active && account && active.id !== "guest_explorer") {
      const nextAcct = { ...account, characterId: active.id };
      saveAccount(nextAcct);
      setAccount(nextAcct);
    }
    return effective;
  }, [account, fleetCharacters]);

  const selectFleetCharacter = useCallback(
    (id: string | null) => {
      setSelectedCharacterId(id);
      setAccount((prev) => {
        if (!prev) return prev;
        const ch = id ? fleetCharacters.find((c) => c.id === id) : null;
        const nextAcct: AccountState = {
          ...prev,
          characterId: id,
          // Keep guest display name when selecting Explorer; use hero name otherwise
          username:
            ch?.name && ch.name !== "Hero"
              ? ch.name
              : id === "guest_explorer"
                ? prev.username || "Explorer"
                : prev.username,
        };
        saveAccount(nextAcct);
        return nextAcct;
      });
    },
    [fleetCharacters],
  );

  const logout = useCallback(() => {
    if (account) {
      writeSaveByKey(saveIdOf(account), {
        ...saveRef.current,
        savedAt: Date.now(),
      });
      if (account.sessionToken) void grudgeLogout(account.sessionToken);
    }
    clearGrudgeSession();
    clearAccount();
    writeCurrentWorld(null);
    setCurrentWorldState(null);
    setFleetCharacters([]);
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

  const professions = useMemo(
    () => normalizeProfessions(save.professions),
    [save.professions],
  );

  const setProfessions = useCallback((next: ProfessionBag) => {
    setSave((s) => ({ ...s, professions: next }));
  }, []);

  const setHarvestWorldSnapshot = useCallback(
    (snap: HarvestWorldSnapshot | null) => {
      setSave((s) => ({
        ...s,
        harvestWorld: snap ?? undefined,
      }));
    },
    [],
  );

  /** Codex / Creator grant path — content SSOT create → assign. */
  const grantContent = useCallback((id: string, count = 1): InventoryItem | null => {
    const template = createInventoryItem(id, count);
    if (!template) return null;
    // Use saveRef so callers get a synchronous return value (setState is async).
    const { inventory, item, ok } = assignItemToInventory(
      saveRef.current.inventory,
      id,
      count,
    );
    if (!ok || !item) return null;
    const merged = { ...saveRef.current, inventory };
    saveRef.current = merged;
    setSave(merged);
    return item;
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
        writeSaveByKey(saveIdOf(account), stamped);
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
        writeSaveByKey(saveIdOf(account), stamped);
        setLastSavedAt(stamped.savedAt);
      }
    },
    [account],
  );

  const acceptQuest = useCallback((quest: QuestEntry) => {
    setSave((s) => {
      const i = s.quests.findIndex((q) => q.id === quest.id);
      if (i < 0) return { ...s, quests: [...s.quests, quest] };
      // Merge progress (session goals re-accept with updated counters)
      const prev = s.quests[i]!;
      if (prev.completed) return s;
      const progress = Math.max(prev.progress ?? 0, quest.progress ?? 0);
      const goal = quest.goal ?? prev.goal ?? 1;
      const completed = quest.completed || progress >= goal;
      if (
        progress === (prev.progress ?? 0) &&
        completed === prev.completed &&
        prev.title === quest.title
      ) {
        return s;
      }
      const next = [...s.quests];
      next[i] = {
        ...prev,
        ...quest,
        progress,
        goal,
        completed,
        accepted: true,
      };
      return {
        ...s,
        quests: next,
        player: completed && !prev.completed
          ? { ...s.player, xp: s.player.xp + 40 }
          : s.player,
      };
    });
  }, []);

  const completeQuest = useCallback((questId: string) => {
    setSave((s) => ({
      ...s,
      quests: s.quests.map((q) => (q.id === questId ? { ...q, completed: true } : q)),
      player: { ...s.player, xp: s.player.xp + 50 },
    }));
  }, []);

  // Custom-mission progress: fold quest progress, completion flags, reward XP
  // and reward items into ONE functional save update. Callers (e.g. mining
  // loot) may have just queued their own functional setInventory in the same
  // event, so this MUST be a functional updater too — a ref-based object write
  // here would clobber those still-pending updates (save-transactions rule).
  // Updates carry DELTAS accumulated against the live save state `s`, so
  // several events queued in one render cycle each land their increment, and
  // rewards grant exactly once (on the not-completed → completed transition).
  const applyMissionUpdates = useCallback((updates: MissionUpdate[]) => {
    if (!updates.length) return;
    setSave((s) => {
      let inv = s.inventory;
      let xp = s.player.xp;
      let changed = false;
      const quests = s.quests.map((q) => {
        const u = updates.find((x) => x.questId === q.id);
        if (!u || q.completed) return q;
        const progress = Math.min(u.goal, (q.progress ?? 0) + u.delta);
        if (progress === (q.progress ?? 0)) return q;
        changed = true;
        const completed = progress >= u.goal;
        if (completed) {
          xp += u.mission.rewardXp;
          for (const item of u.mission.rewardItems) {
            inv = addItem(inv, {
              id: item.id,
              name: item.name,
              emoji: item.emoji,
              count: item.count,
              model: item.model,
            });
          }
        }
        return { ...q, progress, goal: u.goal, completed };
      });
      if (!changed) return s;
      return { ...s, quests, inventory: inv, player: { ...s.player, xp } };
    });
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

  // Attach the Grudge session token as a bearer on all API calls so the server
  // can identify the player. Cleared when there's no authenticated session.
  useEffect(() => {
    const token = account?.sessionToken ?? null;
    setAuthTokenGetter(token ? () => token : null);
    return () => setAuthTokenGetter(null);
  }, [account?.sessionToken]);

  // Stay logged in + consume SSO return from id.grudge-studio.com.
  // MUST run at provider level: ID puts sso_token in the URL hash which can
  // hijack the hash router so the Login page never mounts.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { consumeRedirectHandoff } = await import("@/lib/grudgeAuth");
        // URL handoff first (wallet / email / discord / puter all return here)
        const fromUrl = await consumeRedirectHandoff();
        if (cancelled) return;
        if (fromUrl?.sessionToken) {
          setAuthTokenGetter(() => fromUrl.sessionToken);
          loginWithGrudge(fromUrl);
          return;
        }
      } catch (err) {
        console.warn("[useGame] SSO handoff failed", err);
      }
      if (cancelled) return;
      if (account?.sessionToken) return;
      const session = loadGrudgeSession();
      // Accept residual fleet JWT even when profile was "pending"
      if (!session?.sessionToken) return;
      if (session.user.id === "pending") {
        // Re-run profile hydrate from stored Bearer (don't discard login)
        try {
          const { initGrudgeAuth } = await import("@/lib/grudgeAuth");
          const hydrated = await initGrudgeAuth();
          if (!cancelled && hydrated?.sessionToken) {
            loginWithGrudge(hydrated);
            return;
          }
        } catch {
          /* keep going with residual */
        }
      }
      if (!cancelled) loginWithGrudge(session);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- boot once
  }, []);

  // When already logged in on mount, hydrate Builder character roster once.
  useEffect(() => {
    if (!account?.sessionToken) return;
    if (fleetCharacters.length) return;
    void refreshFleetCharacters();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- boot roster once per session token
  }, [account?.sessionToken]);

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
      keybindings,
      setBinding,
      setBindings,
      resetBindings,
      equipment,
      totalDefense: totalDefenseVal,
      equipArmor,
      unequipArmor,
      cosmetics,
      equipCosmetic,
      unequipCosmetic,
      craftItem,
      discovered: save.discovered ?? [],
      bannedRecipeIds: [
        ...bannedRecipeIdsFromScene(save.scene),
        ...lobbyBannedRecipeIds,
      ],
      discoverRecipe,
      craftGrid,
      takeContainerLoot,
      currentWorld,
      setCurrentWorld,
      login,
      loginWithGrudge,
      logout,
      fleetCharacters,
      refreshFleetCharacters,
      selectFleetCharacter,
      setPlayer,
      setWorld,
      setInventory,
      setScene,
      flushScene,
      flushWorld,
      acceptQuest,
      completeQuest,
      applyMissionUpdates,
      saveGame,
      grantContent,
      professions,
      setProfessions,
      setHarvestWorldSnapshot,
    }),
    [account, save, lastSavedAt, currentWorld, setCurrentWorld, lobbyBannedRecipeIds, heldSlot, crosshair, setCrosshair, keybindings, setBinding, setBindings, resetBindings, equipment, totalDefenseVal, equipArmor, unequipArmor, cosmetics, equipCosmetic, unequipCosmetic, craftItem, discoverRecipe, craftGrid, takeContainerLoot, login, loginWithGrudge, logout, fleetCharacters, refreshFleetCharacters, selectFleetCharacter, setPlayer, setWorld, setInventory, setScene, flushScene, flushWorld, acceptQuest, completeQuest, applyMissionUpdates, saveGame, grantContent, professions, setProfessions, setHarvestWorldSnapshot],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used within GameProvider");
  return ctx;
}
