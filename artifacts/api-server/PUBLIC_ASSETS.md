# Grudge Studio — Public Asset Distribution API

A public, **read-only, no-auth** API for discovering and fetching Grudge
Studio's game assets — block textures/icons, 3D models, and tools/weapons —
together with their metadata, so outside developers can pull them into their own
projects. Access is fully open; it is **rate-limited, not key-gated**.

Use of the assets is governed by the **Grudge Studio Asset License** (a
placeholder today — see `LICENSE-ASSETS.md` and `GET /api/assets/license`).

All routes are served by the existing api-server under `/api/assets`, isolated
from the game/internal routes. The contract is OpenAPI-first
(`lib/api-spec/openapi.yaml`) and every JSON response is output-validated with
the generated Zod schemas.

---

## Base URL

- Production: `https://<your-deployment-domain>/api`
- Dev (through the Replit proxy): `http://localhost:80/api`

## Concepts

Every asset has a stable **id** of the form `<kind>:<key>`:

| kind    | example id                       | source                          | format    |
| ------- | -------------------------------- | ------------------------------- | --------- |
| `block` | `block:iron-vein`                | block catalog (Postgres) + R2   | `png`     |
| `model` | `model:cat`, `model:villager0`   | model catalog (shared lib)      | `glb/fbx` |
| `tool`  | `tool:axe_wood`, `tool:longbow`  | tool/weapon catalog (shared lib)| `glb/obj` |

A **DistributableAsset** looks like:

```json
{
  "id": "model:cat",
  "kind": "model",
  "category": "animal",
  "name": "Cat",
  "format": "glb",
  "relPath": "animals/Cat.glb",
  "downloadUrl": "https://assets.grudge-studio.com/animals/Cat.glb",
  "sizeBytes": 220328,
  "tags": ["model", "animal", "glb"],
  "license": "grudge-assets-1.0"
}
```

- `relPath` — path relative to the asset root / CDN bucket.
- `downloadUrl` — fully-qualified URL to fetch the file. Backed by the CDN when
  configured (R2 `assets.grudge-studio.com` for blocks; the asset CDN for
  models); otherwise falls back to the request origin's `/assets/...` path.
- `sizeBytes` — file size in bytes, or `null` if unknown.
- `license` — the license id; resolve the full terms via `/api/assets/license`.

---

## Endpoints

### `GET /api/assets` — list & filter

Returns matching assets plus facet values for building filter UIs.

Query parameters (all optional):

| param      | description                                                |
| ---------- | ---------------------------------------------------------- |
| `kind`     | `block` \| `model` \| `tool`                               |
| `category` | e.g. `animal`, `character`, `prop`, or a block category    |
| `format`   | e.g. `png`, `glb`, `fbx`, `obj`                            |
| `q`        | free-text match over name / id / tags                      |
| `limit`    | 1–2000                                                     |

```bash
curl "$BASE/assets?kind=model&category=animal&limit=50"
```

Response: `{ assets, total, kinds, categories, formats, license, version }`.

### `GET /api/assets/{id}` — a single asset

```bash
curl "$BASE/assets/model:cat"
```

`404` if the id is unknown.

### `GET /api/assets/manifest` — one-call manifest

The entire catalog in a single response (every asset + the license +
`version`/`generatedAt`), so a tool can mirror or import everything at once.

```bash
curl "$BASE/assets/manifest"
```

### `GET /api/assets/pack/{category}` — bulk category zip

Streams a `.zip` of every asset file in a category (matched against `kind` or
sub-category; trailing `s` is tolerated, e.g. `animals` → `animal`), bundled with
a `LICENSE.txt`. **Heavily rate-limited** and **size-capped at ~60 MB**; assets
beyond the cap are omitted. Returns binary (not exposed as a typed client hook).

```bash
curl -L "$BASE/assets/pack/animals" -o animals.zip
curl -L "$BASE/assets/pack/tools"   -o tools.zip
curl -L "$BASE/assets/pack/blocks"  -o blocks.zip
```

`404` if the category is unknown/empty.

### `GET /api/assets/license` — usage license

Returns the license object (`id`, `name`, `spdxId`, `url`, `summary`,
`attribution`, `terms`). **Currently a placeholder** — see `LICENSE-ASSETS.md`.

---

## Rate limits

Per client IP, fixed window (separate buckets):

- JSON endpoints (`/assets`, `/assets/{id}`, `/assets/manifest`,
  `/assets/license`): **120 requests / minute**.
- Zip packs (`/assets/pack/{category}`): **6 requests / minute**.

Over the limit → `429 { "error": "Too many requests" }`.

---

## Notes for maintainers

- **Single source of truth:** the model/tool catalogs live in the shared
  `@workspace/asset-catalog` lib (consumed by both the game engine and this API);
  blocks come from the `blocks` Postgres table. Adding/removing assets there
  flows through automatically.
- **Asset sizes:** `lib/asset-catalog/src/assetSizes.generated.json` is generated
  by `node lib/asset-catalog/scripts/build_asset_sizes.mjs`. Re-run it whenever
  asset files under `artifacts/voxelcraft/public/assets/` change.
- **Contract-first:** edit `lib/api-spec/openapi.yaml`, run
  `pnpm --filter @workspace/api-spec run codegen`, then update the route to the
  regenerated Zod schemas. Don't hand-edit generated files.
- **CDN config:** set `ASSET_CDN_BASE_URL` (or reuse `VITE_ASSET_BASE_URL`) for
  model/tool download URLs, and `OBJECT_STORAGE_PUBLIC_URL` for block images.
  Unset → URLs fall back to the request origin.
