import { describe, it, expect } from "vitest";
import {
  FLEET_SNAPSHOT_VERSION,
  SERIALIZATION_RULES,
  SNAPSHOT_EXCLUDES,
  SNAPSHOT_INCLUDES,
  SNAPSHOT_PRESETS,
  SNAPSHOT_USE,
  SnapshotRingBuffer,
  base64ToBytes,
  bytesToBase64,
  fleetSnapshotFromJson,
  fleetSnapshotToJson,
  packFleetSnapshot,
} from "./serializationPresets";

describe("serializationPresets (Rapier serialization guide)", () => {
  it("documents takeSnapshot includes bodies/colliders/joints", () => {
    expect(SNAPSHOT_INCLUDES.some((s) => /rigid-bod/i.test(s))).toBe(true);
    expect(SNAPSHOT_INCLUDES.some((s) => /collider/i.test(s))).toBe(true);
    expect(SNAPSHOT_INCLUDES.some((s) => /joint/i.test(s))).toBe(true);
  });

  it("excludes fleet JS maps and Three.js", () => {
    expect(SNAPSHOT_EXCLUDES.some((s) => /Three\.js/i.test(s))).toBe(true);
    expect(SNAPSHOT_EXCLUDES.some((s) => /CCT/i.test(s))).toBe(true);
    expect(SNAPSHOT_EXCLUDES.some((s) => /EventQueue/i.test(s))).toBe(true);
  });

  it("maps fleet use cases", () => {
    expect(SNAPSHOT_USE.save).toBe("checkpoint_save");
    expect(SNAPSHOT_USE.rollback).toBe("rollback_rewind");
    expect(SNAPSHOT_PRESETS.rollback_rewind.ringBufferSize).toBe(120);
    expect(SNAPSHOT_PRESETS.checkpoint_save.preferFullWorld).toBe(true);
  });

  it("round-trips base64 bytes", () => {
    const src = new Uint8Array([0, 1, 2, 255, 128, 64]);
    const b64 = bytesToBase64(src);
    expect(typeof b64).toBe("string");
    expect(base64ToBytes(b64)).toEqual(src);
  });

  it("packs fleet envelope and JSON form", () => {
    const rapier = new Uint8Array([9, 8, 7]);
    const snap = packFleetSnapshot(rapier, { nextDyn: 3, gravityY: -30 });
    expect(snap.v).toBe(FLEET_SNAPSHOT_VERSION);
    const json = fleetSnapshotToJson(snap);
    expect(json.rapierBase64).toBeTruthy();
    const back = fleetSnapshotFromJson(json);
    expect(back.rapier).toEqual(rapier);
    expect(back.meta?.nextDyn).toBe(3);
  });

  it("rejects unknown fleet snapshot version", () => {
    expect(() =>
      fleetSnapshotFromJson({ v: 99 as 1, rapierBase64: bytesToBase64(new Uint8Array([1])) }),
    ).toThrow(/version/i);
  });

  it("SnapshotRingBuffer keeps max and ago()", () => {
    const ring = new SnapshotRingBuffer(3);
    ring.push(new Uint8Array([1]));
    ring.push(new Uint8Array([2]));
    ring.push(new Uint8Array([3]));
    ring.push(new Uint8Array([4]));
    expect(ring.size).toBe(3);
    expect(ring.latest()?.[0]).toBe(4);
    expect(ring.ago(0)?.[0]).toBe(4);
    expect(ring.ago(1)?.[0]).toBe(3);
    expect(ring.ago(2)?.[0]).toBe(2);
    expect(ring.ago(3)).toBeUndefined();
  });

  it("exports serialization rules from official API", () => {
    expect(SERIALIZATION_RULES.some((r) => /takeSnapshot/i.test(r))).toBe(true);
    expect(SERIALIZATION_RULES.some((r) => /restoreSnapshot/i.test(r))).toBe(true);
    expect(SERIALIZATION_RULES.some((r) => /Rapier version/i.test(r))).toBe(true);
  });
});
