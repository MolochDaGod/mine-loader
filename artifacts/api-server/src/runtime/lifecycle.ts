/**
 * Centralised graceful-shutdown coordination.
 *
 * Subsystems register an ordered shutdown hook (world flush, job drain,
 * scheduler stop, http close); a single SIGTERM/SIGINT handler runs them in
 * registration order, isolating failures, then exits. This replaces ad-hoc
 * per-module signal handlers so shutdown order is explicit and the process
 * actually exits on a Reserved-VM redeploy.
 */
import { bus } from "./eventBus";
import { logger } from "../lib/logger";

type ShutdownHook = () => void | Promise<void>;

interface Hook {
  name: string;
  fn: ShutdownHook;
}

const hooks: Hook[] = [];
let installed = false;
let shuttingDown = false;

/** Register a shutdown hook. Hooks run in registration order on shutdown. */
export function onShutdown(name: string, fn: ShutdownHook): void {
  hooks.push({ name, fn });
}

/** Run all hooks in order, isolating per-hook failures. */
async function runHooks(): Promise<void> {
  for (const hook of hooks) {
    try {
      await hook.fn();
    } catch (err) {
      logger.error({ err, hook: hook.name }, "Shutdown hook failed");
    }
  }
}

/** Install the single SIGTERM/SIGINT handler. Idempotent. */
export function installSignalHandlers(): void {
  if (installed) return;
  installed = true;
  const run = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "Received shutdown signal, draining");
    bus.emit("server.shutdown", { signal });
    void runHooks().finally(() => process.exit(0));
  };
  process.once("SIGTERM", () => run("SIGTERM"));
  process.once("SIGINT", () => run("SIGINT"));
}

/** Test-only: invoke the registered hooks without sending a signal. */
export async function _runShutdownHooks(): Promise<void> {
  return runHooks();
}
