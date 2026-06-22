/**
 * Observability sink for the event bus: counts every event (exposed via the
 * /metrics endpoint) and emits a debug log line per event. Install once at boot.
 */
import { bus, type AppEventName } from "./eventBus";
import { logger } from "../lib/logger";

const counts = new Map<AppEventName, number>();
let installed = false;

/** Subscribe the logger/counter to the bus. Idempotent. */
export function installEventLog(): void {
  if (installed) return;
  installed = true;
  bus.onAny((name, payload) => {
    counts.set(name, (counts.get(name) ?? 0) + 1);
    logger.debug({ event: name, payload }, "bus event");
  });
}

/** Snapshot of per-event-type counts since boot (for /metrics). */
export function eventCounts(): Record<string, number> {
  return Object.fromEntries(counts);
}
