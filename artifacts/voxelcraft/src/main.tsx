import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import {
  installConsoleNoiseFilter,
  probeFleetConnections,
} from "./lib/consoleNoiseFilter";

// Wallet extensions inject inpage.js and spam "Channel secret not available yet".
// Filter that noise first so real fleet / game errors are visible.
installConsoleNoiseFilter();

document.documentElement.classList.add("dark");

createRoot(document.getElementById("root")!).render(<App />);

// Async: confirm Realms + Codex rewrites (not crypto wallet channels)
void probeFleetConnections();
