import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import type { ReactNode } from "react";

import {
  DEFAULT_CROSSHAIR,
  normalizeCrosshair,
  type CrosshairPref,
} from "./crosshairs";
import { newGameSave, loadSave, writeSave, saveAccount } from "./storage";
import { GameProvider, useGame } from "@/hooks/useGame";

function wrapper({ children }: { children: ReactNode }) {
  return <GameProvider>{children}</GameProvider>;
}

describe("crosshair preference persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults a new save to the expected crosshair and round-trips through storage", () => {
    const save = newGameSave("Steve");
    expect(save.crosshair).toEqual(DEFAULT_CROSSHAIR);

    writeSave("Steve", save);
    const loaded = loadSave("Steve");
    expect(loaded?.crosshair).toEqual(DEFAULT_CROSSHAIR);
  });

  it("normalizes legacy/invalid crosshair values back to a valid preference", () => {
    // Legacy saves predate the field entirely.
    expect(normalizeCrosshair(undefined)).toEqual(DEFAULT_CROSSHAIR);
    expect(normalizeCrosshair({})).toEqual(DEFAULT_CROSSHAIR);

    // A fully bogus value coerces to the default.
    expect(normalizeCrosshair({ color: "chartreuse", style: "spiral" })).toEqual(
      DEFAULT_CROSSHAIR,
    );

    // A valid value passes through untouched.
    expect(normalizeCrosshair({ color: "red", style: "dot" })).toEqual({
      color: "red",
      style: "dot",
    });

    // Each field is coerced independently — a good color survives a bad style.
    expect(normalizeCrosshair({ color: "green", style: "spiral" })).toEqual({
      color: "green",
      style: DEFAULT_CROSSHAIR.style,
    });
    expect(normalizeCrosshair({ color: "chartreuse", style: "circle" })).toEqual({
      color: DEFAULT_CROSSHAIR.color,
      style: "circle",
    });
  });

  it("falls back to the default crosshair when loading a legacy save without the field", () => {
    saveAccount({ username: "legacy", guest: false });
    // A save written before the crosshair field existed.
    const legacy = newGameSave("legacy");
    delete legacy.crosshair;
    writeSave("legacy", legacy);

    const { result } = renderHook(() => useGame(), { wrapper });
    expect(result.current.crosshair).toEqual(DEFAULT_CROSSHAIR);
  });

  it("coerces an invalid stored crosshair when loading a save", () => {
    saveAccount({ username: "broken", guest: false });
    const save = newGameSave("broken");
    save.crosshair = { color: "chartreuse", style: "spiral" };
    writeSave("broken", save);

    const { result } = renderHook(() => useGame(), { wrapper });
    expect(result.current.crosshair).toEqual(DEFAULT_CROSSHAIR);
  });

  it("persists the choice when setCrosshair is called", () => {
    saveAccount({ username: "hero", guest: false });
    writeSave("hero", newGameSave("hero"));

    const { result } = renderHook(() => useGame(), { wrapper });
    expect(result.current.crosshair).toEqual(DEFAULT_CROSSHAIR);

    act(() => result.current.setCrosshair({ color: "blue", style: "circle" }));

    // The in-memory preference and the persisted save both reflect the choice.
    expect(result.current.crosshair).toEqual({ color: "blue", style: "circle" });
    expect(loadSave("hero")?.crosshair).toEqual({ color: "blue", style: "circle" });
  });

  it("coerces an invalid setCrosshair argument before persisting", () => {
    saveAccount({ username: "picky", guest: false });
    writeSave("picky", newGameSave("picky"));

    const { result } = renderHook(() => useGame(), { wrapper });

    act(() =>
      result.current.setCrosshair({
        color: "chartreuse",
        style: "circle",
      } as unknown as CrosshairPref),
    );

    // Bad color falls back to default, good style is kept.
    expect(result.current.crosshair).toEqual({
      color: DEFAULT_CROSSHAIR.color,
      style: "circle",
    });
    expect(loadSave("picky")?.crosshair).toEqual({
      color: DEFAULT_CROSSHAIR.color,
      style: "circle",
    });
  });
});
