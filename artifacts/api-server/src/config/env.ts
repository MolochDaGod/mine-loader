/**
 * Central, validated configuration for the api-server.
 *
 * Every environment variable the server depends on is read and checked in ONE
 * place at boot, so a misconfigured deploy fails fast with a single, clear
 * message listing everything that's wrong — instead of a confusing crash deep
 * in some unrelated module on the first request.
 */

export interface AppConfig {
  /** "development" | "production" | "test" (defaults to "development"). */
  nodeEnv: string;
  isProduction: boolean;
  /** Port the HTTP + WebSocket server listens on (injected by the workflow). */
  port: number;
  /** Postgres connection string. */
  databaseUrl: string;
  /** pino log level. */
  logLevel: string;
  /** Public base URL for CDN-hosted block/asset images (optional). */
  objectStoragePublicUrl: string | null;
}

/**
 * Validate + read configuration from an env bag (defaults to `process.env`).
 * Collects ALL problems before throwing so one boot surfaces every issue.
 * Exported (not just the singleton) so it can be unit-tested with a fake env.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const errors: string[] = [];

  const rawPort = env["PORT"];
  if (!rawPort || rawPort.trim() === "") {
    errors.push("PORT is required but was not set");
  }
  const port = Number(rawPort);
  if (rawPort && (Number.isNaN(port) || port <= 0)) {
    errors.push(`PORT must be a positive number (got "${rawPort}")`);
  }

  const databaseUrl = env["DATABASE_URL"];
  if (!databaseUrl || databaseUrl.trim() === "") {
    errors.push("DATABASE_URL is required but was not set");
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid api-server configuration:\n  - ${errors.join("\n  - ")}`,
    );
  }

  const nodeEnv = env["NODE_ENV"] ?? "development";

  return {
    nodeEnv,
    isProduction: nodeEnv === "production",
    port,
    databaseUrl: databaseUrl as string,
    logLevel: env["LOG_LEVEL"] ?? "info",
    objectStoragePublicUrl: env["OBJECT_STORAGE_PUBLIC_URL"] ?? null,
  };
}

let cached: AppConfig | null = null;

/**
 * The validated singleton config, resolved lazily on first access (not at import
 * time) so importing this module is side-effect-free — tests can import
 * `loadConfig` with a fake env without the real env being validated/thrown on.
 */
export function getConfig(): AppConfig {
  return (cached ??= loadConfig());
}
