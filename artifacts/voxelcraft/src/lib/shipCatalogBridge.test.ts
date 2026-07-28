import { describe, it, expect } from "vitest";
import {
  fleetShipForVoxelModel,
  resolveWatercraftStats,
  nextFleetUnlock,
  FLEET_SHIP_BRIDGE,
} from "./shipCatalogBridge";

describe("shipCatalogBridge", () => {
  it("maps home_raft to rowboat class", () => {
    const s = fleetShipForVoxelModel("home_raft");
    expect(s?.size).toBe("rowboat");
    expect(s?.cannonSlots).toBe(0);
  });

  it("maps upgraded_raft toward galleon/warship", () => {
    const s = fleetShipForVoxelModel("upgraded_raft");
    expect(s?.size).toMatch(/galleon|warship/);
    expect((s?.cannonSlots ?? 0) >= 2).toBe(true);
  });

  it("resolveWatercraftStats boosts speed for higher classes", () => {
    const home = resolveWatercraftStats("home_raft");
    const up = resolveWatercraftStats("upgraded_raft");
    expect(up.maxSpeed).toBeGreaterThanOrEqual(home.maxSpeed);
    expect(up.label.length).toBeGreaterThan(0);
  });

  it("nextFleetUnlock advances chain", () => {
    const n = nextFleetUnlock("home_raft");
    expect(n?.size).toBe("sloop");
  });

  it("has full bridge table", () => {
    expect(FLEET_SHIP_BRIDGE.length).toBeGreaterThanOrEqual(3);
  });
});
