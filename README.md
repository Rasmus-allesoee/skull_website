# Skull Collection

Skull Collection is a visual-first online natural-history museum for animal skulls. It will combine consistent multi-angle photography with taxonomy, measurements, specimen provenance, preparation records, maps, and cited identification notes.

**Current milestone:** v1.1.0 is released at <https://github.com/Rasmus-allesoee/skull_website/releases/tag/v1.1.0> and deployed at <https://skullwebsite-xi.vercel.app>. It adds the standalone `/compare` workbench and the owner-approved preparation-guide refinement; the exact tag target and verification evidence are recorded in [docs/project_status.md](docs/project_status.md).

Start at `/`, browse the catalog at `/species`, compare calibrated skull views at `/compare`, explore public specimen locations at `/map`, inspect the measurement reference at `/methodology`, open the full beginner preparation guide at `/guides/skull-preparation`, or follow the static taxonomy from `/taxonomy/class/mammals` or `/taxonomy/class/birds`. Published taxon displays include `/species/raccoon-dog` and `/species/razorbill`; exact physical records use nested URLs such as `/species/harbour-seal/specimens/SPEC-0013`.

## Project principles

- Photography leads; specialist information is progressively disclosed.
- Species are the primary browsing unit, while every physical specimen receives a stable nested URL.
- Scientific, English, and Danish names are searchable even though the interface is English.
- Primary collection content stays human-editable in two linked CSV files; reviewed MDX and media/reference declarations compile with it into validated typed build artifacts.
- Mammal, bird, and fallback measurement profiles share the canonical specimen CSV while rendering only applicable rows and class-aware comparison matrices.
- Measurement methodology uses a separate validated definition/overlay reference model and never becomes a parallel specimen-value table.
- Known content is statically prerendered and remains useful before interactive JavaScript loads.
- Missing, uncertain, and genus-level data is represented honestly.
- Archival image masters and private working data never enter the public repository.

The approved scope and experience are specified in [docs/project_overview.md](docs/project_overview.md). The implementation sequence lives in [docs/implementation_plan.md](docs/implementation_plan.md), and the current checkpoint is in [docs/project_status.md](docs/project_status.md). Maintained feature plans are indexed in [docs/plans/README.md](docs/plans/README.md); material architectural decisions remain in [docs/decisions/](docs/decisions/README.md). The [specimen 3D viewer](docs/plans/3d-specimen-viewer.md) is implemented locally on its feature branch; the draft pilot remains excluded from ordinary builds until free asset publication and live delivery verification.

## Technology baseline

- Node.js `24.x` LTS (local validation baseline `24.18.0`)
- pnpm `11.21.0`
- Next.js `16.3.4` with the App Router
- React `19.2.8`
- Three.js `0.187.0`, React Three Fiber `9.8.2`, and React Postprocessing `3.2.2`, loaded only after explicit activation on a specimen's 3D route
- strict TypeScript
- Orama `3.1.18` for the build-generated, browser-side catalog index
- MapLibre GL JS `5.7.3` with OpenFreeMap vector styles, loaded only on `/map`
- Tailwind CSS 4 with semantic CSS variables
- Zod, csv-parse, gray-matter, and Sharp for the build-time content/media pipeline
- self-hosted Newsreader and IBM Plex Sans
- Vitest, Testing Library, axe, and Playwright
- GitHub Actions CI and Vercel preview/production deployment

Versions are exact where reproducibility or framework compatibility matters. Dependency updates are reviewed through pull requests rather than silently floating.

## Getting started

### Prerequisites

Install the exact Node version declared in `.nvmrc` or `.node-version`. Then enable the package manager declared in `package.json`:

```bash
corepack enable
corepack install
```

Verify the toolchain:

```bash
node --version
pnpm --version
```

Expected output begins with `v24.18.0` and `11.21.0`.

### Install and run

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open <http://localhost:3000>.

