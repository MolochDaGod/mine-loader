import { describe, it, expect } from "vitest";
import { loadConfig } from "./env";

describe("loadConfig", () => {
  it("parses a valid env bag", () => {
    const cfg = loadConfig({
      PORT: "8080",
      DATABASE_URL: "postgres://x",
      NODE_ENV: "production",
    } as NodeJS.ProcessEnv);
    expect(cfg.port).toBe(8080);
    expect(cfg.databaseUrl).toBe("postgres://x");
    expect(cfg.isProduction).toBe(true);
  });

  it("defaults optional values", () => {
    const cfg = loadConfig({
      PORT: "3000",
      DATABASE_URL: "postgres://x",
    } as NodeJS.ProcessEnv);
    expect(cfg.nodeEnv).toBe("development");
    expect(cfg.isProduction).toBe(false);
    expect(cfg.logLevel).toBe("info");
    expect(cfg.objectStoragePublicUrl).toBeNull();
  });

  it("aggregates all missing-required errors into one message", () => {
    expect(() => loadConfig({} as NodeJS.ProcessEnv)).toThrow(
      /PORT is required[\s\S]*DATABASE_URL is required/,
    );
  });

  it("rejects a non-numeric PORT", () => {
    expect(() =>
      loadConfig({
        PORT: "abc",
        DATABASE_URL: "postgres://x",
      } as NodeJS.ProcessEnv),
    ).toThrow(/PORT must be a positive number/);
  });
});
