import { createServer } from "node:http";
import { ensureBlockCatalog } from "@workspace/db";
import app from "./app";
import { logger } from "./lib/logger";
import { attachWorldServer } from "./world/server";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Host the Express app on a raw HTTP server so we can also serve the realtime
// persistent-world WebSocket on the same port (it shares the `/api` proxy route).
const server = createServer(app);
attachWorldServer(server);

// Idempotent, count-gated reference-data seed: a fresh/partial production DB
// self-heals the 250-block catalog on boot without a manual seed step. Runs
// non-blocking so a slow DB never delays listen / the health probe.
void ensureBlockCatalog()
  .then(({ seeded, count }) => {
    logger.info(
      { seeded, count },
      seeded ? "Block catalog seeded" : "Block catalog already present",
    );
  })
  .catch((err) => {
    logger.error({ err }, "Failed to ensure block catalog");
  });

server.listen(port, () => {
  logger.info({ port }, "Server listening");
});

server.on("error", (err) => {
  logger.error({ err }, "Error listening on port");
  process.exit(1);
});
