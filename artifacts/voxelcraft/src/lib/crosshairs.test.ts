import { describe, it, expect } from "vitest";
import {
  resolveCrosshair,
  ADS_STYLE,
  PLACE_STYLE,
  HOT_COLOR,
  type CrosshairPref,
} from "./crosshairs";

const pref: CrosshairPref = { color: "green", style: "cross" };

describe("resolveCrosshair", () => {
  it("resolves the ranged context to the precise reticle with the player's color", () => {
    const r = resolveCrosshair(pref, "ranged");
    expect(r.style).toBe(ADS_STYLE);
    expect(r.style).toBe("precise");
    // color always follows the player's choice for ranged
    expect(r.color).toBe("green");
  });

  it("resolves ads to precise like ranged (both force the aim reticle)", () => {
    const ranged = resolveCrosshair(pref, "ranged");
    const ads = resolveCrosshair(pref, "ads");
    expect(ranged).toEqual(ads);
  });

  it("keeps the chosen style for the default (melee) context", () => {
    const r = resolveCrosshair(pref, "default");
    expect(r.style).toBe("cross");
    expect(r.color).toBe("green");
  });

  it("forces red for the hot context but keeps the chosen style", () => {
    const r = resolveCrosshair(pref, "hot");
    expect(r.style).toBe("cross");
    expect(r.color).toBe(HOT_COLOR);
    expect(r.color).toBe("red");
  });

  it("uses the minimal pointer for the place (non-weapon) context", () => {
    const r = resolveCrosshair(pref, "place");
    expect(r.style).toBe(PLACE_STYLE);
    expect(r.style).toBe("dot");
    expect(r.color).toBe("green");
  });
});
