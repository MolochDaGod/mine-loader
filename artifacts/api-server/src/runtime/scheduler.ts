/**
 * Lightweight recurring-task scheduler for ongoing background jobs (cleanup,
 * periodic maintenance). Each task has an overlap guard (a slow run never
 * stacks on the next tick), error isolation (a throw is logged, not fatal), and
 * a managed lifecycle so shutdown can stop everything cleanly.
 *
 * The world server keeps its own tuned flush/heartbeat/sweep intervals; this is
 * for NEW periodic work (e.g. pruning finished jobs) registered at boot.
 */
import { logger } from "../lib/logger";

interface Task {
  name: string;
  timer: ReturnType<typeof setInterval>;
  running: boolean;
}

const tasks = new Map<string, Task>();

/** Register a recurring task. No-op if a task with this name already exists. */
export function schedule(
  name: string,
  intervalMs: number,
  fn: () => void | Promise<void>,
): void {
  if (tasks.has(name)) return;

  const tick = async (): Promise<void> => {
    const task = tasks.get(name);
    if (!task || task.running) return; // overlap guard
    task.running = true;
    try {
      await fn();
    } catch (err) {
      logger.error({ err, task: name }, "Scheduled task failed");
    } finally {
      task.running = false;
    }
  };

  const timer = setInterval(() => void tick(), intervalMs);
  // Don't let a periodic timer keep the process alive on its own.
  if (typeof timer.unref === "function") timer.unref();
  tasks.set(name, { name, timer, running: false });
}

/** Stop one task. */
export function stopSchedule(name: string): void {
  const task = tasks.get(name);
  if (task) {
    clearInterval(task.timer);
    tasks.delete(name);
  }
}

/** Stop every scheduled task (used on shutdown). */
export function stopAllSchedules(): void {
  for (const task of tasks.values()) clearInterval(task.timer);
  tasks.clear();
}

/** Names of currently-scheduled tasks (for tests/metrics). */
export function scheduledTasks(): string[] {
  return [...tasks.keys()];
}
