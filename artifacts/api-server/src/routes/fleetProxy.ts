/**
 * Fleet identity / character proxy for hosts without Vercel rewrites
 * (notably https://mine-loader.replit.app).
 *
 * Forwards:
 *   /api/auth/*      → id.grudge-studio.com (then Railway Builder)
 *   /api/characters* → grudge-api-production (Builder Postgres)
 *   /api/account/*   → Builder
 *   /api/wallet*     → Builder
 *
 * JWT stays Bearer-only; we do not invent a second identity store.
 */
import { Router, type IRouter, type Request, type Response } from "express";

const BUILDER = (
  process.env.GRUDGE_API_BASE || "https://grudge-api-production-0d46.up.railway.app"
).replace(/\/+$/, "");
/** Auth SSOT — id-gateway owns login + /api/auth/* (exchange, bridge, me). */
const ID_HOST = (process.env.GRUDGE_ID_URL || "https://id.grudge-studio.com").replace(
  /\/+$/,
  "",
);

const router: IRouter = Router();

async function proxy(req: Request, res: Response, targets: string[]): Promise<void> {
  // Full path as the browser requested (includes /api/... and query).
  const pathWithQuery = req.originalUrl || req.url || "/";
  const headers: Record<string, string> = {
    accept: typeof req.headers.accept === "string" ? req.headers.accept : "application/json",
  };
  if (req.headers.authorization) {
    headers.authorization = String(req.headers.authorization);
  }
  if (req.headers["content-type"]) {
    headers["content-type"] = String(req.headers["content-type"]);
  }
  if (req.headers["x-session-token"]) {
    headers["x-session-token"] = String(
      Array.isArray(req.headers["x-session-token"])
        ? req.headers["x-session-token"][0]
        : req.headers["x-session-token"],
    );
  }
  if (req.headers["if-match"]) {
    headers["if-match"] = String(req.headers["if-match"]);
  }

  const method = req.method.toUpperCase();
  const body =
    method === "GET" || method === "HEAD"
      ? undefined
      : req.body !== undefined
        ? JSON.stringify(req.body)
        : undefined;
  if (body && !headers["content-type"]) {
    headers["content-type"] = "application/json";
  }

  let lastStatus = 502;
  let lastText = '{"error":"Fleet proxy failed"}';

  for (let i = 0; i < targets.length; i++) {
    const base = targets[i]!;
    const url = `${base}${pathWithQuery.startsWith("/") ? pathWithQuery : `/${pathWithQuery}`}`;
    try {
      const upstream = await fetch(url, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(12_000),
      });
      const text = await upstream.text();
      lastStatus = upstream.status;
      lastText = text;
      // Retry only first-host 404 (ID missing route → try Builder)
      if (upstream.status === 404 && i < targets.length - 1) {
        continue;
      }
      const ct = upstream.headers.get("content-type");
      if (ct) res.setHeader("content-type", ct);
      const rev = upstream.headers.get("x-progress-revision");
      if (rev) res.setHeader("x-progress-revision", rev);
      res.status(upstream.status).send(text);
      return;
    } catch {
      /* try next host */
    }
  }

  res.status(lastStatus).type("json").send(
    lastText.startsWith("{") ? lastText : JSON.stringify({ error: lastText }),
  );
}

// Auth — id.grudge-studio.com only (id-gateway → Railway). Do not hit apex portal.
router.use("/auth", (req, res) => {
  void proxy(req, res, [ID_HOST]);
});

// Builder character / account / wallet SSOT (Postgres, not id UI)
router.use("/characters", (req, res) => {
  void proxy(req, res, [BUILDER]);
});
router.use("/account", (req, res) => {
  void proxy(req, res, [BUILDER]);
});
router.use("/wallet", (req, res) => {
  void proxy(req, res, [BUILDER]);
});

export default router;
