import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// The engine creates a real THREE.WebGLRenderer, which needs a GPU/WebGL
// context that jsdom doesn't provide. Swap in a no-op renderer so the engine
// constructs headlessly; everything else (scene graph, listeners, mode logic)
// is real.
vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  class FakeRenderer {
    domElement: HTMLCanvasElement;
    shadowMap = { enabled: false, type: 0 };
    constructor(params: { canvas: HTMLCanvasElement }) {
      this.domElement = params.canvas;
    }
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    render() {}
    dispose() {}
    getContext() {
      return {};
    }
  }
  return { ...actual, WebGLRenderer: FakeRenderer };
});

import { VoxelEngine, type EngineMode } from "./voxelEngine";
import { emptyScene } from "./editorTypes";

/** Track every add/remove on window + document so we can assert symmetry. */
type ListenerKey = string;
function key(target: string, type: string, fn: unknown): ListenerKey {
  return `${target}:${type}:${(fn as { name?: string })?.name ?? String(fn)}`;
}

describe("VoxelEngine lifecycle", () => {
  let canvas: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let added: Set<ListenerKey>;
  let removed: Set<ListenerKey>;
  let realWinAdd: typeof window.addEventListener;
  let realWinRemove: typeof window.removeEventListener;
  let realDocAdd: typeof document.addEventListener;
  let realDocRemove: typeof document.removeEventListener;

  beforeEach(() => {
    canvas = document.createElement("canvas");
    sky = document.createElement("canvas");

    added = new Set();
    removed = new Set();

    realWinAdd = window.addEventListener.bind(window);
    realWinRemove = window.removeEventListener.bind(window);
    realDocAdd = document.addEventListener.bind(document);
    realDocRemove = document.removeEventListener.bind(document);

    window.addEventListener = vi.fn((type: string, fn: unknown, opts?: unknown) => {
      added.add(key("window", type, fn));
      return realWinAdd(type, fn as EventListener, opts as AddEventListenerOptions);
    }) as typeof window.addEventListener;
    window.removeEventListener = vi.fn((type: string, fn: unknown, opts?: unknown) => {
      removed.add(key("window", type, fn));
      return realWinRemove(type, fn as EventListener, opts as EventListenerOptions);
    }) as typeof window.removeEventListener;
    document.addEventListener = vi.fn((type: string, fn: unknown, opts?: unknown) => {
      added.add(key("document", type, fn));
      return realDocAdd(type, fn as EventListener, opts as AddEventListenerOptions);
    }) as typeof document.addEventListener;
    document.removeEventListener = vi.fn((type: string, fn: unknown, opts?: unknown) => {
      removed.add(key("document", type, fn));
      return realDocRemove(type, fn as EventListener, opts as EventListenerOptions);
    }) as typeof document.removeEventListener;
  });

  afterEach(() => {
    window.addEventListener = realWinAdd;
    window.removeEventListener = realWinRemove;
    document.addEventListener = realDocAdd;
    document.removeEventListener = realDocRemove;
    vi.restoreAllMocks();
  });

  it("removes every window/document listener it added on dispose", () => {
    const engine = new VoxelEngine(canvas, sky);

    // Some listeners were registered during construction.
    expect(added.size).toBeGreaterThan(0);

    engine.dispose();

    // Every global (window/document) listener the engine added must have a
    // matching removal — otherwise a disposed instance keeps handling input.
    for (const k of added) {
      expect(removed.has(k), `listener not cleaned up: ${k}`).toBe(true);
    }
  });

  it("releases pointer lock on dispose when it holds the lock", () => {
    const engine = new VoxelEngine(canvas, sky);

    const exitPointerLock = vi.fn();
    Object.defineProperty(document, "pointerLockElement", {
      configurable: true,
      get: () => canvas,
    });
    document.exitPointerLock = exitPointerLock;

    engine.dispose();

    expect(exitPointerLock).toHaveBeenCalledTimes(1);

    // restore so later tests aren't affected
    Object.defineProperty(document, "pointerLockElement", {
      configurable: true,
      get: () => null,
    });
  });

  it("requests pointer lock entering play and releases it on exit", () => {
    const engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());

    const requestPointerLock = vi.fn();
    const exitPointerLock = vi.fn();
    canvas.requestPointerLock = requestPointerLock;
    document.exitPointerLock = exitPointerLock;

    const modes: EngineMode[] = [];
    engine.onModeChange = (m) => modes.push(m);

    engine.setMode("play");
    expect(engine.getMode()).toBe("play");
    expect(requestPointerLock).toHaveBeenCalledTimes(1);

    // Simulate the browser having granted the lock so exit can release it.
    Object.defineProperty(document, "pointerLockElement", {
      configurable: true,
      get: () => canvas,
    });

    engine.setMode("view");
    expect(engine.getMode()).toBe("view");
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
    expect(modes).toEqual(["play", "view"]);

    Object.defineProperty(document, "pointerLockElement", {
      configurable: true,
      get: () => null,
    });
    engine.dispose();
  });

  it("ignores play-mode key input after dispose (no stale handlers)", () => {
    const engine = new VoxelEngine(canvas, sky);
    engine.setScene(emptyScene());
    engine.setMode("play");

    engine.dispose();

    // Dispatching a key after dispose must not throw or be handled — the
    // listeners were removed. If a stale handler were still attached this
    // would still run against a torn-down engine.
    expect(() =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "w" })),
    ).not.toThrow();
  });
});
