/**
 * Typed, in-process event bus — the spine of the server's event flow.
 *
 * Domain subsystems (the world server, AI routes, the job worker) `emit`
 * well-typed events here; cross-cutting concerns (logging/metrics, future
 * side-effects) `on` them, without those producers and consumers knowing about
 * each other. This keeps game/world/AI flow observable and decoupled.
 *
 * It is deliberately in-process (no Redis/broker): the api-server runs as a
 * single authoritative Reserved-VM process, matching the world server's model.
 */
import { EventEmitter } from "node:events";

/** The full catalogue of events that flow through the bus, with their payloads. */
export interface AppEventMap {
  "server.ready": { port: number };
  "server.shutdown": { signal: string };
  "player.connected": { playerId: string; worldId: string; connId: string };
  "player.disconnected": { playerId: string; worldId: string; connId: string };
  "world.room.loaded": { worldId: string };
  "world.room.evicted": { worldId: string };
  "world.flushed": { worlds: number; durationMs: number };
  "ai.chat.completed": { npcId: string; durationMs: number };
  "ai.dungeon.generated": { durationMs: number; rows: number };
  "ai.villager.generated": { durationMs: number };
  "job.enqueued": { id: string; type: string };
  "job.started": { id: string; type: string };
  "job.completed": { id: string; type: string; durationMs: number };
  "job.failed": { id: string; type: string; error: string };
}

export type AppEventName = keyof AppEventMap;

/** Internal channel name used to fan every event out to {@link TypedEventBus.onAny}. */
const ANY = "__any__";

type AnyListener = (name: AppEventName, payload: unknown) => void;

class TypedEventBus {
  private readonly emitter = new EventEmitter();

  constructor() {
    // Many subsystems subscribe; lift the default 10-listener warning cap.
    this.emitter.setMaxListeners(100);
  }

  /** Emit a typed event to all matching listeners (and any `onAny` listeners). */
  emit<K extends AppEventName>(name: K, payload: AppEventMap[K]): void {
    this.emitter.emit(name, payload);
    this.emitter.emit(ANY, name, payload);
  }

  /** Subscribe to one event. Returns an unsubscribe function. */
  on<K extends AppEventName>(
    name: K,
    listener: (payload: AppEventMap[K]) => void,
  ): () => void {
    this.emitter.on(name, listener as (...args: unknown[]) => void);
    return () =>
      this.emitter.off(name, listener as (...args: unknown[]) => void);
  }

  /** Subscribe to one event for a single emission. Returns an unsubscribe fn. */
  once<K extends AppEventName>(
    name: K,
    listener: (payload: AppEventMap[K]) => void,
  ): () => void {
    this.emitter.once(name, listener as (...args: unknown[]) => void);
    return () =>
      this.emitter.off(name, listener as (...args: unknown[]) => void);
  }

  /** Subscribe to EVERY event (used for logging/metrics). Returns unsubscribe. */
  onAny(listener: AnyListener): () => void {
    this.emitter.on(ANY, listener as (...args: unknown[]) => void);
    return () => this.emitter.off(ANY, listener as (...args: unknown[]) => void);
  }
}

/** The shared singleton bus. */
export const bus: TypedEventBus = new TypedEventBus();
