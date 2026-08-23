import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import timeRouter from "./time";
import { GAME_CLOCK, getGameClockSnapshot } from "../lib/gameClock";

function makeApp() {
  const app = express();
  app.use("/api", timeRouter);
  return app;
}

describe("GET /api/time", () => {
  it("returns fleet clock snapshot", async () => {
    const res = await request(makeApp()).get("/api/time");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.source).toBe("gameClock");
    expect(res.body.timeOfDay).toBeGreaterThanOrEqual(0);
    expect(res.body.timeOfDay).toBeLessThan(1);
    expect(GAME_CLOCK.dayNames).toContain(res.body.dayName);
    expect(res.body.locomotion.walkMps).toBe(1.8);
    expect(res.body.locomotion.sprintMps).toBe(4.8);
  });

  it("is deterministic for a fixed wall ms", () => {
    const a = getGameClockSnapshot(GAME_CLOCK.epochMs);
    const b = getGameClockSnapshot(GAME_CLOCK.epochMs);
    expect(a.timeOfDay).toBe(0);
    expect(a.dayName).toBe("Oathday");
    expect(a.bellName).toBe("Dawn");
    expect(b.shortForm).toBe(a.shortForm);
  });
});
