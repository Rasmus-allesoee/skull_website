# Skull Collection

Skull Collection is a visual-first online natural-history museum for animal skulls. It will combine consistent multi-angle photography with taxonomy, measurements, specimen provenance, preparation records, maps, and cited identification notes.

**Current milestone:** [v1.3.0](https://github.com/Rasmus-allesoee/skull_website/releases/tag/v1.3.0) brings reviewed specimen contributions, contributor guides and source filters. [Project status](docs/project_status.md) records verification and next steps.

Start at `/`, browse the catalog at `/species`, compare calibrated skull views at `/compare`, explore public specimen locations at `/map`, switch between mammal (`/methodology`) and bird (`/methodology/birds`) measurement diagrams, open the full beginner preparation guide at `/guides/skull-preparation`, or follow the static taxonomy from `/taxonomy/class/mammals` or `/taxonomy/class/birds`. Start at `/contribute` for guides, terms and the form at `/contribute/submit`. See the [submission runbooks](docs/plans/specimen-submission-operations.md) for availability, recovery and privacy requests. While hosted intake is closed (`SUBMISSIONS_OPEN` unset or `closed`) it saves a `.zip` for `pnpm submissions:ingest`. With `SUBMISSIONS_OPEN=open` or `owner` it confirms the email with a code and sends the submission, and `/contribute/status` shows its progress. Locally, intake uses ignored `.staging/intake-local/`, Cloudflare's Turnstile test keys and a code shown on the page. Published taxon displays include `/species/raccoon-dog` and `/species/razorbill`; exact physical records use nested URLs such as `/species/harbour-seal/specimens/SPEC-0013`.

## Project principles

- Photography leads; specialist information is progressively disclosed.
- Species are the primary browsing unit, while every physical specimen receives a stable nested URL.
- Scientific, English, and Danish names are searchable even though the interface is English.
- Primary collection content uses one JSON file per taxon and specimen; reviewed MDX and media/reference declarations compile with it into validated typed build artifacts.
- Mammal, bird, and fallback measurement profiles share one specimen record format while rendering only applicable rows and class-aware comparison matrices.
- Measurement methodology uses a separate validated definition/overlay reference model and never becomes a parallel specimen-value table.
- Known content is statically prerendered and remains useful before interactive JavaScript loads.
- Missing, uncertain, and genus-level data is represented honestly.
- Archival image masters and private working data never enter the public repository.

The approved scope and experience are specified in [docs/project_overview.md](docs/project_overview.md). The implementation sequence lives in [docs/implementation_plan.md](docs/implementation_plan.md), and the current checkpoint is in [docs/project_status.md](docs/project_status.md). Maintained feature plans are indexed in [docs/plans/README.md](docs/plans/README.md); material architectural decisions remain in [docs/decisions/](docs/decisions/README.md). The [specimen 3D viewer](docs/plans/3d-specimen-viewer.md) serves its model files from a free Cloudflare host; the website itself stays on Vercel.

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

Use `pnpm models:preview` in place of `pnpm dev` when reviewing 3D models that are not uploaded yet. See [local 3D review](#review-models-locally).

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
| `pnpm models:preview` | Review models with the website and its local model files started together, including drafts not yet uploaded |
| `pnpm models:publish --confirm-free-account` | Upload every model file to the free Cloudflare host, verify it and mark the drafts published |
| `pnpm dev:network` | Start development on the local network for phone/tablet testing |
| `pnpm preview:network` | Build and serve the production app on the local network |
| `pnpm build` | Compile content and create the production Next.js build |
| `pnpm build:e2e` | The same build of the tests' frozen reference collection (`SKULL_TEST_COLLECTION=reference`), which `pnpm test:e2e` needs; never deploy it. Run `pnpm build` or `pnpm content:build` afterwards to return to the live collection (architecture section 17) |
| `pnpm start` | Serve the production build |
| `pnpm content:build` | Validate and compile canonical sources into ignored `.generated/` artifacts |
| `pnpm validate:content` | Validate records, published skull references, MDX, links, taxonomy evidence, rights, and publication invariants |
| `pnpm validate:media` | Validate declared photos against their published records in `content/media-files/`, and the committed site WebPs' metadata, alpha, dimensions, naming and bounds |
| `pnpm test:fixtures` | Confirm intentionally invalid representative records fail actionably |
| `pnpm media:stage:phase2` | Copy only the approved six local Phase 2 PNGs into ignored canonical staging names |
| `pnpm media:stage:phase3.1` | Copy the explicit 104-image Phase 3.1 review map from ignored local sources into ignored canonical staging names |
| `pnpm media:process` | Build sRGB WebP masters from canonical staged PNGs into `.staging/photos/outgoing/`; publish them with `pnpm media:publish` |
| `pnpm media:publish [SPEC-…]` | Put waiting photo masters and their variants on the photo host: prepare them into the private archive, push it, deploy the host, verify every file byte for byte, and record them in `content/media-files/`. `--setup` clones the archive to `.staging/media-archive/` (once); `--dry-run` uploads nothing |
| `pnpm media:verify [SPEC-…]` | Check every recorded photo file on its host: bytes, type, CORS and caching |
| `pnpm media:variants` | Write build-time variants of the site's own images to ignored `public/_img/`; runs before every build and dev server |
| `pnpm media:process:reference` | Rebuild a declared public comparison-reference WebP from its ignored local source |
| `pnpm media:verify:methodology-sources` | Verify all five mammal annotated/raw measurement pairs, identity registration, and encoded overlay positions |
| `pnpm media:process:methodology` | Rebuild and validate the five metadata-stripped measurement-reference WebPs from ignored raw sources |
| `pnpm media:process:home` | Rebuild and validate the owner-authorized metadata-stripped Home thumbnail WebPs from ignored staging |
| `pnpm content:table` | Write read-only spreadsheet views of every taxon and specimen record to ignored `.generated/tables/` |
| `pnpm submissions:ingest <package.zip> [--source collection\|community] [--cutout <view>=as-is\|rough-edge\|reflection-cut] [--dry-run]` | Turn a submission package into canonical records and public WebP masters, after re-checking every photo and rule; validates with the full content build and removes what it wrote on failure. Run `pnpm content:build` first. Photos with a background are cut out automatically (run `pnpm submissions:cutout-setup` once) and shown side by side in `.staging/submissions/<submission ID>/review.jpg`; a cut-out that needs a new photo stops ingest until you replace the photo or choose with `--cutout`. `--dry-run` prints the files instead |
| `pnpm submissions:cutout-setup [--download]` | Prepare automatic cut-outs: a Python 3.12–3.14 environment in ignored `.staging/cutout-env` with the pinned packages in `scripts/submissions/cutout/requirements.txt` (or set `SKULL_CUTOUT_PYTHON` to an existing interpreter), and the pinned models in ignored `.staging/cutout-models` (or `SKULL_CUTOUT_MODELS`), each checked against its SHA-256. Missing models are listed with their size and downloaded only with `--download` |
| `pnpm submissions:intake <command>` | What the private review repository's workflows run (`prepare`, `needs-cutout`, `event`, `to-contributor`, `sweep`, `publish`, `publish-deployed`, `list`, `usage`, `retention`, `pause`, `capacity`). It calls the website's workflow API at `INTAKE_SITE_URL` with the job's GitHub OIDC token. With `--local` it works on the local store in `.staging/intake-local/`, for trying a local hosted submission without GitHub: for example `pnpm submissions:intake prepare SUB-… --review <folder> --local` writes the review files into `<folder>` |
| `pnpm submissions:sync-intake --target test\|production [--site-url URL] [--website-ref REF] [--dry-run]` | Install the review workflows from `scripts/submissions/intake-repository/` into a private review repository and set its Actions variables. Needs `gh` with the `repo` and `workflow` scopes |
| `pnpm submissions:borders <ne_50m_admin_0_countries.zip> [--tolerance-km 3] [--decimals 2]` | Rebuild `content/submissions/country-borders.json`, the simplified public-domain Natural Earth borders for the point-outside-country warning, from a downloaded copy of [the 1:50m admin-0 countries](https://naciscdn.org/naturalearth/50m/cultural/ne_50m_admin_0_countries.zip) (keep the download in ignored `.staging/`). Prints the vertex count and the codes left without a border |
| `pnpm submissions:photo-report [--dir <folder>]` | Run the submission form's photo analysis on every photo in a folder (default: the published specimen photographs) and report how many each photo-quality rule would flag, with the statistics' spread. Writes nothing; used to recalibrate the thresholds in `content/submissions/rules-config.json` |
| `pnpm migration:audit` | Verify the reviewed Phase 6 raw-export fingerprints, complete row dispositions, and media coverage |
| `pnpm comparison:audit` | Report calibrated comparison eligibility and explicit missing-view reasons |
| `pnpm taxonomy:refresh -- --taxon-id TAX-0001 --dry-run` | Query GBIF's `/v2/species/match` explicitly without changing curated taxonomy or writing a snapshot; without `--dry-run` it writes a pending version-2 snapshot |
| `pnpm lint` | Run ESLint with the Next.js and repository rules |
| `pnpm typecheck` | Run TypeScript without emitting files |
| `pnpm format:check` | Verify formatting without modifying files |
| `pnpm test` | Run unit and component tests once |
| `pnpm test:watch` | Run Vitest in watch mode |
| `pnpm test:e2e` | Run static-route, gallery, responsive, no-JS, performance, and accessibility journeys against `pnpm build:e2e`; it stops if the build holds later records. A second server on `PLAYWRIGHT_PORT + 100` runs with hosted intake open for the hosted submission journey |
| `pnpm check` | Run the local non-browser CI checks |

`pnpm build` currently requests Next.js's supported webpack compiler explicitly. The Phase 2 Turbopack production build did not terminate reliably in the pinned local environment; the deterministic webpack build passed locally and is the CI contract until a focused toolchain update proves that workaround unnecessary.

## Specimen 3D maintenance and local review

The [3D implementation plan](docs/plans/3d-specimen-viewer.md) owns model fidelity, calibration, experiments, and the publication process. Each model has one active declaration in `content/models/`. It references a published taxon and can link to a confirmed specimen later. Source GLBs, texture experiments, upload folders, and browser evidence stay ignored. Ordinary builds validate declarations and posters offline.

Model files are 10–20 MB each, so they live on a free Cloudflare Workers static-asset host (`https://skull-collection-models.skull-collection.workers.dev`), not in Git or on Vercel. A declaration's `publicationStatus` says where its file is:

- `draft`: the file is prepared locally but not uploaded yet. Only the local preview shows it; production builds leave it out, so the live site never links to a missing file.
- `published`: the file is uploaded, its bytes were verified on the host, and the declaration records that host. Production shows it.

### Add a model

1. Copy the source GLB into ignored `agent_context/3d_model/`, add its path and SHA-256 to `scripts/models/sources.json`, and create a `draft` declaration in `content/models/` (copy an existing one).
2. Prepare the web package: `pnpm models:prepare --model SPEC-0008`. This strips embedded metadata without recompressing texture pixels or changing geometry, and records hashes proving it. KTX2 textures stay unpublishable until a CSP-compatible Basis transcoder is integrated; do not add `unsafe-eval` for it.
3. Orient and scale it (see below), then render its poster and turntable (see below).
4. Upload and publish every draft in one step, then format and commit the declarations:

```bash
pnpm models:publish --confirm-free-account
pnpm format
```

`models:publish` rebuilds `.staging/models/asset-host/` from the declarations, uploads it with `wrangler deploy` (static assets only: no Worker script and no billable bindings), verifies every file's bytes, MIME type, CORS, immutable caching and real 404s on the host, and marks each draft `published`. Uploads need a one-time `pnpm exec wrangler login` with the owner's free Cloudflare account. Published file paths are immutable and stay listed in `content/model-assets.json`, so older deployments and rollbacks keep working. The underlying steps remain available as `models:assets:prepare`, `models:assets:publish`, `models:assets:verify` and `models:assets:promote`.

### Review models locally

After the usual Node and dependency setup, stop the current development server with Ctrl+C and run this from the repository.

```bash
pnpm models:preview
```

This verifies the prepared packages and starts the website and model files on loopback ports 3000 and 4317, including drafts that are not uploaded yet. Ctrl+C stops both. Open the [3D catalog](http://127.0.0.1:3000/3d) or [Species in 3D mode](http://127.0.0.1:3000/species?models=1) for specimen-linked scans. Specimen galleries with a model show it as the second thumbnail: a turnable preview that loads the inline viewer on click. To preview one model, use `pnpm models:preview --model SPEC-0008`. Run one site server per checkout because builds share generated content.

To check a production build with local model files, run `pnpm models:serve` in one terminal, then `MODEL_PREVIEW=1 MODEL_ASSET_ORIGIN=http://127.0.0.1:4317 pnpm build` and the same variables with `pnpm start --hostname 127.0.0.1 --port 3000` in another. Stop the server before rebuilding because preview and normal builds share ignored generated manifests. Draft preview is loopback-only.

### Orientation, scale, posters and turntables

For orientation and scale maintenance, stop the preview and run `pnpm models:calibrate --model SPEC-0008`. Use `--all` in place of `--model SPEC-0008` to prepare several models during one inspector session. Open the model viewer and orient dorsal +Y and anterior +X. When the specimen has a recorded length, pick and verify the two canonical skull-length endpoints and choose **Export calibration**. For a pending record, use **Export orientation**. Apply the source-linked file with `pnpm models:apply-calibration --model SPEC-0008 --file /absolute/path/SPEC-0008-calibration.json`. The compiler derives uniform scale from the current specimen measurement. Orientation, scale, posters and turntables live in the declaration and `public/`, so changing them for a published model needs no upload. A published model file never changes in place; new bytes need a new draft revision, which `models:publish` uploads beside the old one.

For Home's transparent motion previews run `pnpm models:preview --field` with verified local packages, then `pnpm models:turntable --field --all` in another terminal. Use `--model SPEC-0008` in place of `--all` for one model and select it on both commands. This local capture mode includes published meshes. Add `--sweeps` to render only the four AVIF sheets behind the resting motion and keep the still and the full turn. Their lossless versions stay in `.staging/models/turntables/` for tuning the compression. Regenerate after orientation or geometry changes. Stop the preview and run `pnpm content:build` before ordinary use.

To render a poster and its card turntable, keep `pnpm models:preview` running and run `pnpm models:turntable --model SPEC-0008` or `--all` in a second terminal. A new model has no poster yet, so render its first one with `pnpm models:calibrate --model SPEC-0008` running instead. Avoid editing files during the capture, because a dev-server reload interrupts it. The command captures 36 frames from the viewer with the shared camera, writes the frame 0 poster and the 6 × 6 WebP sheet with metadata removed, and records the sheet's layout and hash in the declaration. Lossless frame 0 review copies go to ignored `.staging/models/turntables/`. Run `pnpm content:build` with the preview environment, or restart the preview, to see the new data. For an independent model, use its `MODEL-####` ID and `/3d/{modelId}` path. After the owner confirms a corresponding published specimen, fill in `specimenId` and use its exact length for calibration. The model ID, source recipe, and asset path carry forward.

Orientation maintenance can include three reviewed non-collinear midline points as `orientationReference` in the source-linked calibration export. Align their plane to XY and retain the independent scale landmarks. The compiler validates that evidence; frontal viewing centres on it. An existing reference is retained unless explicitly replaced or cleared with `null`; a conflicting rotation fails validation. Reload the browser after renderer/calibration edits in development, since hot refresh can retain disposed native graphics objects. Production verification uses a clean production build.

## Repository map

```text
src/                 Next.js routes, museum/Home/catalog/exhibit/methodology UI, domain/compiler, and data loading
content/             per-record taxon/specimen JSON, cited MDX, Home/media/reference/methodology declarations, taxonomy snapshots
public/media/        curated Home, comparison, methodology and preparation WebPs (specimen photos are on their host, ADR 0021)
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

- `content/taxa/{taxon-id}.json`, one file per taxon, for taxonomic identities, names, hierarchy, and publication state;
- `content/specimens/{specimen-id}.json`, one file per physical specimen, for record source, identification certainty, provenance, measurements, condition, observation fields, preparation, and rights. A file states only what is recorded; omitted fields mean "not recorded" ([content data model](docs/content_data_model.md) section 3). `pnpm content:table` writes read-only spreadsheet views to `.generated/tables/`;
- `content/submissions/rules-config.json` for the reviewed thresholds of the specimen submission rules ([content data model](docs/content_data_model.md) section 20);
- `content/references/*.json` for reviewed comparison-reference identity, measurements, orientation, asset metadata, and approximate-value semantics;
- `content/methodology/measurement-definitions.csv` and `measurement-reference.json` for 21 mammal definitions and five views. The corresponding `bird-` files define nine measurements on three existing SPEC-0004 images, verified during content compilation;
- `content/home/home-media.json` for the owner-authorized Home-only thumbnail derivative declarations;
- review-gated MDX for future cited editorial profiles and guides; and
- `content/media-files/{specimen-id}.json` for what was published of each specimen's photographs, which live on the free photo host rather than in Git ([ADR 0021](docs/decisions/0021-specimen-photos-on-a-free-static-host.md)); `public/media/references/` for validated comparison assets, `public/media/methodology/` for the five unannotated reference derivatives, and `public/media/home/` for declared Home editorial media.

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

Repository development guidance is in [CONTRIBUTING.md](CONTRIBUTING.md). The public contribution guide at `/contribute` covers photography, data and terms. Hosted production intake remains owner-only until submission Gate 8.

### Preparation guide maintenance

The full page system and source decisions are documented in [docs/skull_preparation_guide.md](docs/skull_preparation_guide.md). Edit its reviewed MDX and media declaration under `content/guides/`. Run `pnpm media:process:preparation` only when deliberately promoting the owner-authorized ignored source images; the command applies deterministic size/quality fallbacks and writes only curated public derivatives. `pnpm check` and `pnpm build` validate/use those derivatives without the ignored masters.
