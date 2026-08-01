import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { ensurePuterScript, getPuter, type PuterUser } from "./puter";

interface PuterState {
  /**
   * Whether the user has opted in to the Puter backup AI. The third-party
   * SDK script is only injected when this is true.
   */
  enabled: boolean;
  /** Opt in/out of the backup AI. Persisted in localStorage. */
  setEnabled: (on: boolean) => void;
  /** True once the SDK probe has settled (loaded OR gave up after timeout). */
  ready: boolean;
  /** Whether the backup AI can actually be used (opted in AND SDK present). */
  available: boolean;
  signedIn: boolean;
  user: PuterUser | null;
  /** Opens the Puter login popup; resolves to the resulting signed-in state. */
  signIn: () => Promise<boolean>;
  signOut: () => void;
}

const PuterCtx = createContext<PuterState | null>(null);

// Versioned opt-in flag. Default is OFF everywhere (dev and production): the
// backup AI loads a third-party script and is "User Pays", so it must be an
// explicit choice.
const ENABLED_KEY = "voxelforge.puter.enabled.v1";

function loadEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

export function PuterProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState<boolean>(loadEnabled);
  // `ready` = probe settled; `available` = SDK actually loaded. Splitting them
  // lets the UI show a terminal "unavailable" state if the third-party script is
  // blocked/unreachable instead of spinning "Loading…" forever.
  const [ready, setReady] = useState(false);
  const [available, setAvailable] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [user, setUser] = useState<PuterUser | null>(null);

  // When enabled, inject the SDK script and poll briefly until window.puter
  // appears, then read the initial auth state. When disabled, settle
  // immediately into ready/unavailable — the primary AI path never waits.
  useEffect(() => {
    if (!enabled) {
      setReady(true);
      setAvailable(false);
      setSignedIn(false);
      setUser(null);
      return;
    }

    let active = true;
    setReady(false);
    ensurePuterScript();

    const sync = (): boolean => {
      const p = getPuter();
      if (!p) return false;
      if (!active) return true;
      setAvailable(true);
      setReady(true);
      let isIn = false;
      try {
        isIn = p.auth.isSignedIn();
      } catch {
        isIn = false;
      }
      setSignedIn(isIn);
      if (isIn) {
        p.auth
          .getUser()
          .then((u) => {
            if (active) setUser(u);
          })
          .catch(() => {});
      }
      return true;
    };

    if (sync()) return;
    const id = window.setInterval(() => {
      if (sync()) window.clearInterval(id);
    }, 400);
    const stop = window.setTimeout(() => {
      window.clearInterval(id);
      // Script never appeared — settle into a terminal "unavailable" state.
      if (active) setReady(true);
    }, 15000);
    return () => {
      active = false;
      window.clearInterval(id);
      window.clearTimeout(stop);
    };
  }, [enabled]);

  const setEnabled = useCallback((on: boolean) => {
    setEnabledState(on);
    try {
      if (on) localStorage.setItem(ENABLED_KEY, "1");
      else localStorage.removeItem(ENABLED_KEY);
    } catch {
      /* opt-in still applies for this session */
    }
  }, []);

  const signIn = useCallback(async (): Promise<boolean> => {
    const p = getPuter();
    if (!p) return false;
    try {
      await p.auth.signIn();
      let isIn = false;
      try {
        isIn = p.auth.isSignedIn();
      } catch {
        isIn = false;
      }
      setSignedIn(isIn);
      if (isIn) {
        try {
          setUser(await p.auth.getUser());
        } catch {
          /* non-fatal */
        }
      }
      return isIn;
    } catch {
      return false;
    }
  }, []);

  const signOut = useCallback(() => {
    const p = getPuter();
    try {
      p?.auth.signOut();
    } catch {
      /* ignore */
    }
    setSignedIn(false);
    setUser(null);
  }, []);

  return (
    <PuterCtx.Provider
      value={{
        enabled,
        setEnabled,
        ready,
        available,
        signedIn,
        user,
        signIn,
        signOut,
      }}
    >
      {children}
    </PuterCtx.Provider>
  );
}

export function usePuter(): PuterState {
  const v = useContext(PuterCtx);
  if (!v) throw new Error("usePuter must be used within a PuterProvider");
  return v;
}
