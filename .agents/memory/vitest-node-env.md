---
name: Vitest React.act failure under NODE_ENV=production
description: Why RTL tests throw "React.act is not a function" in this repo and the fix.
---

# "React.act is not a function" in vitest

The Replit environment exports `NODE_ENV=production` globally. Vitest only DEFAULTS `NODE_ENV` to `test` when it is unset — it does not override an existing value. So tests ran with `NODE_ENV=production`, which makes `require("react")` resolve React's **production** build. React's `act` is exported ONLY from the development build (`exports.act` is dev-only), so `React.act` is `undefined` and `@testing-library/react`'s act-compat falls back to the deprecated `react-dom/test-utils` path → "React.act is not a function".

**Fix:** pin `NODE_ENV=test` in the test script itself (e.g. `"test": "NODE_ENV=test vitest run"`) so it's set before vitest starts and inherited by workers, overriding the ambient `production`. Setting it only in vitest config is unreliable because the dep optimizer prebundles react with the ambient env.

**How to apply:** any new artifact with React + @testing-library tests in this repo must set `NODE_ENV=test` in its `test` script, or it will hit the same act error.

## Same root cause: `import.meta.env.DEV` is FALSE in the Vite dev server

Because the ambient `NODE_ENV=production` leaks into Vite, `import.meta.env.DEV` is `false` and `PROD` is `true` **even when serving via `vite dev`** in this environment. Any "dev-only" client instrumentation gated on `import.meta.env.DEV` silently never runs in the preview/browser tests.

**Fix:** gate debug/observability code on an opt-in localStorage flag instead (pattern used: `voxelrealms.debug.eq === "1"`, checked alongside `DEV`). Browser test agents seed the flag before loading the page.
