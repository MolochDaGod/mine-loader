// jsdom has no real canvas backend, so HTMLCanvasElement.getContext("2d")
// returns null. The voxel engine draws its sky gradient (and textures) through
// a 2D context during construction. Provide a no-op 2D context stub so the
// engine can construct headlessly. (WebGL is handled separately by mocking
// THREE.WebGLRenderer in the engine test.)
const gradientStub = { addColorStop: () => {} };

const ctxHandler: ProxyHandler<Record<string, unknown>> = {
  get(_target, prop) {
    if (prop === "canvas") return undefined;
    if (prop === "createLinearGradient" || prop === "createRadialGradient")
      return () => gradientStub;
    if (prop === "createPattern") return () => ({});
    if (prop === "getImageData")
      return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
    if (prop === "measureText") return () => ({ width: 0 });
    // Any other accessed member behaves as a no-op method.
    return () => undefined;
  },
  set() {
    return true;
  },
};

const fakeCtx = new Proxy({}, ctxHandler);

const origGetContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (
  this: HTMLCanvasElement,
  contextId: string,
  ...rest: unknown[]
) {
  if (contextId === "2d") return fakeCtx as unknown as CanvasRenderingContext2D;
  return (
    (origGetContext as (...a: unknown[]) => unknown)?.call(
      this,
      contextId,
      ...rest,
    ) ?? null
  );
} as typeof HTMLCanvasElement.prototype.getContext;
