import { useCallback, useEffect, useRef, useState } from "react";

import {
  INTRO_TIPS,
  loadTipStore,
  saveTipStore,
  type TipDef,
  type TipId,
} from "./introTips";

/** A tip auto-dismisses (and is marked seen) after this long on screen. */
const AUTO_DISMISS_MS = 14_000;

export interface IntroTips {
  /** The tip currently on screen, or null. */
  active: TipDef | null;
  /** Fire a tip trigger — shows it if enabled, unseen and not already queued. */
  trigger: (id: TipId) => void;
  /** Dismiss the active tip (marks it seen) and advance the queue. */
  dismiss: () => void;
  enabled: boolean;
  setEnabled: (on: boolean) => void;
  /** Clear all seen state so tips show again. */
  reset: () => void;
}

export function useIntroTips(): IntroTips {
  const storeRef = useRef(loadTipStore());
  const [enabled, setEnabledState] = useState(storeRef.current.enabled);
  const [active, setActive] = useState<TipDef | null>(null);
  const queueRef = useRef<TipId[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const showNext = useCallback(() => {
    clearTimeout(timerRef.current);
    const next = queueRef.current.shift() ?? null;
    setActive(next ? INTRO_TIPS[next] : null);
  }, []);

  const dismiss = useCallback(() => {
    setActive((cur) => {
      if (cur && !storeRef.current.seen.includes(cur.id)) {
        storeRef.current.seen.push(cur.id);
        saveTipStore(storeRef.current);
      }
      return cur;
    });
    showNext();
  }, [showNext]);

  // Auto-dismiss after a while so an ignored toast never lingers forever.
  useEffect(() => {
    if (!active) return;
    timerRef.current = setTimeout(dismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(timerRef.current);
  }, [active, dismiss]);

  const trigger = useCallback(
    (id: TipId) => {
      const store = storeRef.current;
      if (!store.enabled || store.seen.includes(id)) return;
      if (queueRef.current.includes(id)) return;
      setActive((cur) => {
        if (cur?.id === id) return cur;
        if (cur) {
          queueRef.current.push(id);
          return cur;
        }
        return INTRO_TIPS[id];
      });
    },
    [],
  );

  const setEnabled = useCallback((on: boolean) => {
    storeRef.current.enabled = on;
    saveTipStore(storeRef.current);
    setEnabledState(on);
    if (!on) {
      queueRef.current = [];
      clearTimeout(timerRef.current);
      setActive(null);
    }
  }, []);

  const reset = useCallback(() => {
    storeRef.current = { seen: [], enabled: true };
    saveTipStore(storeRef.current);
    setEnabledState(true);
  }, []);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return { active, trigger, dismiss, enabled, setEnabled, reset };
}
