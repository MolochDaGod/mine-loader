import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import {
  installConsoleNoiseFilter,
  probeFleetConnections,
} from "./lib/consoleNoiseFilter";
import { bootstrapFleetCache } from "./lib/fleetCache";
import { setBaseUrl } from "@workspace/api-client-react";
import { REALMS_API_ORIGIN } from "./lib/grudgeAuth";

// Wallet extensions inject inpage.js and spam "Channel secret not available yet".
// Filter that noise first so real fleet / game errors are visible.
installConsoleNoiseFilter();

document.documentElement.classList.add("dark");

try {
  const api =
    new URLSearchParams(window.location.search).get("api") || REALMS_API_ORIGIN;
  setBaseUrl(api);
} catch {
  setBaseUrl(REALMS_API_ORIGIN);
}

const rootEl = document.getElementById("root")!;
const root = createRoot(rootEl);

/**
 * Boot gate: finish ?clearCache / stamp epoch BEFORE mounting the game.
 * Otherwise generate() races clearModelTemplateCache mid-load and freezes at
 * ~85% ("APPLYING BUILDINGS & SCENE") forever.
 */
void (async () => {
  try {
    const r = await bootstrapFleetCache();
    if (r.queryClear || r.sync?.changed) {
      console.info(
        "[fleet-cache]",
        r.queryClear ? "query clear" : "epoch sync",
        r.sync?.epoch || "",
      );
    }
    // Drop clearCache from the URL so a refresh doesn't wipe again mid-session
    try {
      const url = new URL(globalThis.location.href);
      if (url.searchParams.has("clearCache")) {
        url.searchParams.delete("clearCache");
        globalThis.history.replaceState({}, "", url.toString());
      }
    } catch {
      /* ignore */
    }
  } catch (e) {
    console.warn("[fleet-cache] bootstrap failed (continuing)", e);
  }
  root.render(<App />);
  // Async: confirm Realms + Codex rewrites (not crypto wallet channels)
  void probeFleetConnections();
})();
