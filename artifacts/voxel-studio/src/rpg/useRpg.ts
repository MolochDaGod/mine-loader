import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameUiApi } from "@/game-ui/useGameUi";
import type { RpgEvent } from "@/engine/rpg/events";
import { QUESTS, ROOT_QUESTS, getQuest, killXp, xpForNext, type QuestDef } from "./quests";

// ---------------------------------------------------------------------------
// useRpg — the React PROGRESSION layer for RPG mode.
// ---------------------------------------------------------------------------
// Owns quests (offer/accept/track/complete), XP and level. It is fed by the
// engine's RpgEvent stream (start/end/kill/pickup) and applies all rewards +
// loot pickups through the SHARED game-ui state via applyOps — there is no
// parallel inventory/stat system. Level is mirrored into GameUiState.level
// (which deriveStats turns into attack/defense/health bonuses) and XP into a
// game-ui resource bar so the HUD shows progression. Everything is bounded.
// ---------------------------------------------------------------------------

export type QuestStatus = "locked" | "available" | "active" | "complete";

export interface QuestView {
  def: QuestDef;
  status: QuestStatus;
  progress: number;
}

export interface RpgLogEntry {
  id: number;
  text: string;
}

const XP_KEY = "xp";
const MAX_LOG = 8;

interface RpgInternal {
  /** Static quest chain + any AI-authored runtime missions appended after. */
  defs: QuestDef[];
  status: Record<string, QuestStatus>;
  progress: Record<string, number>;
  level: number;
  xp: number;
  /** Cumulative objective events this run, keyed "kind:target" — lets quests
   *  accepted late grant retroactive credit (no soft-locks when the player
   *  kills the raiders or cracks the cache before taking the quest). */
  counters: Record<string, number>;
}

/** Cap on AI-authored runtime missions per run (bounded like every AI input). */
const MAX_AI_QUESTS = 12;

function freshState(): RpgInternal {
  // Only root quests start offerable; the rest unlock as their parent completes.
  const status: Record<string, QuestStatus> = {};
  for (const q of QUESTS) {
    status[q.id] = ROOT_QUESTS.includes(q.id) ? "available" : "locked";
  }
  return { defs: [...QUESTS], status, progress: {}, level: 1, xp: 0, counters: {} };
}

export interface UseRpg {
  active: boolean;
  level: number;
  xp: number;
  xpForNext: number;
  quests: QuestView[];
  log: RpgLogEntry[];
  /** Engine RpgEvent sink. */
  onEvent: (ev: RpgEvent) => void;
  /** Called by NpcChat when the player talks to an NPC. */
  onTalk: (npcId: string) => void;
  /** Called after a successful craft so crafting-tutorial quests advance. */
  onCraft: (recipeId: string) => void;
  /** The quest a given NPC can currently offer (available & not yet accepted), if any. */
  offeredQuestFor: (npcId: string) => QuestDef | null;
  acceptQuest: (id: string) => void;
  /** Register an AI-authored runtime mission; starts active immediately.
   *  Returns false when the cap is hit or the id already exists. */
  addQuest: (def: QuestDef) => boolean;
}

