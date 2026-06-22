import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  registerJobHandler,
  enqueueJob,
  getJob,
  startWorker,
  drainJobs,
  pruneJobs,
  queueStats,
  _resetQueue,
} from "./jobQueue";

const flush = () => new Promise((r) => setTimeout(r, 20));

describe("jobQueue", () => {
  beforeEach(() => {
    _resetQueue();
    startWorker();
  });

  it("runs a job to completion and stores the result", async () => {
    registerJobHandler("echo", async (payload) => ({ got: payload }));
    const id = enqueueJob("echo", { hello: "world" });
    await flush();
    const job = getJob(id);
    expect(job?.status).toBe("completed");
    expect(job?.result).toEqual({ got: { hello: "world" } });
    expect(job?.attempts).toBe(1);
  });

  it("retries then fails after exhausting attempts", async () => {
    const handler = vi.fn(async () => {
      throw new Error("boom");
    });
    registerJobHandler("flaky", handler);
    const id = enqueueJob("flaky", {}, { maxAttempts: 2 });
    await flush();
    await flush();
    const job = getJob(id);
    expect(job?.status).toBe("failed");
    expect(job?.error).toBe("boom");
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("succeeds on retry after a transient failure", async () => {
    let calls = 0;
    registerJobHandler("recover", async () => {
      calls += 1;
      if (calls === 1) throw new Error("transient");
      return { ok: true };
    });
    const id = enqueueJob("recover", {}, { maxAttempts: 3 });
    await flush();
    await flush();
    const job = getJob(id);
    expect(job?.status).toBe("completed");
    expect(job?.attempts).toBe(2);
  });

  it("throws when enqueuing an unregistered job type", () => {
    expect(() => enqueueJob("nope", {})).toThrow(/No handler/);
  });

  it("prunes terminal jobs older than the cutoff", async () => {
    registerJobHandler("quick", async () => ({}));
    enqueueJob("quick", {});
    await flush();
    expect(queueStats().total).toBe(1);
    const removed = pruneJobs(-1);
    expect(removed).toBe(1);
    expect(queueStats().total).toBe(0);
  });

  it("drains in-flight work", async () => {
    registerJobHandler("slow", async () => {
      await new Promise((r) => setTimeout(r, 30));
      return {};
    });
    const id = enqueueJob("slow", {});
    await drainJobs(1000);
    expect(getJob(id)?.status).toBe("completed");
  });
});
