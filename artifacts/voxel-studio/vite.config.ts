import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

// PORT/BASE_PATH normally come from the workflow/deploy env (artifact.toml
// [services.env]). Fall back to those same canonical values so `pnpm run build`
// also works from a plain shell (build validation).
const rawPort = process.env.PORT ?? "23231";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // Prefer local public assets; fall back to monorepo attached_assets if present
      "@assets": path.resolve(
        import.meta.dirname,
        process.env.VOXEL_STUDIO_ASSETS ?? "public/assets",
      ),
    },
    dedupe: ["react", "react-dom", "three"],
  },
  optimizeDeps: {
    // By default Vite crawls every .html file to detect deps, which pulls in the
    // throwaway design-reference/html-prototypes and aborts the dependency scan.
    // Restrict scanning to the real app entry.
    entries: ["index.html"],
    // The background-removal lib ships WASM/ONNX assets and is loaded lazily via
    // dynamic import; let Vite serve it as-is instead of pre-bundling.
    exclude: ["@imgly/background-removal"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          // three.js (plus its examples/jsm loaders) is by far the largest
          // dependency; isolate it so it caches independently of app code.
          if (id.includes("node_modules/three/")) return "three";
          // rapier3d-compat inlines its WASM as base64 (~2MB); it is only
          // reached via dynamic import() (PhysicsWorld.loadRapier) but name
          // its chunk explicitly so it stays isolated and cacheable.
          if (id.includes("node_modules/@dimforge/rapier3d-compat/"))
            return "rapier";
          return undefined;
        },
      },
    },
    // Remaining >500kB chunks are known and deliberate: "three" (~760kB, the
    // renderer itself, cached independently), "Studio" (~700kB, the whole
    // voxel engine, lazy-loaded per route), and "rapier" (~2.2MB base64 WASM,
    // loaded only when physics boots). Warn only if something outgrows the
    // largest of these.
    chunkSizeWarningLimit: 2300,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
