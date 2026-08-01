// ---------------------------------------------------------------------------
// Intro tips — first-run contextual hints shown as dismissible toasts.
// ---------------------------------------------------------------------------
// Each tip fires once, at the moment it becomes relevant (entering the world,
// first block placed, entering play mode, walking near an NPC, ...). Seen
// state persists in localStorage so returning players never see them again;
// the lobby settings panel can reset or disable them entirely.
// ---------------------------------------------------------------------------

export type TipId = "welcome" | "build" | "play" | "inventory" | "npc";

export interface TipDef {
  id: TipId;
  title: string;
  body: string;
}

export const INTRO_TIPS: Record<TipId, TipDef> = {
  welcome: {
    id: "welcome",
    // TipToasts swaps this title for `Welcome to ${worldName}` at render time.
    title: "Welcome to your world",
    body: "Drag to orbit the camera, scroll to zoom. Left-click places a block — pick tools and colors in the left panel.",
  },
  build: {
    id: "build",
    title: "You shaped the world",
    body: "Try Mine, Paint, Fill and Box in the Tools panel. Shift+drag sweeps a whole box of blocks at once.",
  },
  play: {
    id: "play",
    title: "Play mode",
    body: "WASD to move, Space to jump, click to shoot. Press V to change view and Esc to free the mouse.",
  },
  inventory: {
    id: "inventory",
    title: "Your pack",
    body: "Press I to open your inventory. Mined blocks drop materials you can craft with.",
  },
  npc: {
    id: "npc",
    title: "Someone to talk to",
    body: "Press E to chat with villagers — they reply in-character and can offer quests.",
  },
};

const STORAGE_KEY = "voxelforge.tips.v1";

export interface TipStore {
  seen: TipId[];
  enabled: boolean;
}

export function loadTipStore(): TipStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TipStore>;
      return {
        seen: Array.isArray(parsed.seen)
          ? parsed.seen.filter((id): id is TipId => id in INTRO_TIPS)
          : [],
        enabled: parsed.enabled !== false,
      };
    }
  } catch {
    /* corrupt storage — fall through to defaults */
  }
  return { seen: [], enabled: true };
}

export function saveTipStore(store: TipStore) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* storage quota — tips just reappear next session */
  }
}
