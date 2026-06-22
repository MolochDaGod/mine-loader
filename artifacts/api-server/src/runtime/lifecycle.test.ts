import { describe, it, expect } from "vitest";
import { onShutdown, _runShutdownHooks } from "./lifecycle";

describe("lifecycle", () => {
  it("runs hooks in registration order, isolating failures", async () => {
    const order: string[] = [];
    onShutdown("first", () => {
      order.push("first");
    });
    onShutdown("throws", () => {
      order.push("throws");
      throw new Error("hook boom");
    });
    onShutdown("last", async () => {
      order.push("last");
    });
    await _runShutdownHooks();
    expect(order).toEqual(["first", "throws", "last"]);
  });
});