export function useRpg(gameUi: GameUiApi): UseRpg {
  const [active, setActive] = useState(false);
  const [tick, setTick] = useState(0); // bump to re-render on internal mutation
  const ref = useRef<RpgInternal>(freshState());
  // Mirror of `active` readable from stable callbacks (engine sinks + the
  // crafting hook fire outside React's render flow).
  const activeRef = useRef(false);
  const [log, setLog] = useState<RpgLogEntry[]>([]);
  const logId = useRef(0);

  // The game-ui api identity changes per render; keep a stable ref so callbacks
  // below (used as engine sinks) don't need to be recreated every frame.
  const uiRef = useRef(gameUi);
  uiRef.current = gameUi;
  const applyRef = useRef(gameUi.applyOps);
  applyRef.current = gameUi.applyOps;

  const bump = useCallback(() => setTick((t) => (t + 1) % 1_000_000), []);

  const pushLog = useCallback((text: string) => {
    setLog((l) => [{ id: logId.current++, text }, ...l].slice(0, MAX_LOG));
  }, []);

  const mirrorXp = useCallback((lvl: number, xp: number) => {
    applyRef.current([
      { op: "setResource", key: XP_KEY, value: xp, max: xpForNext(lvl) },
    ]);
  }, []);

  const grantXp = useCallback(
    (amount: number) => {
      const s = ref.current;
      s.xp += Math.max(0, Math.floor(amount));
      let leveled = false;
      while (s.xp >= xpForNext(s.level) && s.level < 999) {
        s.xp -= xpForNext(s.level);
        s.level += 1;
        leveled = true;
      }
      if (leveled) {
        applyRef.current([{ op: "setLevel", value: s.level }]);
        pushLog(`Level up — now level ${s.level}.`);
      }
      mirrorXp(s.level, s.xp);
    },
    [mirrorXp, pushLog],
  );

  const grantReward = useCallback(
    (q: QuestDef) => {
      if (q.reward.items) {
        applyRef.current(
          q.reward.items.map((it) => ({ op: "giveItem", id: it.itemId, qty: it.qty })),
        );
      }
      grantXp(q.reward.xp);
    },
    [grantXp],
  );

  const completeQuest = useCallback(
    (q: QuestDef) => {
      const s = ref.current;
      s.status[q.id] = "complete";
      grantReward(q);
      pushLog(`Quest complete: ${q.title}.`);
      if (q.next && s.status[q.next] === "locked") {
        s.status[q.next] = "available";
        const nq = getQuest(q.next);
        if (nq) pushLog(`New quest available: ${nq.title}.`);
      }
      bump();
    },
    [grantReward, pushLog, bump],
  );

  /** Advance every active quest whose objective matches (kind, target). A ""
   *  quest target is a wildcard (used by chest objectives: any chest counts).
   *  Only counts during an RPG run — crafting in other modes never advances
   *  quests — and also accrues a run counter for retroactive credit. */
  const advanceObjective = useCallback(
    (kind: QuestDef["objective"]["kind"], target: string) => {
      if (!activeRef.current) return;
      const s = ref.current;
      const key = `${kind}:${target}`;
      s.counters[key] = (s.counters[key] ?? 0) + 1;
      for (const q of s.defs) {
        if (s.status[q.id] !== "active") continue;
        if (q.objective.kind !== kind) continue;
        if (q.objective.target !== "" && q.objective.target !== target) continue;
        const next = (s.progress[q.id] ?? 0) + 1;
        s.progress[q.id] = next;
        if (next >= q.objective.count) completeQuest(q);
      }
      bump();
    },
    [completeQuest, bump],
  );

  const advanceKills = useCallback(
    (kind: string) => advanceObjective("kill", kind),
    [advanceObjective],
  );

  const onCraft = useCallback(
    (recipeId: string) => advanceObjective("craft", recipeId),
    [advanceObjective],
  );

  const onTalk = useCallback(
    (npcId: string) => {
      const s = ref.current;
      let changed = false;
      for (const q of s.defs) {
        if (s.status[q.id] !== "active") continue;
        if (q.objective.kind === "talk" && q.objective.target === npcId) {
          s.progress[q.id] = q.objective.count;
          completeQuest(q);
          changed = true;
        }
      }
      if (changed) bump();
    },
    [completeQuest, bump],
  );

  const beginRun = useCallback(() => {
    ref.current = freshState();
    setLog([]);
    // RPG rewards/loot are granted with giveItem, which only succeeds for items
    // already defined in the shared state. Switch to the RPG preset on entry so
    // its item schema (gold/potions/gear) + paper-doll slots exist — unless the
    // user already has the RPG genre loaded (preserve any customizations).
    if (uiRef.current.state.genre !== "rpg") uiRef.current.setGenre("rpg");
    // Seed the XP bar + level into the shared game-ui state.
    applyRef.current([
      { op: "setLevel", value: 1 },
      { op: "addResource", key: XP_KEY, label: "XP", value: 0, max: xpForNext(1), color: "#b06bf0" },
    ]);
    setActive(true);
    activeRef.current = true;
    bump();
  }, [bump]);

  const endRun = useCallback(() => {
    setActive(false);
    activeRef.current = false;
  }, []);

  const onEvent = useCallback(
    (ev: RpgEvent) => {
      switch (ev.type) {
        case "start":
          beginRun();
          break;
        case "end":
          endRun();
          break;
        case "kill":
          // Every defeat grants baseline XP; quest objectives advance on top.
          grantXp(killXp(ev.kind));
          advanceKills(ev.kind);
          break;
        case "pickup":
          // The engine detected a walk-over pickup; grant it into the shared
          // inventory here (engine never touches game-ui state).
          applyRef.current([{ op: "giveItem", id: ev.itemId, qty: ev.qty }]);
          break;
        case "chest":
          // A chest was opened in the world; advance any chest objectives.
          advanceObjective("chest", "");
          break;
      }
    },
    [beginRun, endRun, advanceKills, advanceObjective, grantXp],
  );

  const acceptQuest = useCallback(
    (id: string) => {
      const s = ref.current;
      if (s.status[id] !== "available") return;
      s.status[id] = "active";
      const q = s.defs.find((d) => d.id === id);
      // Retroactive credit: work already done this run (kills, opened chests,
      // crafts) counts toward the fresh objective so late accepts can't
      // soft-lock a quest whose targets were consumed early.
      const done = q
        ? Math.min(
            s.counters[`${q.objective.kind}:${q.objective.target}`] ?? 0,
            q.objective.count,
          )
        : 0;
      s.progress[id] = done;
      if (q) pushLog(`Quest accepted: ${q.title}.`);
      if (q && done >= q.objective.count) completeQuest(q);
      bump();
    },
    [pushLog, bump, completeQuest],
  );

  const offeredQuestFor = useCallback((npcId: string): QuestDef | null => {
    const s = ref.current;
    for (const q of s.defs) {
      if (q.giver === npcId && s.status[q.id] === "available") return q;
    }
    return null;
  }, []);

  const addQuest = useCallback(
    (def: QuestDef): boolean => {
      const s = ref.current;
      if (s.defs.some((q) => q.id === def.id)) return false;
      if (s.defs.length - QUESTS.length >= MAX_AI_QUESTS) return false;
      s.defs.push(def);
      // AI missions skip the offer step: they are briefed in chat and go
      // straight to the active quest log.
      s.status[def.id] = "active";
      s.progress[def.id] = 0;
      pushLog(`New mission: ${def.title}.`);
      bump();
      return true;
    },
    [pushLog, bump],
  );

  const quests = useMemo<QuestView[]>(() => {
    void tick;
    const s = ref.current;
    return s.defs
      .filter((q) => s.status[q.id] === "active" || s.status[q.id] === "complete")
      .map((q) => ({ def: q, status: s.status[q.id], progress: s.progress[q.id] ?? 0 }));
  }, [tick]);

  // Defensive: if the component unmounts mid-run, stop treating RPG as active.
  useEffect(() => () => setActive(false), []);

  return {
    active,
    level: ref.current.level,
    xp: ref.current.xp,
    xpForNext: xpForNext(ref.current.level),
    quests,
    log,
    onEvent,
    onTalk,
    onCraft,
    offeredQuestFor,
    acceptQuest,
    addQuest,
  };
}
