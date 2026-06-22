import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  schedule,
  stopSchedule,
  stopAllSchedules,
  scheduledTasks,
} from "./scheduler";

describe("scheduler", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    stopAllSchedules();
  });
  afterEach(() => {
    stopAllSchedules();
    vi.useRealTimers();
  });

  it("runs a task on each interval tick", async () => {
    const fn = vi.fn();
    schedule("tick", 100, fn);
    await vi.advanceTimersByTimeAsync(350);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("ignores a duplicate name", () => {
    schedule("dup", 100, vi.fn());
    schedule("dup", 100, vi.fn());
    expect(scheduledTasks().filter((n) => n === "dup")).toHaveLength(1);
  });

  it("guards against overlapping runs", async () => {
    let active = 0;
    let maxActive = 0;
    schedule("overlap", 50, async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 200));
      active -= 1;
    });
    await vi.advanceTimersByTimeAsync(220);
    expect(maxActive).toBe(1);
  });

  it("stopSchedule halts a task", async () => {
    const fn = vi.fn();
    schedule("stoppable", 100, fn);
    stopSchedule("stoppable");
    await vi.advanceTimersByTimeAsync(300);
    expect(fn).not.toHaveBeenCalled();
    expect(scheduledTasks()).not.toContain("stoppable");
  });
});