Use `pnpm models:preview` in place of `pnpm dev` when reviewing the unpublished hare model. See [local 3D review](#review-the-draft-locally).

### Test on another device

For a phone or tablet on the same network, expose the development server:

```bash
pnpm dev:network
```

On macOS, find the computer's active LAN IPv4 address (commonly with `ipconfig getifaddr en0`) and open `http://<mac-lan-ip>:3000` on the device. `0.0.0.0` is the server bind address, not a client URL. The development configuration permits only loopback plus the host's currently detected private IPv4 addresses so Next.js hot reload does not enter a cross-origin reload loop. For the most production-like device check, use `pnpm preview:network` instead.

### Quality commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Start the local development server |
| `pnpm models:preview` | Review the draft hare model with the website and its local assets started together |
| `pnpm dev:network` | Start development on the local network for phone/tablet testing |
| `pnpm preview:network` | Build and serve the production app on the local network |
| `pnpm build` | Compile content and create the production Next.js build |
| `pnpm start` | Serve the production build |
| `pnpm content:build` | Validate and compile canonical sources into ignored `.generated/` artifacts |
| `pnpm validate:content` | Validate CSV, MDX, links, taxonomy evidence, rights, and publication invariants |
| `pnpm validate:media` | Validate declared public WebP files, metadata, alpha, dimensions, naming, and bounds |
| `pnpm test:fixtures` | Confirm intentionally invalid representative records fail actionably |
| `pnpm media:stage:phase2` | Copy only the approved six local Phase 2 PNGs into ignored canonical staging names |
| `pnpm media:stage:phase3.1` | Copy the explicit 104-image Phase 3.1 review map from ignored local sources into ignored canonical staging names |
| `pnpm media:process` | Build and validate public sRGB WebP derivatives from canonical staged PNGs |
| `pnpm media:process:reference` | Rebuild a declared public comparison-reference WebP from its ignored local source |
| `pnpm media:verify:methodology-sources` | Verify all five annotated/raw measurement pairs, identity registration, and encoded overlay positions |
| `pnpm media:process:methodology` | Rebuild and validate the five metadata-stripped measurement-reference WebPs from ignored raw sources |
| `pnpm media:process:home` | Rebuild and validate the owner-authorized metadata-stripped Home thumbnail WebPs from ignored staging |
| `pnpm migration:audit` | Verify the reviewed Phase 6 raw-export fingerprints, complete row dispositions, and media coverage |
| `pnpm comparison:audit` | Report calibrated comparison eligibility and explicit missing-view reasons |
| `pnpm migration:prepare` | Generate and fully validate an ignored proposed specimen CSV plus field-level diff without changing canonical content |
| `pnpm taxonomy:refresh -- --taxon-id TAX-0001 --dry-run` | Query GBIF explicitly without changing curated taxonomy or writing a snapshot |
| `pnpm lint` | Run ESLint with the Next.js and repository rules |
| `pnpm typecheck` | Run TypeScript without emitting files |
| `pnpm format:check` | Verify formatting without modifying files |
| `pnpm test` | Run unit and component tests once |
| `pnpm test:watch` | Run Vitest in watch mode |
| `pnpm test:e2e` | Run static-route, gallery, responsive, no-JS, performance, and accessibility journeys |
| `pnpm check` | Run the local non-browser CI checks |

`pnpm build` currently requests Next.js's supported webpack compiler explicitly. The Phase 2 Turbopack production build did not terminate reliably in the pinned local environment; the deterministic webpack build passed locally and is the CI contract until a focused toolchain update proves that workaround unnecessary.

## Specimen 3D maintenance and local review

The [3D implementation plan](docs/plans/3d-specimen-viewer.md) owns the fidelity policy, calibration workflow, experiments, performance evidence, and external publication gates. A model has one active declaration in `content/models/`; it is separate from the specimen's photographs and measurement CSV. Source GLBs, texture experiments, upload directories, and benchmark artifacts stay ignored. An ordinary build validates declarations and posters offline; it never needs the large source files or a live asset host.

### Review the draft locally

SPEC-0007 is still a draft. A plain `pnpm content:build` followed by `next dev` excludes it, so the catalog has zero eligible models and the dedicated model URL returns 404. After the usual Node and dependency setup, stop the current development server with Ctrl+C and run this from the repository:

```bash
pnpm models:preview
```

This verifies the prepared asset, compiles the selected draft into the local catalog, and starts the site at `127.0.0.1:3000` and its asset server at `127.0.0.1:4317`. Ctrl+C stops both. Browse [3D in the catalog](http://127.0.0.1:3000/species?models=1) or [the hare specimen gallery](http://127.0.0.1:3000/species/european-hare/specimens/SPEC-0007). Select the final **3D model** thumbnail for inline inspection or use the gallery heading’s **3D** link for the dedicated viewer. Drag from a skull detail to rotate around it, and use the gear to open all inspection settings. This preview works in a browser on the same computer. Use one site server per checkout because builds share generated content. The draft remains unpublished.

### Prepare and verify the asset

For the supplied full-quality hare pilot, prepare the reviewed source and upload directory explicitly:

```bash
pnpm models:inspect -- --specimen SPEC-0007
pnpm models:prepare -- --specimen SPEC-0007
pnpm validate:models
pnpm models:assets:prepare
pnpm models:assets:publish -- --dry-run
```

Preparation removes embedded JPEG metadata without recompressing its pixels or changing geometry. It records hashes proving those invariants and extracts geometry/material/UV/texture statistics into the model declaration. A source-photograph count is curated only when known; preparation preserves it. No texture or geometry reduction is automatic. The pilot's original JPEG is selected; KTX2 experiments are not publishable until a CSP-compatible Basis transcoder is integrated and tested. Do not add `unsafe-eval` to enable the bundled transcoder.

To review the draft in a production build, run the allowlisted asset server in one terminal:

```bash
pnpm models:serve
```

In another terminal, build and start with deliberate loopback preview enabled:

```bash
MODEL_PREVIEW=1 MODEL_ASSET_ORIGIN=http://127.0.0.1:4317 pnpm build
MODEL_PREVIEW=1 MODEL_ASSET_ORIGIN=http://127.0.0.1:4317 pnpm start --hostname 127.0.0.1 --port 3000
```

Open <http://127.0.0.1:3000/species/european-hare/specimens/SPEC-0007/3d>. The photograph appears first; **Load 3D model** starts the renderer and model download. Run `pnpm exec playwright test tests/e2e/model-viewer.spec.ts --project=chromium` against that build for the full pilot browser gate. Stop the server before rebuilding; preview and normal builds share ignored generated manifests. `MODEL_PREVIEW` is rejected on Vercel.

For agent-operated orientation and scale maintenance, stop both preview servers, then run `pnpm models:calibrate -- --specimen SPEC-0007`. This starts the local inspector and asset server together. Preserve the imported glTF transforms, orient dorsal +Y/anterior +X, pick the two canonical skull-length endpoints, confirm them, and export the calibration JSON. Apply it with `pnpm models:apply-calibration -- --specimen SPEC-0007 --file /absolute/path/SPEC-0007-calibration.json`. The source hash must match. The compiler derives uniform scale from the specimen's current recorded measurement, rather than storing a second length value or using bounding-box length.

Orientation maintenance can include three reviewed non-collinear midline points as `orientationReference` in the source-linked calibration export. Align their plane to XY and retain the independent scale landmarks. The compiler validates that evidence; frontal viewing centres on it. An existing reference is retained unless explicitly replaced or cleared with `null`; a conflicting rotation fails validation. Reload the browser after renderer/calibration edits in development, since hot refresh can retain disposed native graphics objects. Production verification uses a clean production build.

External delivery is prepared under `.staging/models/`: `release.json` lists exact paths/hashes, `asset-host/` contains only reviewed resources and `_headers`, and `wrangler.json` has only static assets, an included `workers.dev` hostname, and no custom script or billable bindings. After the owner reviews that exact release and authorizes a **Workers Free** account/publication, the explicit publication command requires its inventory fingerprint:

```bash
pnpm models:assets:publish -- --release <reviewed-inventory-hash> --confirm-free-account
pnpm models:assets:verify -- --origin https://<verified-free-host>.workers.dev
pnpm models:assets:promote -- --specimen SPEC-0007
```

Verify bytes, MIME, CORS, immutable caching, and real 404s before promotion. Commit the promoted declaration through the normal release workflow; asset publication does not deploy the website. Retain approved packages outside Git and retain their published paths in `content/model-assets.json` so new asset deployments preserve production, preview, and rollback references. Never enable a paid plan or storage binding. Later specimens follow the same declaration/source-recipe/calibration workflow; see plan section 15.

## Repository map

```text
src/                 Next.js routes, museum/Home/catalog/exhibit/methodology UI, domain/compiler, and data loading
content/             canonical CSV, cited MDX, Home/media/reference/methodology declarations, taxonomy snapshots
public/media/        curated validated WebP specimen, Home, comparison, and methodology derivatives
scripts/             content, taxonomy, fixture, staging, and image tooling
tests/e2e/           browser and accessibility journeys
docs/                canonical product, design, architecture, and status docs
.github/              CI, issue forms, PR template, and dependency updates
agent_context/        planning context and local-only source/staging material
```

Generated `.generated/` collection/search/map output and `public/generated/` search output, local `.staging/`, browser artifacts, dependencies, and private source material are ignored and replaceable.

## Documentation reading order

1. [AGENTS.md](AGENTS.md) — mandatory repository entrypoint and working rules
2. [docs/project_status.md](docs/project_status.md) — current phase and exact next action
3. [docs/project_overview.md](docs/project_overview.md) — product and page specification
4. [docs/architecture.md](docs/architecture.md) — technical boundaries and data flow
5. [docs/content_data_model.md](docs/content_data_model.md) — content, taxonomy, and media contracts
6. [docs/design_system.md](docs/design_system.md) — visual and interaction rules
7. [docs/implementation_plan.md](docs/implementation_plan.md) — phased delivery plan and gates
8. [docs/competitive_audit.md](docs/competitive_audit.md) — reference-site evidence
9. [docs/phase_3_1_migration_audit.md](docs/phase_3_1_migration_audit.md) — accepted/blocked review-slice records and transformations
10. [docs/interactive_taxonomic_tree.md](docs/interactive_taxonomic_tree.md) — current taxonomy foundations and dedicated Phase 3.3 plan
11. [docs/decisions/](docs/decisions/) — accepted architecture decisions

The original approved plan remains in `agent_context/website_plan_from_planmode.md` as historical source context. Canonical implementation guidance belongs in `docs/`; contradictory guidance must be resolved and recorded rather than guessed.

## Content and image safety

`agent_context/skulls_meta.csv` is an incomplete illustrative draft. `agent_context/skull_images_clean/` contains local source/staging images. `agent_context/metadata_csv/` contains partial spreadsheet exports supplied while designing the class-aware measurement model. `agent_context/measurement_page/` contains raw and annotated methodology sources plus migration wording. The owner-authorized Home thumbnail sources remain staging input. These paths and files must not be published directly or read by a normal application build.

The canonical content system includes:

- `content/taxa/taxa.csv` for taxonomic identities, names, hierarchy, and publication state;
- `content/specimens/specimens.csv` for physical specimens, provenance, measurements, condition, observation fields, preparation, and rights;
- `content/references/*.json` for reviewed comparison-reference identity, measurements, orientation, asset metadata, and approximate-value semantics;
- `content/methodology/measurement-definitions.csv` and `measurement-reference.json` for the 21 definition rows and registered five-view overlay/media model;
- `content/home/home-media.json` for the owner-authorized Home-only thumbnail derivative declarations;
- review-gated MDX for future cited editorial profiles and guides; and
- `public/media/specimens/` for validated derivatives named `{specimen-id}__{view}.webp`, `public/media/references/` for validated comparison assets, `public/media/methodology/` for the five unannotated reference derivatives, and `public/media/home/` for declared Home editorial media.

Phase 6 advanced the compiled contract to schema version 5 and completed the audit of 22 taxon, 52 specimen, 12 bird-measurement, and 104 source-image records. The owner-approved canonical sheet retains 15 published taxa and 18 published specimens, exact missing-tooth counts, class-aware measurements, and a validated `species_name + specimen_id_raw` review crosswalk beside immutable public IDs. Thirty-one source specimens remain deferred for missing reviewed media and three are rejected; raw exports/PNG masters remain ignored. The 67-document search and 18-record map projections compile only from canonical content. See the [complete migration audit](docs/phase_6_migration_audit.md).

See [docs/content_data_model.md](docs/content_data_model.md) before editing any future content source.

## Git and GitHub workflow

The initial foundation is bootstrapped on `main`. Subsequent work uses focused branches named `agent/<short-description>`, conventional commit titles with prefixes, and draft pull requests. Title-only commits are reserved for small, single-purpose changes whose titles fully explain them; commits that change several meaningful things or need more explanation include a body describing the important non-obvious changes and why. Every phase ends with its acceptance gate verified and a checkpoint recorded in `docs/project_status.md`. See [CONTRIBUTING.md](CONTRIBUTING.md) for the commit-body guidance.

Do not commit secrets, raw workbooks, archival Affinity/PSD files, private notes, EXIF/GPS-bearing masters, generated build output, or dependency folders.

## Deployment

Vercel is the hosting target. Pull requests receive Preview deployments and `main` is the only production source. The v1.0.1 release adds production-only Vercel Web Analytics page views through `@vercel/analytics`; local and Preview builds do not send analytics, no custom events or advertising are configured, and query parameters are removed from tracked URLs. The assigned Vercel domain remains the public URL, with `NEXT_PUBLIC_SITE_URL` controlling canonical public metadata. See the public [privacy and analytics notice](/privacy).

## Rights and licence

Source code is licensed under the [MIT License](LICENSE). Photographs, written content, specimen metadata, and other collection material are not covered by MIT; see [RIGHTS.md](RIGHTS.md). Do not assume that public repository access grants reuse rights to collection material.

## Contributing

Repository development guidance is in [CONTRIBUTING.md](CONTRIBUTING.md). Public specimen contributions are a later product workflow and will initially use a requirements guide plus direct contact—not anonymous uploads.

### Preparation guide maintenance

The full page system and source decisions are documented in [docs/skull_preparation_guide.md](docs/skull_preparation_guide.md). Edit its reviewed MDX and media declaration under `content/guides/`. Run `pnpm media:process:preparation` only when deliberately promoting the owner-authorized ignored source images; the command applies deterministic size/quality fallbacks and writes only curated public derivatives. `pnpm check` and `pnpm build` validate/use those derivatives without the ignored masters.
