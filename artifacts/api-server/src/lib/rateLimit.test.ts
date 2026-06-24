import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createRateLimiter } from "./rateLimit";

describe("createRateLimiter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows up to `limit` calls, then blocks within the window", () => {
    const limited = createRateLimiter(3, 60_000);
    expect(limited("ip")).toBe(false); // 1
    expect(limited("ip")).toBe(false); // 2
    expect(limited("ip")).toBe(false); // 3
    expect(limited("ip")).toBe(true); // 4 -> over
    expect(limited("ip")).toBe(true); // stays blocked
  });

  it("tracks each key independently", () => {
    const limited = createRateLimiter(1, 60_000);
    expect(limited("a")).toBe(false);
    expect(limited("a")).toBe(true);
    // A different key has its own fresh budget.
    expect(limited("b")).toBe(false);
  });

  it("resets the budget after the window elapses", () => {
    const limited = createRateLimiter(1, 60_000);
    expect(limited("ip")).toBe(false);
    expect(limited("ip")).toBe(true);
    vi.advanceTimersByTime(60_001);
    expect(limited("ip")).toBe(false); // window rolled over
  });

  it("instances are isolated from each other", () => {
    const a = createRateLimiter(1, 60_000);
    const b = createRateLimiter(1, 60_000);
    expect(a("ip")).toBe(false);
    expect(a("ip")).toBe(true);
    // Same key, different limiter instance -> unaffected.
    expect(b("ip")).toBe(false);
  });
});
