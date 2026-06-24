/**
 * Lightweight in-memory fixed-window per-client rate limiting.
 *
 * `createRateLimiter` returns an isolated limiter (its own counter map), so each
 * call site gets its own independent budget — exactly like the old per-route
 * copies, but defined once. In-memory is intentional (single Reserved-VM
 * process); behind a proxy the app must set `trust proxy` so `req.ip` is the
 * real client.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Build an isolated rate limiter. Returns a predicate `(key) => boolean` that is
 * `true` when the caller (usually `req.ip`) has exceeded `limit` within the
 * rolling `windowMs`.
 */
export function createRateLimiter(
  limit: number,
  windowMs: number,
): (key: string) => boolean {
  const hits = new Map<string, Bucket>();
  return (key: string): boolean => {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return false;
    }
    entry.count += 1;
    return entry.count > limit;
  };
}
