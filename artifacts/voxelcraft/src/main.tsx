import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import {
  installConsoleNoiseFilter,
  probeFleetConnections,
} from "./lib/consoleNoiseFilter";
import { bootstrapFleetCache } from "./lib/fleetCache";

// Wallet extensions inject inpage.js and spam "Channel secret not available yet".
// Filter that noise first so real fleet / game errors are visible.
installConsoleNoiseFilter();

document.documentElement.classList.add("dark");

createRoot(document.getElementById("root")!).render(<App />);

// Async: confirm Realms + Codex rewrites (not crypto wallet channels)
void probeFleetConnections();

// World/asset deploy epoch + optional ?clearCache=1|all
void bootstrapFleetCache().then((r) => {
  if (r.queryClear || r.sync?.changed) {
    console.info(
      "[fleet-cache]",
      r.queryClear ? "query clear" : "epoch sync",
      r.sync?.epoch || "",
    );
  }
});
