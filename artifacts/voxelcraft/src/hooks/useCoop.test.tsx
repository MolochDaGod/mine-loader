/**
 * P2P co-op gear-sync wiring: the useCoop hook must broadcast the local
 * player's full transform (including the optional `eq` equipment blob) and
 * must forward received peer transforms — with, without, or with a null
 * `eq` — untouched to the engine. This pins criterion "friends see each
 * other's gear in co-op" at the hook boundary; the transport (Trystero)
 * relays JSON opaquely and the engine application path is shared with the
 * lobby world server (verified live).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useCoop, type UseCoopOptions } from "./useCoop";
import type { CoopHandlers, PeerTransform } from "@/lib/coop";
import type { VoxelEngine } from "@/lib/voxelEngine";

/* Capture the handlers each CoopSession is constructed with, and spy on the
 * outbound send methods. */
const sessions: MockSession[] = [];

interface MockSession {
  handlers: CoopHandlers;
  sendState: ReturnType<typeof vi.fn>;
  sendFoes: ReturnType<typeof vi.fn>;
  leave: ReturnType<typeof vi.fn>;
  setName: ReturnType<typeof vi.fn>;
}

vi.mock("@/lib/coop", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/coop")>();
  class FakeCoopSession {
    handlers: CoopHandlers;
    sendState = vi.fn();
    sendFoes = vi.fn();
    leave = vi.fn();
    setName = vi.fn();
    constructor(opts: { handlers: CoopHandlers }) {
      this.handlers = opts.handlers;
      sessions.push(this as unknown as MockSession);
    }
  }
  return { ...actual, CoopSession: FakeCoopSession };
});

function makeEngine(state: PeerTransform) {
  return {
    getLocalPlayerState: vi.fn(() => state),
    getFoeSnapshots: vi.fn(() => []),
    setRemoteState: vi.fn(),
    setRemoteName: vi.fn(),
    removeRemoteAvatar: vi.fn(),
    resetRemotePlayers: vi.fn(),
    setCoopRole: vi.fn(),
    setLocalParty: vi.fn(),
    applyRemoteFoes: vi.fn(),
  };
}

function baseTransform(extra?: Partial<PeerTransform>): PeerTransform {
  return {
    x: 1,
    y: 2,
    z: 3,
    yaw: 0,
    pitch: 0,
    vx: 0,
    vz: 0,
    held: null,
    inWater: false,
    dead: false,
    embodied: true,
    party: null,
    ...extra,
  };
}

function makeOpts(engine: ReturnType<typeof makeEngine>): UseCoopOptions {
  return {
    getEngine: () => engine as unknown as VoxelEngine,
    playerName: "Tester",
    getWorldSnapshot: () => null,
    onAdoptWorld: () => {},
    onAdoptScene: () => {},
  };
}

describe("useCoop equipment sync wiring", () => {
  beforeEach(() => {
    sessions.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("broadcasts the local transform including the eq blob", () => {
    const eq = {
      armor: { helmet: "iron", chest: "diamond" },
      cosmetics: { hat: "wizard_hat" },
    };
    const engine = makeEngine(baseTransform({ held: "knight_sword", eq }));
    const { result } = renderHook(() => useCoop(makeOpts(engine)));

    act(() => {
      result.current.host();
    });
    expect(sessions).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(200); // > one 15Hz tick
    });

    const sent = sessions[0].sendState.mock.calls.at(-1)?.[0] as PeerTransform;
    expect(sent.held).toBe("knight_sword");
    expect(sent.eq).toEqual(eq);
  });

  it("forwards a received peer transform with eq intact to the engine", () => {
    const engine = makeEngine(baseTransform());
    const { result } = renderHook(() => useCoop(makeOpts(engine)));
    act(() => {
      result.current.host();
    });

    const eq = { armor: { legs: "gold" }, cosmetics: { back: "cape_red" } };
    const incoming = baseTransform({ held: "battle_axe", eq });
    act(() => {
      sessions[0].handlers.onState?.("peer-1", incoming);
    });

    expect(engine.setRemoteState).toHaveBeenCalledWith("peer-1", incoming);
    const got = engine.setRemoteState.mock.calls[0][1] as PeerTransform;
    expect(got.eq).toEqual(eq);
  });

  it("handles older-client transforms with no eq field, and eq:null, cleanly", () => {
    const engine = makeEngine(baseTransform());
    const { result } = renderHook(() => useCoop(makeOpts(engine)));
    act(() => {
      result.current.host();
    });

    const legacy = baseTransform({ held: "pickaxe_iron" }); // no eq key at all
    const nulled = baseTransform({ eq: null });

    expect(() => {
      act(() => {
        sessions[0].handlers.onState?.("old-peer", legacy);
        sessions[0].handlers.onState?.("null-peer", nulled);
      });
    }).not.toThrow();

    expect(engine.setRemoteState).toHaveBeenCalledWith("old-peer", legacy);
    expect(engine.setRemoteState).toHaveBeenCalledWith("null-peer", nulled);
  });
});
