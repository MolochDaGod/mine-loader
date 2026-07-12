import { describe, it, expect, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { GameProvider, useGame } from "./useGame";
import { emptyScene, type SceneDoc } from "@/lib/editorTypes";
import { loadSave } from "@/lib/storage";

function wrapper({ children }: { children: ReactNode }) {
  return <GameProvider>{children}</GameProvider>;
}

function sceneWithBlock(): SceneDoc {
  return {
    ...emptyScene(),
    blockEdits: [{ x: 1, y: 2, z: 3, type: "stone" }],
  };
}

describe("useGame scene persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("persists editor changes when exiting (flushScene then logout)", () => {
    const { result } = renderHook(() => useGame(), { wrapper });

    act(() => result.current.login("Tester", false));

    const edited = sceneWithBlock();

    // Simulate the Game page Exit flow: synchronously flush the live scene,
    // then immediately log out — both in the same handler/tick.
    act(() => {
      result.current.flushScene(edited);
      result.current.logout();
    });

    const saved = loadSave("Tester");
    expect(saved).not.toBeNull();
    const scene = saved!.scene!;
    expect(scene.blockEdits).toHaveLength(1);
    expect(scene.blockEdits[0]).toMatchObject({
      x: 1,
      y: 2,
      z: 3,
      type: "stone",
    });
  });

  it("write-through is synchronous so a stale async save cannot drop edits", () => {
    const { result } = renderHook(() => useGame(), { wrapper });

    act(() => result.current.login("Tester", false));

    const edited = sceneWithBlock();

    // flushScene must update the internal save ref synchronously. A subsequent
    // saveGame() in the SAME tick (e.g. the 20s autosave firing right after an
    // edit) reads that ref — if flushScene only did an async setState, this
    // would persist the stale (empty) scene and silently drop the edit.
    act(() => {
      result.current.flushScene(edited);
      result.current.saveGame();
    });

    const saved = loadSave("Tester");
    expect(saved!.scene!.blockEdits).toHaveLength(1);
  });

  it("flushScene writes to storage immediately, before any re-render", () => {
    const { result } = renderHook(() => useGame(), { wrapper });

    act(() => result.current.login("Tester", false));

    act(() => result.current.flushScene(sceneWithBlock()));

    // The edit is already on disk right after the flush call.
    expect(loadSave("Tester")!.scene!.blockEdits).toHaveLength(1);
  });

  it("flushWorld persists imported world params + scene across logout/reload", () => {
    const { result } = renderHook(() => useGame(), { wrapper });

    act(() => result.current.login("Tester", false));

    const importedScene = sceneWithBlock();
    const importedWorld = { name: "Imported", seed: 7777, chunkIdx: 3, tod: 0.25 };

    // Simulate the editor import flow: flush the imported world + scene, then
    // log out in the same handler. Without flushWorld, the world params would
    // not be persisted and the scene would replay onto the wrong terrain.
    act(() => {
      result.current.flushWorld(importedWorld, importedScene);
      result.current.logout();
    });

    const saved = loadSave("Tester");
    expect(saved).not.toBeNull();
    expect(saved!.world).toMatchObject({
      name: "Imported",
      seed: 7777,
      chunkIdx: 3,
      tod: 0.25,
    });
    expect(saved!.scene!.blockEdits).toHaveLength(1);
  });
});

describe("useGame container loot (atomic take)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("take-all folds items AND learns blueprints in one transaction", () => {
    const { result } = renderHook(() => useGame(), { wrapper });

    act(() => result.current.login("Tester", false));

    const boltsBefore =
      result.current.inventory.find((it) => it.id === "bolt")?.count ?? 0;

    // A dungeon-style haul: a material stack + bolts + a blueprint last (the
    // blueprint write must not clobber the earlier item additions).
    act(() => {
      const taken = result.current.takeContainerLoot([
        { id: "iron", name: "Iron Ingot", emoji: "🔩", count: 3 },
        { id: "bolt", name: "Crossbow Bolt", emoji: "🏹", count: 8 },
        { id: "blueprint:sword_diamond", name: "Blueprint: Diamond Sword", emoji: "📜", count: 1 },
      ]);
      expect(taken).toEqual({ bolts: 8, arrows: 0 });
    });

    const saved = loadSave("Tester")!;
    const iron = saved.inventory.find((it) => it.id === "iron");
    const boltSlot = saved.inventory.find((it) => it.id === "bolt");
    expect(iron?.count).toBe(3);
    expect(boltSlot?.count).toBe(boltsBefore + 8);
    // The blueprint is learned, not stuffed into the bag.
    expect(saved.discovered ?? []).toContain("sword_diamond");
    expect(saved.inventory.find((it) => it.id.startsWith("blueprint:"))).toBeUndefined();
  });

  it("taking a blueprint twice learns it only once", () => {
    const { result } = renderHook(() => useGame(), { wrapper });
    act(() => result.current.login("Tester", false));

    act(() => {
      result.current.takeContainerLoot([
        { id: "blueprint:crossbow", name: "Blueprint: Crossbow", emoji: "📜", count: 1 },
      ]);
      result.current.takeContainerLoot([
        { id: "blueprint:crossbow", name: "Blueprint: Crossbow", emoji: "📜", count: 1 },
      ]);
    });

    const saved = loadSave("Tester")!;
    expect((saved.discovered ?? []).filter((d) => d === "crossbow")).toHaveLength(1);
  });
});
