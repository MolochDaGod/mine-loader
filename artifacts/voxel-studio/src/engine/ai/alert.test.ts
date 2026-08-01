import { describe, it, expect } from "vitest";
import { Vector3 } from "three";
import { selectAlertTargets } from "./alert";

interface Ally {
  id: string;
  pos: Vector3;
  calm: boolean;
}

const ally = (id: string, x: number, z: number, calm = true): Ally => ({
  id,
  pos: new Vector3(x, 0, z),
  calm,
});

const posOf = (a: Ally) => a.pos;
const isCalm = (a: Ally) => a.calm;
const ids = (list: Ally[]) => list.map((a) => a.id);

describe("selectAlertTargets", () => {
  it("returns only allies within the radius (XZ plane)", () => {
    const origin = new Vector3(0, 0, 0);
    const allies = [ally("near", 3, 0), ally("edge", 4, 0), ally("far", 20, 0)];
    const out = selectAlertTargets(origin, allies, posOf, isCalm, 5, 10);
    expect(ids(out)).toEqual(["near", "edge"]);
  });

  it("ignores the Y axis when measuring distance", () => {
    const origin = new Vector3(0, 0, 0);
    // A huge vertical gap must not push an ally out of range — alerts spread on
    // the ground plane like the rest of the perception layer.
    const allies = [ally("high", 2, 0)];
    allies[0].pos.y = 100;
    const out = selectAlertTargets(origin, allies, posOf, isCalm, 5, 10);
    expect(ids(out)).toEqual(["high"]);
  });

  it("orders results nearest-first", () => {
    const origin = new Vector3(0, 0, 0);
    const allies = [ally("c", 4, 0), ally("a", 1, 0), ally("b", 2, 0)];
    const out = selectAlertTargets(origin, allies, posOf, isCalm, 10, 10);
    expect(ids(out)).toEqual(["a", "b", "c"]);
  });

  it("caps the fan-out to the nearest N", () => {
    const origin = new Vector3(0, 0, 0);
    const allies = [ally("a", 1, 0), ally("b", 2, 0), ally("c", 3, 0), ally("d", 4, 0)];
    const out = selectAlertTargets(origin, allies, posOf, isCalm, 10, 2);
    expect(ids(out)).toEqual(["a", "b"]);
  });

  it("skips allies the eligibility predicate rejects", () => {
    const origin = new Vector3(0, 0, 0);
    const allies = [ally("calm", 1, 0, true), ally("busy", 2, 0, false)];
    const out = selectAlertTargets(origin, allies, posOf, isCalm, 10, 10);
    expect(ids(out)).toEqual(["calm"]);
  });

  it("skips a coincident (overlapping) ally so an exact overlap never counts", () => {
    const origin = new Vector3(5, 0, 5);
    const allies = [ally("onTop", 5, 5), ally("beside", 6, 5)];
    const out = selectAlertTargets(origin, allies, posOf, isCalm, 10, 10);
    expect(ids(out)).toEqual(["beside"]);
  });

  it("returns nothing for non-positive radius or fan-out", () => {
    const origin = new Vector3(0, 0, 0);
    const allies = [ally("a", 1, 0)];
    expect(selectAlertTargets(origin, allies, posOf, isCalm, 0, 10)).toEqual([]);
    expect(selectAlertTargets(origin, allies, posOf, isCalm, 10, 0)).toEqual([]);
  });

  it("returns an empty list when nobody is in range", () => {
    const origin = new Vector3(0, 0, 0);
    const allies = [ally("far", 50, 0)];
    expect(selectAlertTargets(origin, allies, posOf, isCalm, 5, 10)).toEqual([]);
  });
});
