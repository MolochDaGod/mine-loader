import express, {
  type Express,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

// Behind Replit's reverse proxy: trust the forwarded headers so `req.ip` reflects
// the real client IP. Without this, every request appears to come from the proxy
// and the per-IP rate limiters (npc/worlds) would throttle ALL users together.
app.set("trust proxy", true);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
// Fleet CORS — Bearer JWT from Open / SPA / Replit / id hub. Credentials optional.
const FLEET_ORIGIN_RE =
  /^https:\/\/([a-z0-9-]+\.)*(grudge-studio\.com|vercel\.app|replit\.app|replit\.dev|repl\.co|puter\.site|puter\.work|railway\.app)(:\d+)?$/i;
app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (origin.startsWith("http://localhost") || origin.startsWith("http://127.0.0.1")) {
        return cb(null, true);
      }
      if (FLEET_ORIGIN_RE.test(origin)) return cb(null, origin);
      // Dev / unknown: allow (Bearer is the real gate)
      return cb(null, true);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Session-Token",
      "If-Match",
      "X-Progress-Revision",
      "X-Requested-With",
    ],
    exposedHeaders: ["X-Progress-Revision", "ETag", "X-Grudge-Fleet-Proxy"],
  }),
);
// Worlds can carry large authored scenes; allow up to ~3 MB (route enforces a
// tighter ~2 MB cap on the world data itself).
app.use(express.json({ limit: "3mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

// Unknown routes return a clean JSON 404 instead of Express's default HTML page.
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Not Found" });
});

// Global error handler: catches anything thrown (incl. async errors, which
// Express 5 forwards here automatically) so we never leak a stack trace to the
// client. The full error is logged with the request context for debugging.
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  req.log.error({ err }, "Unhandled request error");
  if (res.headersSent) {
    return next(err);
  }
  res.status(500).json({ error: "Internal Server Error" });
});

export default app;
