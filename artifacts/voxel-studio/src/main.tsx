import { createRoot } from "react-dom/client";
import { setBaseUrl } from "@workspace/api-client-react";
import App from "./App";
import "./index.css";

document.documentElement.classList.add("dark");

// The shared reverse proxy that routes "/api" to the API server lives on the
// host's default web port. When the app is embedded on a non-standard port
// (e.g. the workspace canvas/preview iframe at :3000), root-relative "/api"
// requests hit that port instead of the proxy and 404. Point API calls back at
// the default-port origin of the same host so they always reach the proxy.
{
  const { protocol, hostname, port } = window.location;
  if (port && port !== "80" && port !== "443") {
    setBaseUrl(`${protocol}//${hostname}`);
  }
}

createRoot(document.getElementById("root")!).render(<App />);
