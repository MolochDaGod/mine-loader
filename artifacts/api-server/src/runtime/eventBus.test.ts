import { describe, it, expect, vi } from "vitest";
import { bus } from "./eventBus";

describe("eventBus", () => {
  it("delivers a typed event to a matching listener", () => {
    const seen: number[] = [];
    const off = bus.on("server.ready", (p) => seen.push(p.port));
    bus.emit("server.ready", { port: 1234 });
    expect(seen).toEqual([1234]);
    off();
  });

  it("unsubscribe stops further delivery", () => {
    const fn = vi.fn();
    const off = bus.on("ai.chat.completed", fn);
    bus.emit("ai.chat.completed", { npcId: "a", durationMs: 1 });
    off();
    bus.emit("ai.chat.completed", { npcId: "b", durationMs: 2 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("once delivers a single time", () => {
    const fn = vi.fn();
    bus.once("job.enqueued", fn);
    bus.emit("job.enqueued", { id: "1", type: "t" });
    bus.emit("job.enqueued", { id: "2", type: "t" });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("onAny receives every event with its name", () => {
    const names: string[] = [];
    const off = bus.onAny((name) => names.push(name));
    bus.emit("server.ready", { port: 1 });
    bus.emit("job.completed", { id: "1", type: "t", durationMs: 5 });
    off();
    expect(names).toContain("server.ready");
    expect(names).toContain("job.completed");
  });
});
