// ---------------------------------------------------------------------------
// playerProfile — the lightweight device-local player identity. No password,
// no server account: a display name saved in localStorage that follows the
// player into every multiplayer session (and can be filled from a Grudge ID /
// Puter sign-in). Kept framework-free so both React UI and net code can use it.
// ---------------------------------------------------------------------------

const KEY = "voxelforge.profile.v1";

export interface PlayerProfile {
  /** Display name shown on nametags and rosters. Empty = not chosen yet. */
  name: string;
}

/** Trim, strip control chars, and cap the name to what nametags can render. */
export function sanitizePlayerName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 24);
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { name: "" };
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && typeof (parsed as { name?: unknown }).name === "string") {
      return { name: sanitizePlayerName((parsed as { name: string }).name) };
    }
  } catch {
    /* corrupt or blocked storage — fall through to empty profile */
  }
  return { name: "" };
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ name: sanitizePlayerName(profile.name) }));
  } catch {
    /* private mode / quota — the name just won't persist */
  }
}
