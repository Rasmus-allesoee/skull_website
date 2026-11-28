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

Use `pnpm models:preview` in place of `pnpm dev` when reviewing the draft 3D catalog. See [local 3D review](#review-the-draft-locally).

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
| `pnpm models:preview` | Review prepared draft models with the website and its local assets started together |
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

The [3D implementation plan](docs/plans/3d-specimen-viewer.md) owns model fidelity, calibration, experiments, and the publication process. Each model has one active declaration in `content/models/`. It references a published taxon and can link to a confirmed specimen later. Source GLBs, texture experiments, upload folders, and browser evidence stay ignored. Ordinary builds validate declarations and posters offline.

### Review the draft locally

The initial four scans are drafts. Ordinary builds show models only after verified publication. After the usual Node and dependency setup, stop the current development server with Ctrl+C and run this from the repository.

```bash
pnpm models:preview
```

This verifies the prepared packages, compiles the drafts, and starts the website and assets on loopback ports 3000 and 4317. Ctrl+C stops both. Open the [3D catalog](http://127.0.0.1:3000/3d) for all four models or [Species in 3D mode](http://127.0.0.1:3000/species?models=1) for specimen-linked scans. Specimen galleries with a model show it as the second thumbnail: a turnable preview that loads the inline viewer on click. To preview one draft, use `pnpm models:preview --model SPEC-0008`. Run one site server per checkout because builds share generated content.

### Prepare and verify the asset

For the supplied full-quality hare pilot, prepare the reviewed source and upload directory explicitly:

```bash
pnpm models:inspect --model SPEC-0007
pnpm models:prepare --model SPEC-0007
pnpm validate:models
pnpm models:assets:prepare --all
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

Open [the local 3D catalog](http://127.0.0.1:3000/3d). The render appears first. **Load 3D model** starts the renderer and download. Run `pnpm exec playwright test tests/e2e/model-viewer.spec.ts --project=chromium` against that build. Stop the server before rebuilding because preview and normal builds share ignored generated manifests. Draft preview is loopback-only.

For orientation and scale maintenance, stop the preview and run `pnpm models:calibrate --model SPEC-0008`. Use `--all` in place of `--model SPEC-0008` to prepare several drafts during one inspector session. Open the model viewer and orient dorsal +Y and anterior +X. When the specimen has a recorded length, pick and verify the two canonical skull-length endpoints and choose **Export calibration**. For a pending record, use **Export orientation**. Apply the source-linked file with `pnpm models:apply-calibration --model SPEC-0008 --file /absolute/path/SPEC-0008-calibration.json`. The compiler derives uniform scale from the current specimen measurement.

To render a poster and its card turntable, keep `pnpm models:preview` running (all drafts) and run `pnpm models:turntable --model SPEC-0008` or `--all` in a second terminal. Avoid editing files during the capture, because a dev-server reload interrupts it. The command captures 36 frames from the viewer with the shared camera, writes the frame 0 poster and the 6 × 6 WebP sheet with metadata removed, and records the sheet's layout and hash in the declaration. Lossless frame 0 review copies go to ignored `.staging/models/turntables/`. Run `pnpm content:build` with the preview environment, or restart the preview, to see the new data. The local inspector can open a new draft during this step. For an independent model, use its `MODEL-####` ID and `/3d/{modelId}` path. After the owner confirms a corresponding published specimen, fill in `specimenId` and use its exact length for calibration. The model ID, source recipe, and asset path carry forward.

Orientation maintenance can include three reviewed non-collinear midline points as `orientationReference` in the source-linked calibration export. Align their plane to XY and retain the independent scale landmarks. The compiler validates that evidence; frontal viewing centres on it. An existing reference is retained unless explicitly replaced or cleared with `null`; a conflicting rotation fails validation. Reload the browser after renderer/calibration edits in development, since hot refresh can retain disposed native graphics objects. Production verification uses a clean production build.

External delivery is prepared under `.staging/models/`: `release.json` lists exact paths/hashes, `asset-host/` contains only reviewed resources and `_headers`, and `wrangler.json` has only static assets, an included `workers.dev` hostname, and no custom script or billable bindings. After the owner reviews that exact release and authorizes a **Workers Free** account/publication, the explicit publication command requires its inventory fingerprint:

```bash
pnpm models:assets:publish -- --release <reviewed-inventory-hash> --confirm-free-account
pnpm models:assets:verify -- --origin https://<verified-free-host>.workers.dev
pnpm models:assets:promote --model SPEC-0007
```

Verify bytes, MIME, CORS, immutable caching, and real 404s before promoting each approved model ID. Commit the promoted declarations through the normal website release workflow. Keep approved packages outside Git and retain their published paths in `content/model-assets.json` for production, preview, and rollback references. Use Workers Free with static assets only. Later skulls follow the same declaration and calibration workflow in plan section 15.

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
