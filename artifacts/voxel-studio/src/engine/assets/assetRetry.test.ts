import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { AssetManager } from "./AssetManager";

/** Locks the transient-failure recovery in AssetManager: a failed load must
 *  retry with backoff, and a terminal failure must NOT poison the cache — a
 *  later request for the same URL retries the network instead of returning the
 *  magenta fallback forever (the "ugly boxes after a dev-server hiccup" bug). */

function makeScene(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
  return g;
}

describe("AssetManager load retry & cache recovery", () => {
  it("retries a transient failure and resolves the real model", async () => {
    vi.useFakeTimers();
    try {
      const mgr = new AssetManager();
      let calls = 0;
      const loader = { loadAsync: vi.fn(async () => {
        calls++;
        if (calls === 1) throw new Error("transient");
        return { scene: makeScene(), animations: [] };
      }) };
      (mgr as unknown as { gltf: typeof loader }).gltf = loader;

      const p = mgr.loadModel("/assets/fake/model.glb");
      await vi.advanceTimersByTimeAsync(600); // past the first 500ms backoff
      const obj = await p;
      expect(calls).toBe(2);
      // Real model, not the magenta fallback (fallback mesh is named).
      let magenta = false;
      obj.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (mat?.color?.getHex?.() === 0xff00ff) magenta = true;
      });
      expect(magenta).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears the cache on terminal failure so a later call can recover", async () => {
    vi.useFakeTimers();
    try {
      const mgr = new AssetManager();
      let fail = true;
      let calls = 0;
      const loader = { loadAsync: vi.fn(async () => {
        calls++;
        if (fail) throw new Error("down");
        return { scene: makeScene(), animations: [] };
      }) };
      (mgr as unknown as { gltf: typeof loader }).gltf = loader;

      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      const p1 = mgr.loadGltf("/assets/fake/creature.gltf");
      await vi.advanceTimersByTimeAsync(500 + 1500 + 4000 + 100); // exhaust retries
      const r1 = await p1;
      expect(calls).toBe(4); // 1 try + 3 retries
      expect(r1.animations).toEqual([]); // fallback shape

      // Server is back: the SAME url must hit the network again and succeed.
      fail = false;
      const r2 = await mgr.loadGltf("/assets/fake/creature.gltf");
      expect(calls).toBe(5);
      expect(r2.scene.children.length).toBeGreaterThan(0);
      let magenta = false;
      r2.scene.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (mat?.color?.getHex?.() === 0xff00ff) magenta = true;
      });
      expect(magenta).toBe(false);
      errSpy.mockRestore();
      warnSpy.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });
});
