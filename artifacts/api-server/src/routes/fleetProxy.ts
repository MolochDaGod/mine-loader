/**
 * Fleet identity + character proxy on Mine-Loader API.
 *
 * Lets browsers call same-origin (or this Railway host) for:
 *   /api/auth/*      → id.grudge-studio.com (id-gateway)
 *   /api/characters* → Builder Postgres (grudge-api Railway)
 *   /api/account/*   → Builder
 *   /api/wallet*     → Builder
 *
 * Worlds / blocks stay on this service's DATABASE_URL.
 * JWT is Bearer-only — shared with Open via fleet token keys + id login.
 */
import { Router, type IRouter, type Request, type Response } from "express";
import { getConfig } from "../config/env";

const router: IRouter = Router();

function idHost(): string {
  try {
    return getConfig().grudgeIdUrl;
  } catch {
    return (process.env.GRUDGE_ID_URL || "https://id.grudge-studio.com").replace(/\/+$/, "");
  }
}

function builderHost(): string {
  try {
    return getConfig().grudgeBuilderApi;
  } catch {
    return (
      process.env.GRUDGE_BUILDER_API ||
      process.env.GRUDGE_GAME_DATA ||
      "https://grudge-api-production-0d46.up.railway.app"
    ).replace(/\/+$/, "");
  }
}

async function proxy(req: Request, res: Response, targets: string[]): Promise<void> {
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
      if (upstream.status === 404 && i < targets.length - 1) continue;
      const ct = upstream.headers.get("content-type");
      if (ct) res.setHeader("content-type", ct);
      const rev = upstream.headers.get("x-progress-revision");
      if (rev) res.setHeader("x-progress-revision", rev);
      res.setHeader("X-Grudge-Fleet-Proxy", base);
      res.status(upstream.status).send(text);
      return;
    } catch {
      /* try next */
    }
  }

  res
    .status(lastStatus)
    .type("json")
    .send(lastText.startsWith("{") ? lastText : JSON.stringify({ error: lastText }));
}

// Auth — id hub only
router.use("/auth", (req, res) => {
  void proxy(req, res, [idHost()]);
});

// Builder character / account / wallet (shared Postgres with Open / Warlords)
router.use("/characters", (req, res) => {
  void proxy(req, res, [builderHost()]);
});
router.use("/account", (req, res) => {
  const p = (req.path || req.url || "").split("?")[0];
  
  // Graceful degradation for recipes endpoint when Builder is missing it
  if (p === "/recipes" || p === "/recipes/check" || p.endsWith("/account/recipes") || p.endsWith("/account/recipes/check")) {
    // Intercept status() to handle 404s gracefully for recipes
    const originalStatus = res.status.bind(res);
    const originalSend = res.send.bind(res);
    let statusCode = 200;
    
    res.status = function(code: number) {
      statusCode = code;
      return originalStatus(code);
    };
    
    res.send = function(body?: unknown) {
      // If Builder returned 404 for recipes, return empty guest-safe response
      if (statusCode === 404) {
        if (req.method === "GET" && (p === "/recipes" || p.endsWith("/account/recipes"))) {
          return originalStatus(200).type("json").send(JSON.stringify({ recipeIds: [] }));
        } else if (req.method === "POST" && (p === "/recipes" || p.endsWith("/account/recipes"))) {
          const recipeIds = Array.isArray(req.body?.recipeIds)
            ? req.body.recipeIds.filter((id: unknown): id is string => typeof id === "string")
            : [];
          return originalStatus(200).type("json").send(JSON.stringify({ recipeIds }));
        } else if (req.method === "POST" && (p === "/recipes/check" || p.endsWith("/account/recipes/check"))) {
          return originalStatus(200).type("json").send(JSON.stringify({ known: false, allowed: true }));
        }
      }
      return originalSend(body);
    };
  }
  
  void proxy(req, res, [builderHost()]);
});
router.use("/wallet", (req, res) => {
  void proxy(req, res, [builderHost()]);
});

export default router;
