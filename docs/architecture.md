# Architecture

**Status:** Accepted baseline; static-first application architecture, calibrated `/compare` workbench, and v1.0.1 production analytics are implemented and included in v1.1.0

**Last reviewed:** 2026-09-24

## 1. Architectural goals

The architecture must make a photographically rich catalog feel fast while protecting scientific and curatorial integrity. It is optimized for:

- static, indexable public content;
- deterministic builds without live taxonomy, map, or database dependencies;
- human-editable structured source data with strict validation;
- stable taxon/specimen identity and URLs;
- small, isolated interactive surfaces;
- accessible alternatives to visual interactions;
- reviewable changes in a public Git repository; and
- a future path to more records, external media storage, and richer media without rewriting page code.

## 2. Technology baseline

| Concern | Decision | Why |
|---|---|---|
| Runtime | Node.js 24.x LTS | Current approved LTS line; local validation uses 24.18.0 and deployment accepts the Vercel-provided 24.x patch release |
| Package manager | pnpm 11.21.0 | Exact, reproducible installs and efficient store |
| Web framework | Next.js 16.3.4 App Router | Static generation, server components, metadata, image pipeline, and Vercel path |
| UI runtime | React/React DOM 19.2.8 | Compatible pinned stable release |
| Language | TypeScript 6.0.3, strict mode | Newest release supported by the current Next.js ESLint stack; explicit domain boundaries and early contract failures |
| Styling | Tailwind CSS 4.3.3 plus CSS variables | Semantic design tokens with small custom museum components |
| Structured content | One JSON file per taxon and specimen ([ADR 0017](decisions/0017-per-record-canonical-sources.md)) plus cited MDX | Readable diffs, conflict-free additions, strict schema validation, and suitable prose |
| Search | Orama 3.1.18 | Browser-side weighted search over deterministic generated documents; pinned exactly |
| Map | MapLibre GL JS, added in Phase 5 | Provider-independent interactive vector map |
| Media processing | Sharp 0.35.4 | Deterministic metadata stripping, validation, bounds, and derivatives |
| Submission packages | fflate 0.8.3 | Small, dependency-free ZIP reading and writing that runs unchanged in the browser and in Node (submission plan, package mode) |
| Unit/component tests | Vitest, Testing Library, axe | Fast domain and UI feedback |
| Browser tests | Playwright with axe | Real navigation, responsive, and accessibility smoke coverage |
| CI | GitHub Actions | Reproducible pull-request gate |
| Hosting | Vercel, configured in Phase 7 | Preview deployments and Next.js production integration |
| Observability | `@vercel/analytics` 2.0.1 | Production-only aggregated page views; no custom events |

Patch dependencies are pinned in `package.json`/`pnpm-lock.yaml` and updated through reviewed Dependabot pull requests. Dependabot runs monthly: one grouped pull request carries every minor and patch update, each major version gets its own pull request, and `@types/node` majors wait for the Node runtime. No dependency may run an install script (`allowBuilds` in `pnpm-workspace.yaml`), so a new version of one cannot fail the install. Major or architecture-changing upgrades require an ADR.

## 3. System context

```mermaid
flowchart LR
    Curator[Curator or maintainer] -->|edits| Sources[CSV, MDX, curated media]
    Sources --> Tooling[validation and compiler scripts]
    Taxonomy[GBIF or Catalogue of Life] -. explicit reviewed refresh only .-> Tooling
    Tooling --> Artifacts[typed records, media manifest, search index, GeoJSON]
    Artifacts --> Build[Next.js static build]
    Build --> Site[static pages and route-specific client islands]
    Visitor[Visitor] --> Site
    Tiles[Configured map tile provider] -. map route only .-> Site
```

Normal builds read committed local sources and snapshots only. The dotted external connections are optional maintenance/runtime presentation concerns, never canonical record stores.

## 4. Runtime and build boundaries

### Server/static by default

Routes, layouts, metadata, taxonomy trees, record selection, and editorial content use React Server Components and static generation. Every dynamic page exposes `generateStaticParams` and sets `dynamicParams = false`: the build pre-renders every published address, old taxon slugs' redirects included, and any other address is a 404. A page must not render on request, because `.generated` is not in the page functions on Vercel and the request would fail with a 500 (`src/app/dynamicPages.test.ts`). This keeps HTML complete, JavaScript smaller, and records indexable.

### Client islands only where interaction requires state

Implemented/planned client boundaries are:

- global/catalog search and suggestions;
- URL-backed faceted filters and result-mode controls;
- gallery thumbnail, swipe, in-place zoom/pan, and guidance-dialog controls;
- calibrated skull comparison, responsive scaling, difference display, and its scoped searchable selector;
- compact multi-specimen chooser dialogs; and
- the `/methodology` and `/methodology/birds` annotation/preview/detail surface over a complete static diagram-and-table rendering;
- a future Phase 3.3 comprehensive tree enhancement over the current semantic taxonomy drawer/list; and
- the MapLibre map synchronized with a server-renderable result list; and
- the specimen submission form at `/contribute/submit` (package mode, Gate 3 of the [submission plan](plans/specimen-submission-system.md)): one island with local drafts (answers in `localStorage`, photos in IndexedDB), the shared rule registry, a photo-analysis Web Worker, the taxon picker and a lazily loaded MapLibre pin picker. For a photo with a background the worker runs the checking model, u2netp through `onnxruntime-web`'s single-threaded WebAssembly build ([ADR 0019](decisions/0019-checking-model-in-the-form-and-trimmed-cutouts.md)): its outline drives the photo statistics and a preview of the automatic cut-out. `scripts/copy-submission-checker.mjs` copies the pinned model into ignored `public/submission-checker/` under a versioned name before every dev and build, and webpack emits the runtime's WebAssembly file under `/_next/static/media/` with a content hash; both load only on the first such photo, and the model is checked against its SHA-256. Package-mode processing runs the same model and pure steps (`src/domain/submissions/checker.ts`) in Node to trim the automatic cut-out. The static page embeds the thresholds, collection taxa, reference ranges, published-photo fingerprints and reviewed measurement definitions, so every check runs offline except name searches and map tiles.

Client modules may receive serialized domain view models. They must not import filesystem/compiler code or become a parallel data-access layer.

### No v1 application backend

There are no accounts, public forms, mutations, database calls, server actions for collection data, or runtime content administration. Contact uses a reviewed direct contact link. A backend is introduced only through a later architecture decision. [ADR 0016](decisions/0016-reviewed-community-specimen-submissions.md), accepted on 2026-12-01, defines that backend for reviewed specimen submissions; none of it is deployed until the owner opens the hosted intake (Gate 5 of the [submission plan](plans/specimen-submission-system.md)).

Gate 2 added only the backend-independent part: the pure submission domain in `src/domain/submissions/` (payload schema, field and rule registries, state machine, signed status tokens, package reading and pure ingest) and the local `pnpm submissions:ingest` command. The browser form, the intake route handlers and the review workflows will all call the same `evaluateSubmission` and `ingestProposal`, so every entry point applies the same rules and writes byte-identical records. Contract details: [content data model](content_data_model.md) section 20.

Gate 4 adds automatic cut-outs to ingest ([ADR 0018](decisions/0018-automatic-cutouts-python-worker.md)). A pinned Python worker (`scripts/submissions/cutout/worker.py`) only runs the models and writes probability planes; the checks and the owner's failure policy are the pure `src/domain/submissions/cutout.ts`, and `scripts/lib/cutout.ts` builds the cut-out and a review sheet. The hosted runner has 8 GB of memory, so each model runs in its own process and the worker takes the models' largest steps in pieces, with the same result; test a change to either on that runner. The environment and models live in ignored `.staging/` and are prepared by `pnpm submissions:cutout-setup`. The build, `pnpm check` and CI never need them.

Gate 5 adds the hosted intake's server side, closed by default (`SUBMISSIONS_OPEN` is `closed` unless the owner sets `owner` for the private beta or `open`):

- **Routes.** Node route handlers under `src/app/api/submissions/` (`intake`, `code`, `verify`, `start`, `upload`, `upload-local`, `finish`, `status`, `withdraw`, `revision`) only parse requests. They accept JSON from the site's own origin and answer with `Cache-Control: no-store`.
- **Logic.** The framework-free `src/server/submissions/intake.ts` takes every dependency as an argument, so its tests run the whole flow against fakes. It re-checks submissions with the same `evaluateSubmission`, built from the same generated data the form embeds; `next.config.ts` traces those files into the functions.
- **Adapters** (`src/server/submissions/`):
  - **Store:** the private Blob store through OIDC, or ignored `.staging/intake-local/` when no store is connected.
  - **Turnstile:** a token counts only for the action its widget was rendered for ("Send code" or Submit), and production refuses Cloudflare's test keys.
  - **Mail:** Gmail SMTP through Nodemailer.
  - **GitHub:** a dispatch app JWT, exchanged for an installation token limited to one repository and Contents.
  - **Signing keys:** created in the store on first use.
- **Tokens.** Everything a browser holds is a signed token from `src/domain/submissions/tokens.ts`:
  - email codes are derived from the key, the address and a nonce, so they need no storage. An address must be one plain mailbox (`isEmailAddress`): display names, lists, quoting and comments are refused, so the mailer reads exactly one recipient;
  - a verified address lasts 180 days;
  - an upload token lists each allowed photo path, size and type, and the SHA-256 of the checked payload;
  - a status token sits in the link's fragment.
- **Uploads.** Photos go from the browser straight to Blob through presigned links (`handleUploadPresigned` with `issueSignedToken`), so no Blob read-write token exists. A link can be reused while it is valid, so processing compares every photo's bytes with the SHA-256 and size the checked payload names and refuses a photo that changed.
- **Links in emails** use the configured site address in production (`siteOrigin`), never one taken from request headers; previews and local servers use the origin the browser used.
- **Status changes** go through `updateStatus`, which rewrites `status.json` only if it has not changed since it was read (Blob's `ifMatch`), and otherwise reads again. So a contributor's withdrawal and a workflow's move cannot overwrite each other. Every change is a state-machine event.
- **Revisions and withdrawal.** The status token authorizes both:
  - `withdraw` works while intake is paused, until publishing starts, and dispatches `submission-withdrawn`;
  - `revision` returns the latest answers once the curator has asked for changes;
  - `start` with a `revise_token` sends the next revision of the same ID, from the address that sent the first one. A photo whose SHA-256, size and type match the previous revision's keeps its earlier `file` and is neither uploaded nor processed again.
- **Workflow API** (`/api/submissions/workflow/{list,get,event,upload,remove-originals,retention,publish-deployed,usage,pause,rotate-keys}`, `workflow.ts`). Only the intake repository's own workflows can use it, on `refs/heads/main`. Each job proves itself with GitHub's OIDC token, which `workflowAuth.ts` checks against GitHub's published keys: signature, issuer, audience `https://github.com/<owner>`, repository, branch and workflow file. No secret is shared.
  - `list` returns every status with its failures since the current revision, for the sweep and the capacity check.
  - `get` returns a revision without its `contact` block, with short-lived presigned download links for the photos still stored and for every candidate processing kept.
  - `upload` presigns writes only under `r{n}/candidates/` and `r{n}/previews/`.
  - `event` applies state-machine events and emails the contributor when the curator asks for changes, rejects or publishes.
  - `remove-originals` deletes a submission's uploaded photos once processing has stored its candidates.
  - `retention` applies every retention period in plan section 10.2 with separate listings of submissions and abuse counters (`applyRetention`).
  - `publish-deployed` marks `ingesting` submissions published when this deployment's compiled collection contains their specimen.
  - `pause` is the circuit breaker: `control/intake.json` closes intake for everyone, and each instance reads it at most once a minute.
  - Only maintenance can pause or rotate signing keys. Warm processes refresh keys and pause state after a minute. A missing pause file means normal operation. Read errors close intake. Pause blocks new codes, starts, presigns and new finishes while preserving status and withdrawal.
  - Gate 8 uses conditional writes under `limits/` for three codes per address per UTC hour, five attempts per challenge and five concurrent new submissions per address. The address key is an HMAC. Correct codes are single use. Daily cleanup releases abandoned or terminal slots after three hours and closes unanswered changes after 90 days through the withdrawal transition. Upload links last ten minutes.
  - The contributor's private note never reaches a workflow: finishing emails it to the curator.
- **Publication report** (`POST /api/submissions/published`). Only the public repository's own `published.yml`, on `main`, may call it (Vercel's system variables name that repository). It runs `publishDeployed` too, so it can publish only what the answering deployment contains.
- **Fails closed.** Production without a required variable reports intake closed. Outside production, Cloudflare's Turnstile test keys stand in, the email code is shown on the page, and dispatch is skipped without an app key.
- **Region.** `vercel.json` runs the functions in Frankfurt (`fra1`), beside both private Blob stores, instead of Vercel's default Washington (`iad1`). Every intake request reads or writes the store, and most contributors are in Europe. Static pages are served from the edge as before.
- **The form.** The form asks `GET /api/submissions/intake` whether intake is open and switches to hosted mode; otherwise it stays in package mode. Photos upload with `@vercel/blob/client`'s `uploadPresigned`, loaded only at Submit, or through `upload-local`. `/contribute/status` is a static shell whose island posts the fragment's token to `status`.

### Review repository workflows

The private review repositories (production and test) run the processing, review and publication steps of plan sections 3.2 and 8. Their workflows are canonical in `scripts/submissions/intake-repository/` in this repository; `pnpm submissions:sync-intake --target test|production` installs them, with the repository's Actions settings and variables. Never edit them in a review repository.

Each workflow checks out this website at `WEBSITE_REF` (production: `main`) and runs `pnpm submissions:intake`, which reaches the workflow API through `scripts/lib/intake-client.ts` with the job's OIDC token. The same token passes the preview's Deployment Protection through a Vercel Trusted Sources rule for the test repository's `main`.

| Workflow | Trigger | What it does |
| --- | --- | --- |
| `prepare.yml` | `submission-received` dispatch, or by hand | Verifies the photos and cuts out those with a background with the code package-mode ingest uses (`scripts/lib/submission-processing.ts`); stores lossless WebP candidates and a candidate manifest; deletes the originals; asks GBIF itself for the identification and its Red List category (`src/server/submissions/gbifCheck.ts`), so nothing the browser sent about the taxon is trusted; writes `proposal.json`, `report.md` and previews of at most 1,600 px to the `submission/{ID}` branch and opens or updates the review pull request (`src/domain/submissions/review.ts` escapes every contributor text). A photo carried unchanged from an earlier revision reuses that revision's candidates |
| `review.yml` | A review, a closed pull request, a withdrawal dispatch | Merge approves and starts `ingest.yml`; closing rejects; a "Request changes" review is handed to `main` with `workflow_dispatch` (reviews run on the pull request's ref) and relays only the text under "To contributor". A withdrawal closes the pull request |
| `ingest.yml` | `workflow_dispatch` from `review.yml` | Applies the curator's labels (`photo-nonstandard:{view}`, `cutout:{view}:{choice}`), checks the final taxon with GBIF again (so a taxon changed in review is checked, and a threatened species' community location is generalized, P7), runs `ingestProposal` on the public `main`, and with the publisher app opens a pull request that auto-merges once CI passes. IDs held by open publication pull requests are reserved. The test repository runs it without pushing and marks the submission published |
| `maintenance.yml` | Daily in production; by hand | Re-runs processing whose dispatch was missed or failed (three attempts a revision), `publish-deployed`, `retention`, and the capacity check against `content/submissions/capacity.json` |

The public `published.yml` waits for Vercel's production deployment of a push to `main` that touches specimens, then reports it to `/api/submissions/published`. Public Actions minutes are free, so nothing waits in the private repository.

## 5. Source-to-page pipeline

```text
content/taxa/{taxon-id}.json
content/specimens/{specimen-id}.json
content/profiles/*.mdx
content/guides/*.mdx
content/media/*.json
content/references/*.json
content/methodology/measurement-definitions.csv
content/methodology/measurement-reference.json
content/methodology/bird-measurement-definitions.csv
content/methodology/bird-measurement-reference.json
staged, normalized specimen images
staged, reviewed comparison-reference images
staged, reviewed raw/annotated measurement reference pairs
                  │
                  ▼
scripts: load records → validate → link → enrich from reviewed snapshots → process media
                  │
                  ▼
.generated/ (ignored): typed JSON, media manifests, measurement reference, search documents, map GeoJSON
public/generated/ (ignored): versioned browser-fetchable search artifact
                  │
                  ▼
domain/query modules → statically generated routes → small client islands
```

Rules:

- Per-record JSON, MDX and declarations are editable sources; generated JSON is replaceable output. Record files are written by the canonical serializer, and `pnpm content:table` writes read-only spreadsheet views ([ADR 0017](decisions/0017-per-record-canonical-sources.md)).
- The application never parses the original working spreadsheet at runtime.
- Build failure is preferred to silently dropping or coercing invalid published content.
- Draft records may be incomplete but must parse safely and remain excluded from public output.
- Generated paths are ignored and regenerated in CI.

Phase 2 implements this pipeline with `content:build`, `validate:content`, `validate:media`, and committed invalid fixtures. `.generated/collection.json`, `.generated/media-manifest.json`, and `.generated/comparison-reference-manifest.json` are deterministic ignored outputs regenerated before application builds and relevant tests. Phase 2.1 advanced the compiled contract to schema version 2, Phase 2.2 to version 3, and Phase 3 to version 4 for unified class-aware measurements. Phase 6 advanced it to version 5: `species_name + specimen_id_raw` provides a validated curator crosswalk without changing immutable public identity, missing teeth retain their exact count, prepared skull mass leads the skull-measurement columns, and postorbital/interorbital applicability matches the current methodology. The release review advanced it to version 6 so only the dedicated `condition_description` field can provide public condition evidence; private distinguishing notes are excluded. The standalone comparison milestone advances it to version 7 with reviewed per-image calibration spans and compiled pixel-span values. Schema version 8 (Gate 1 of the specimen submission plan) loads one JSON file per taxon and specimen through `scripts/lib/records.ts`, which converts each to the flat field map the compiler already validated, and adds community provenance, specimen-level identification, the contributor licence and media cut-out provenance. Its migration left every v1.2.0 artifact unchanged apart from those fields. The Phase 3.2/4 content build also writes the same versioned 67-document search artifact to `.generated/search-documents.json` and `public/generated/catalog-search-v1.json`; both copies are ignored and replaceable. The Measurements milestone adds `.generated/measurement-reference-v1.json`, compiled from the reviewed 21-row definition CSV and five-view coordinate manifest. The bird reference compiles separately into `.generated/bird-measurement-reference-v1.json` against the collection’s SPEC-0004 media assets. Both static routes share the board and use real class links so deep links, history and navigation without JavaScript work. Generated artifacts are never migrated in place.

## 6. Repository boundaries

```text
src/app/              routes, layouts, route metadata, error/loading surfaces
src/components/       reusable museum UI and route-specific interactive islands
src/config/           public site/runtime configuration
src/domain/           pure types, executable schemas, compiler, normalization, invariants
src/domain/submissions/ the shared submission domain: schema, rules, state, ingest (no I/O)
src/domain/vocabulary/  answer criteria and labels shared by guides, form and data guide
src/data/             generated-data loading and read-only queries
src/features/         exhibit, catalog/search, and route-isolated map islands
src/styles/           optional token/component layers if globals grow
content/taxa/          one canonical JSON record per taxon
content/specimens/     one canonical JSON record per physical specimen
content/profiles/      cited taxon-profile MDX
content/guides/        editorial guide MDX
content/media/         specimen-media declarations
content/references/    calibrated comparison-reference declarations
content/methodology/   measurement definitions plus registered view/overlay declarations
content/submissions/   reviewed submission-rule thresholds (rules-config.json)
public/media/          curated site images (Home, map, methodology, preparation, references, 3D posters); specimen photos are on their host (ADR 0021)
public/generated/      ignored browser-fetchable build artifacts only
scripts/               build-time content, taxonomy, and image tooling; scripts/submissions/ holds the package-mode ingest CLI and the cut-out worker
tests/e2e/             cross-route browser and accessibility journeys
docs/                  canonical product/technical documentation and ADRs
agent_context/         local planning/source context; private paths ignored
```

Dependency direction is inward toward pure domain contracts:

```text
app/features → components/data queries → domain contracts
scripts      → domain contracts
domain       → no framework, browser, filesystem, or generated-artifact dependency
```

## 7. Domain identity and URLs

- `taxon_id` and `specimen_id` are immutable local identifiers.
- A taxon slug is a curated public identifier, not a live function of the current scientific name.
- A renamed taxon keeps its ID and previous route through an explicit redirect.
- Every published taxon identifies exactly one published default specimen.
- `/species/{taxon-slug}` renders the default specimen within the taxon exhibit.
- `/species/{taxon-slug}/specimens/{specimen-id}` selects one exact linked specimen.
- A specimen cannot move to a different taxon silently; such a correction is a reviewed migration.

See [content_data_model.md](content_data_model.md) and [ADR 0005](decisions/0005-species-and-specimen-url-model.md).

## 8. Content compilation and validation

The Phase 2 compiler uses strict Zod schemas at the input boundary and returns typed canonical records. It:

1. read UTF-8 CSV and MDX sources;
2. normalize headers and controlled tokens without rewriting identity;
3. preserve raw display strings and missing-value semantics;
4. validate individual fields;
5. link specimens, taxa, defaults, optional profiles, citations, specimen media, and comparison references;
6. enforce published-record invariants;
7. derive the measurement profile from the linked taxon's class and reject invalid `not_applicable`/profile combinations;
8. ensure repeated hierarchy rank names/slugs/parents are consistent for static routes;
9. generate deterministic, sorted artifacts; and
10. report errors with source file, row/key, field, invalid value, and recovery guidance.

The content build and application build are separately invocable and composable in CI. Invalid public records fail before Next.js renders routes. `pnpm build` composes them and explicitly uses Next.js's supported webpack production compiler: the pinned Turbopack build did not terminate reliably during Phase 2 verification, while webpack produced deterministic static output. Reverting to the default compiler requires a focused toolchain check, not an unreviewed script edit.

An editorial profile is not a publication prerequisite for a valid taxon/specimen route. Draft profiles may retain the canonical heading structure with empty sections and no citations. The page query returns only `reviewed` profiles; this keeps the parser, citations, and rendering path ready without publishing placeholder prose. Reviewed profiles still require substantive sections and claim-level citation integrity.

### Phase 3.2 catalog and taxonomy query boundary

`src/domain/catalog/queries.ts` converts a compiled collection into deterministic, framework-free view models for published counts/rank statistics, class entries, rank nodes/lineages, the class → order → family → genus → taxon browser tree, family gallery groups, taxon cards with exact specimen options, specimen cards, slug resolution, and bounded related suggestions. `src/data/catalog.ts` is the server-side adapter used by pages, sitemap, and metadata. Pages never traverse raw CSV rows or reconstruct hierarchy URLs independently.

`src/data/home.ts` combines eligible model declarations and published curator specimens, keyed by stable identity. A linked scan takes the place of its photograph. Independent scans retain their own model URL. The ordered opening preferences only choose positions and angles. Missing angles fall back to the catalog photograph. `src/domain/home/depth.ts` defines 16 desktop and nine narrow slots. A window advances by nine so even the narrower view can visit all subjects. The first window is server-rendered. Optional local storage advances repeat visits and Shuffle advances explicitly. Depth controls scale, optical softness, brightness, stacking and pointer travel. Recorded length contributes a compressed size cue for discovery. Physical-scale rendering remains exclusive to calibrated tools.

Known class/order/family/genus nodes become `generateStaticParams` entries for one shared rank template. Taxon pages resolve current and previous slugs, keep default-specimen selection canonical, and exact specimen cards/URLs remain nested. Draft taxa/specimens are excluded before counts, cards, routes, sitemap, and search documents are produced. The Phase 3.2/4 catalog composes these serialized view models with generated search matches and pure filter/state modules; it does not create a second record or taxonomy model.

The statically prerendered `/species` HTML contains the default published cards and a complete no-JavaScript taxonomy alternative. One catalog client island receives the serialized model and owns URL state, filtering, sorting, modes, suggestions, and the responsive taxonomy drawer. The drawer, fallback list and exhibit breadcrumbs use the same hierarchy. Class, order, family and genus choices go through `catalogGroup` and the existing catalog URL serializer. The drawer filters in place. Breadcrumbs target the filtered catalog. Without scripting, the list and breadcrumbs use the original indexable rank URLs. Those pages, sitemap entries and search documents retain their identities. The compact multi-specimen dialog remains a separate presentation-only island with exact links. The comprehensive Phase 3.3 visualization must preserve this tree/list/route parity; see [interactive_taxonomic_tree.md](interactive_taxonomic_tree.md).

## 9. Taxonomy maintenance

Scientific names are checked through an explicit maintenance command using the current Catalogue of Life Extended Release via GBIF's species matching service. Since 2026-12-01 `pnpm taxonomy:refresh` uses GBIF's `/v2/species/match` through the pure adapter in `src/domain/taxonomy/gbif.ts`, because GBIF documents the v1 endpoint as deprecated. The query carries the local rank, `kingdom=Animalia` and the class as hints, which keeps homonyms in other groups out of the match.

- The command is never part of `pnpm build`.
- Results are stored as a dated local snapshot with query, match, rank, status, identifiers, confidence, and review state. Version-2 snapshots also record a synonym's accepted usage and the IUCN Red List category. Version-1 snapshots remain valid evidence and are not re-queried automatically.
- Exact accepted matches may update verification metadata.
- Fuzzy, synonym, conflicting, or higher-rank results require human review and never rewrite supplied identification automatically.
- Curated Danish names are not machine-translated.
- External identifiers are nullable references, not primary keys.

This preserves reproducible builds when external taxonomy services change or fail.

## 10. Search architecture

The integrated Phase 4 compiler emits three Orama document types from published canonical records:

- taxonomic rank documents;
- taxon documents; and
- specimen documents.

The current artifact contains 34 rank, 15 taxon, and 18 specimen documents. Scientific, English, Danish, alias, specimen-ID, taxonomy, and optional reviewed-profile fields are normalized with explicit Danish `æ`/`ø` transliteration followed by NFKD/diacritic, punctuation, whitespace, and case folding without changing display values. Orama provides broad candidate retrieval; one deterministic acceptance policy then applies exact → prefix → alias/synonym → credible fuzzy → profile-text tiers to both suggestions and result filtering. Normal words allow at most one edit, two edits are reserved for long tokens, multi-word fuzziness compares complete values rather than unrelated shared tokens, and `SPEC-`/`TAX-` queries use strict identifier-prefix semantics. This prevents suffix similarity such as `Canidae`/`Laridae` or a shared `SPEC-00` prefix from admitting unrelated records while retaining useful corrections such as `Racoon dog`. Result URLs and lateral thumbnails come from canonical domain records and `MediaAsset` declarations.

`CatalogExplorer` does not import Orama in its initial module. After a non-empty query, it dynamically imports the engine and fetches `/generated/catalog-search-v1.json`; unrelated routes and the query-empty catalog do not request the index. Schema-version mismatch or fetch failure produces an honest search error without changing canonical content.

Common name is the default sort and `sort=browse` requests separate family groups. The catalog reads its state from `q`, `mode`, `models`, `size`, `view`, `class`, `scope={rank}:{slug}`, comma-separated `sex`/`age`/`condition`/`preparation`, `lengthMin`, `lengthMax`, `massMin`, `massMax`, `sort`, and `direction`. Parsing rejects invalid slugs, ranks, tokens, directions, and negative/non-finite numbers. Push/replace history and `popstate` restore meaningful state on direct load, refresh, back, and forward; transient filter/taxonomy-panel open state stays out of the URL.

Species mode retains a taxon when at least one linked specimen matches and reports matched/total count plus recorded length/mass ranges. A numeric sort chooses the largest recorded matching specimen as the sort key, photograph and exact link. Otherwise use the curated default if it matches, then the first matching specimen in stable ID order. Compare always follows the displayed specimen. Length and mass on taxon cards independently report the highest matching values with each source ID available. Specimen mode compares individual exact cards. Numeric filters exclude `not_recorded`/`not_applicable` measurements instead of treating them as zero, and unknown values remain last in both directions. Family groups is a real grouped presentation in both result modes; explicit name/measurement sorts flatten results globally. All sorts are bidirectional and survive result-mode changes.

Only `/species` uses `getSpeciesCatalog`. It omits silhouette hit paths and indexes published alternative media by canonical view and specimen ID. Cards render just the selected image through `SubjectImage`, falling back to the same specimen’s labelled lateral image. The initial grid uses native image loading. Alternate photographs mount within 120 px of the viewport, and catalog card links skip speculative route downloads to leave room for active search. Chooser and search thumbnails stay lateral. Neither `/map` nor `/3d` receives the additional photo index. The size slider replaces the current history entry and compensates for reflow using the first mostly visible card. Medium and lateral are the implicit defaults.

Search never creates a second classification model. Filters and suggestions use the same compiled records as static pages.

## 11. Map architecture

Phase 5 emits `.generated/map-records-v2.json` deterministically from the compiled published collection. It contains one sorted semantic record per published specimen plus point GeoJSON only for valid exact/approximate coordinates. The v2 projection keeps canonical latitude/longitude unchanged and adds deterministic presentation-only plot coordinates for coincident approximate records, so each uncertain point can remain selectable at high zoom without changing the represented location or its uncertainty area. Location labels, coordinate precision, uncertainty radii, lateral `MediaAsset` references, and exact record URLs remain canonical specimen-derived fields; unknown coordinates stay list-only and are never geocoded.

- The statically generated `/map` route server-renders the operational shell and complete specimen list. A client loader capability-checks WebGL and dynamically imports the MapLibre canvas chunk only on this route.
- The map pins patched `maplibre-gl@6.4.1`. Because MapLibre v6 is ESM-only and loads its worker separately, `scripts/copy-maplibre-worker.mjs` recreates the pinned worker/shared-module pair under ignored `public/maplibre/` before `dev` and `build`, and the client sets the same-origin worker URL before constructing a map. The map island waits for a non-zero `ResizeObserver` measurement before construction and keeps marker fallbacks synchronous so client transitions cannot strand a zero-sized or partially initialized map.
- `provider.ts` is the replaceable OpenFreeMap adapter for Fiord, Dark, Positron, Liberty, and Bright style URLs. The provider owns only basemap presentation; collection state and identity never leave the application model.
- Map state reuses catalog query, scope, facets and ranges. It adds `specimen`, `style`, `uncertainty`, `country` and `locality`. The Places picker groups the filtered catalog by recorded country code and exact locality label. It uses no geocoder or inferred coordinates. Filter counts respect the selected place. The camera and In view mode remain transient.
- MapLibre clusters the filtered point projection. The screen-space radius stays close to the marker footprint, and clustering remains available through zoom 16 so coincident uncertain points do not silently collapse into one selectable point before their presentation offsets separate. Every rendered cluster also has a synchronized DOM button with an accessible count; complete membership comes from `getClusterLeaves`, with no top-N truncation.
- Class counts come from MapLibre cluster properties. A segmented ring, accessible description and count share the same data. The controls live in the canvas container so the wheel still zooms over a cluster. Use the full leaf set for group zoom. Anchor cards inside the canvas, reserving room for attribution. Scrolling stays within the card.
- The toolbar, key and point sprites share vector paths in `ClassMarker.tsx`. MapLibre receives synchronous canvas images. Approximate and selected points have distinct outlines. Individual popups reuse the catalog specimen card with the public location and precision.
- Positive uncertainty radii become deterministic geodesic polygons. The selected approximate record's polygon is automatic; the global toggle controls all other eligible areas.
- The map keeps a transient camera snapshot across basemap-style remounts. Popup close preserves that camera for unfiltered exploration and fits only the active filtered records when a collection query/filter is active.
- The desktop results rail and narrow horizontal strip share linked specimen rows. All results includes unplotted records. In view projects filtered plot points into screen coordinates on movement end, resize and source changes. The resulting ID set scopes only the list, including individual cluster members. Keep the complete list available without JavaScript, WebGL or tiles.
- The map key illustrates each class marker, the approximate ring, the dashed uncertainty area and the class mix around the cluster count.
- Specimen collection records link to `/map?specimen={id}` when a public point exists. The server-rendered `LocationPanel` uses that same published point, including any generalization, and clips local Natural Earth country borders to a regional SVG. No tiles, client map library, extra requests or other specimen locations are needed. Omit the locator and map link without a public point. Home remains a lightweight non-cartographic preview but now links to the functioning central map.
- Home's map preview is a committed owner-supplied static thumbnail selected to communicate the dedicated map's reviewed locations and specimen-detail affordances. It has no basemap provider request, controls, MapLibre runtime, or independent geographic state; the interactive map remains route-local to `/map`.

`/contribute/submit` has its own policy (submission plan section 10.3): `connect-src` adds `https://api.inaturalist.org`, `https://api.gbif.org` and `https://tiles.openfreemap.org`; `img-src` adds iNaturalist's two photo hosts for Creative Commons reference thumbnails; `worker-src 'self' blob:` allows the same-origin photo worker and MapLibre; `script-src` adds `'wasm-unsafe-eval'` for the checking model's runtime, as the 3D documents do for their decoders. A dedicated worker takes its policy from its own script's response, so the photo worker's chunk (`/_next/static/chunks/photo-analysis.<hash>.js`, named by the worker's `name` option) gets the default policy plus `'wasm-unsafe-eval'`, and no other script does. `/submission-checker/*` carries the form's policy and a one-year immutable cache. Hosted intake adds `https://challenges.cloudflare.com` to `script-src` and `frame-src` for Turnstile, and `https://vercel.com`, the Blob API that presigned uploads go to, to `connect-src`, on this route only. `/contribute/status` keeps the default policy. Every other route keeps its policy, and the page is entered by native navigation (the header uses document navigation there). The browser calls iNaturalist and GBIF directly, without credentials or a referrer; the Gate 5 privacy notice names them.

The `/map/:path*` and generated `/maplibre/:path*` security headers permit only same-origin application assets, blob workers/images, and `https://tiles.openfreemap.org`; they do not add a wildcard analytics provider. Because CSP belongs to the current document, shared header/Home/specimen links enter `/map` through a native document navigation so the map policy is applied on first entry as well as reload. Production Web Analytics uses the already-allowed same-origin Vercel insights path, while map tiles remain the only route-specific external connection. Development adds `unsafe-eval` only for React/Turbopack diagnostics; the production header never includes it.

## 12. Media architecture

Archival `.af`, PSD, TIFF/PNG masters, and camera originals live in backed-up private storage outside Git. `agent_context/skull_images_clean/` is local staging, not a public source directory.

The Phase 2/2.2 Sharp workflow, reused for the Phase 3.1 104-image review slice:

- validates `{specimen-id}__{canonical-view}` naming;
- reads orientation and converts pixels to sRGB;
- strips EXIF, GPS, and unnecessary metadata;
- verifies dimensions, alpha channel/edges, linked IDs, expected views, and file size;
- calculates transparent subject bounds used by the gallery and calibrated comparison;
- compiles explicit reviewed comparison spans into positive pixel lengths;
- derives a normalized alpha hit path for precise Home specimen interaction; and
- writes a transparent WebP master up to 3200 px, quality 90, alpha quality 100.

The active gallery loads the validated full-resolution WebP master through an SVG `viewBox` derived from the compiled alpha subject bounds, so transparent margins do not make the skull appear small and anatomy is not cropped. The same media inspection derives a compact normalized alpha path for the Home field's enhanced pointer layer; this path preserves transparent gaps so overlapping background specimens remain reachable without weakening the semantic link fallback. Because the stage already draws that validated 3200 px WebP, in-place zoom narrows the SVG `viewBox` and needs no second image or smaller derivative enlarged into a false high-resolution view.

### 12.0 Photo delivery without runtime transformations (Gate 6)

[ADR 0021](decisions/0021-specimen-photos-on-a-free-static-host.md) moves specimen photographs out of Git and makes every image width a file that already exists, so no server resizes an image on request:

- **Masters and variants.** `writeSpecimenMaster` (used by `pnpm media:process`, package ingest and hosted publication) writes the master into ignored `.staging/photos/outgoing/{SPEC-ID}/`. Publication then writes it, with WebP variants 320, 480, 640, 800, 1,024 and 1,600 px wide below its own width (quality 85, alpha 100; the master keeps quality 90), to `specimens/{SPEC-ID}/{view}-{hash}/{width}.webp` in the private archive repository `Rasmus-allesoee/skull-collection-media`. A folder never changes once published; a replaced photo, or a change to the variant widths or quality, gets a new folder (`scripts/lib/photo-folder.ts`), so an older deployment still finds every width it asks for. Widths and hosts live in `src/config/photos.ts`.
- **The host.** The archive's `public/` is the static assets of the Cloudflare Worker `skull-collection-media` on the owner's free account (no script, so requests are free and unlimited). `_headers` sends `Access-Control-Allow-Origin: *`, a one-year immutable cache and `Cross-Origin-Resource-Policy: cross-origin`. The free plan allows 20,000 files per Worker version; publication refuses to pass 19,000, and the next host is a new Worker added to `photoHostOrigins`, named by each record's `origin`.
- **Recorded facts.** `content/media-files/{SPEC-ID}.json` (schema in `src/domain/content/photoFiles.ts`) records each photo's folder, master dimensions, bytes and SHA-256, subject bounds, hit path, duplicate fingerprint with its settings, and every variant's width, height, bytes and SHA-256. Only publication writes it. `pnpm validate:media` and the content build read these records instead of image files; the checks that need pixels (transparency, transparent corners, sRGB, stripped metadata, dimensions) run on the master before upload, and a committed WebP under `public/media/specimens/` is an error.
- **Order.** `pnpm media:publish` prepares the outgoing masters into the archive, commits and pushes the archive (the durable copy), deploys the host with `wrangler deploy`, fetches every recorded file from the host and checks its bytes, type, CORS and caching, then builds the content. Pages refer to a file only through a record committed after that. A failed step leaves the host and archive as they were for the earlier files, and running it again reuses the prepared folders.
- **The loader.** `next.config.ts` sets a custom `next/image` loader (`src/lib/imageLoader.ts`) whose widths are exactly the variant widths plus 3,200. A photo-host URL maps to the variant of the asked width, or to the master when the master is no wider; a `/media/…` path maps to its build-time variant under `/_img/{width}/media/…`, which `pnpm media:variants` writes before every build and dev server from the site's own images (Home, map, methodology, preparation and comparison reference; ignored output); anything else, such as iNaturalist's reference photos in the form, is used as it is. `/_next/image` is never requested.
- **CORS.** The Compare field's layers and the PNG export load photos with `crossOrigin="anonymous"`, so the canvas stays exportable. Nothing else does: a browser cannot reuse a plain download for a CORS request, so the specimen page's scale comparison, which shows the same master as the gallery, would load it twice (`tests/e2e/exhibit.spec.ts` fails on any photo requested twice). Every page policy's `img-src` names the photo hosts.
- **Takedown and rollback.** A takedown deletes the photo's folder from the archive, redeploys and removes its record and declaration in an ordinary pull request. Because published paths never change, an earlier Vercel deployment still finds its photos, and `wrangler rollback` restores an earlier host version.
- **Tests.** Four published masters are kept as fixtures under `tests/fixtures/photos/` for the photo-metrics and fingerprint tests; `pnpm submissions:photo-report` reads the archive's masters.

The committed `scripts/phase-3-1-review-media-source-map.json` is the reproducible filename-to-ID/view map for this bounded migration. It points only into the ignored staging root and cannot make a normal build depend on raw PNGs. `pnpm media:stage:phase3.1` copies those explicitly mapped sources into ignored staging; the ordinary processor then writes/validates the curated derivatives. Four accepted specimens intentionally omit the optional frontal view and compile with warnings, not fabricated files.

Phase 3.2 corrected the six lateral/oblique derivatives for SPEC-0003, SPEC-0013, and SPEC-0018 by restaging their already right-facing reviewed clean masters and regenerating the WebPs through this same processor. This intentionally avoids manual public-file edits: validation recomputes alpha subject bounds, strips metadata, and proves that only the six expected derivatives changed. Lateral declarations already identified those views as right-facing; pixels and metadata now agree.

The gallery client island owns selection, direct controls and keyboard navigation. `GalleryPhotoStage` owns in-place zoom: pure `stageZoom` geometry maps pointer, pinch and wheel input to a zoom factor and an image-space centre, then to the SVG `viewBox`. The SVG keeps its CSS frame and draws outside it, so an enlarged photograph fills the stage. A non-passive wheel listener takes only ctrl/⌘-wheel (including browser-reported trackpad pinches) and, while enlarged, plain wheel until the picture reaches an edge; otherwise the page scrolls and a brief hint explains the modifier. Safari's trackpad `gesture*` events are cancelled and mapped to the same zoom. The stage declares `touch-action: pan-y` at 100%, so vertical swipes scroll natively while pinches and horizontal swipes reach pointer handlers. Enlarged, it declares `none`, and one finger pans. If the visitor has zoomed the page, the stage returns to `manipulation` and gallery swipes and double-taps are ignored. Desktop and mobile-landscape layouts use an independently scrollable right rail; mobile portrait keeps view buttons below the image. Core record content and a no-JavaScript image list remain server-rendered.

Comparison-reference sources use stable IDs under `content/references/`, are processed from ignored local staging through `pnpm media:process:reference`, and are committed only as reviewed WebP derivatives under `public/media/references/`. They pass the same sRGB, alpha, dimensions, subject-bounds, and metadata-stripping checks as specimen assets. Content compilation also derives the normalized alpha hit path for the reference manifest, so its comparison-field pointer target matches the visible silhouette like specimen layers. Exactly one reference is the default.

Owner-supplied Home thumbnail sources remain staging input under `agent_context/home_page/` (plus the separately retained Preparation source at `agent_context/IMG_20251009_154046.jpg`). `pnpm media:process:home` creates only the declared 1200 px-longest-edge sRGB WebPs under `public/media/home/`; `content/home/home-media.json` owns each stable ID, public path, alt text, credit, and reserved-rights state. Normal content/media validation rejects a missing, undersized, non-WebP, or metadata-bearing derivative and emits a typed generated Home-media manifest.

Mammal measurement methodology image sources remain ignored under `agent_context/measurement_page/`. `pnpm media:verify:methodology-sources` proves exact annotated/raw dimensions, identity canvas registration, correspondence between each encoded primary line/label and the annotation pixels, and the owner-corrected shared/extended dashed guides. `pnpm media:process:methodology` publishes only the five unannotated, transparent, sRGB, metadata-stripped WebPs under `public/media/methodology/`. The canonical overlay manifest retains the original 6000×4000 or 6200×4133 coordinate system and adds an in-bounds presentation viewport per figure; image and SVG are transformed together, so empty transparent canvas can be cropped without altering source pixels or registered coordinates.

The Measurements board derives the displayed mammal badges from the registered line midpoints. The definition dialog reuses `MeasurementDiagramFigure` from the form and Compare, selecting the preferred view first and offering every other occurrence. Mount the isolated drawing only on request. The table keeps its existing fragment IDs and scroll position. Board styles are route-local. Keep the arrow shaft and outline rules available to every consumer.

Page code consumes `MediaAsset` records rather than constructing filenames. That interface permits a later object-store/CDN migration when public media approaches approximately 500 MB.

## 12.1 Calibrated comparison architecture

The specimen-page comparison is a route-independent feature under `src/features/comparison/`, backed by pure calculations in `src/domain/comparison/` and eligible-record queries in `src/data/comparison.ts`.

- Every published specimen with a valid calibrated lateral asset and positive measured or explicitly approximate maximum skull length is eligible; taxon-default status affects labels/order only.
- The current specimen stays primary. The default adult-human reference is first in the selector; the current specimen is excluded.
- Each lateral declaration records `left` or `right`; the comparison image flips in presentation when necessary and source pixels remain unchanged.
- Each comparison-enabled view declares a reviewed measurement basis and pixel span. Bounds may represent verified lateral/frontal/transverse or dorsal/ventral/longitudinal spans; mandible dorsal uses normalized landmark endpoints along one hemimandible. Oblique remains gallery-only.
- Both specimen-page tracks share the same width limit, derived from the available width and both scaled aspect ratios. The larger recorded skull length sets the shared scale. The overlay stacks both tracks about their centres, without anatomical registration. The picker receives only lateral views without workbench hit paths and uses the catalog search normalizer. For each image, transparent-canvas offsets are calculated from `subjectBounds`, so the visible subject—not the file canvas—occupies `length_mm × shared_pixels_per_mm`.
- The same scale factor applies at every responsive size; morphology, aspect ratio, and anatomical endpoints are preserved.
- Difference rows are selected from typed measurement profiles, never display literals: mammal/mammal has six rows, bird/bird nine, and bird/mammal six explicitly labelled functional mappings. Absolute wording and the primary/comparison ratio remain readable without semantic color. Cross-class width/height rows state that their landmarks differ and are not homologous claims.
- Human-reference values are explicitly approximate. A selected record's descriptive note is rendered from that record, not a component literal, and the difference-level approximation explanation appears only when at least one available result uses an approximate source. Fully measured specimen pairs do not inherit human-reference wording. The comparison is physically proportional between subjects, not a monitor calibration or universal human average.
- A selected collection specimen carries its exact nested specimen route into the comparison view and is exposed as a double-clickable, keyboard-accessible link; reference records carry no route and remain non-navigable.

The static `/compare` route now composes the same records, scaling engine, image primitive, selector, and difference renderer inside one client workbench island. Its Server Component loads canonical comparison subjects directly and prerenders the approved default pair, calibrated views, and semantic measurement table. The island restores versioned query state through `window.location` and `popstate`, leaving the route free of API handlers, runtime databases, Orama, MapLibre, and external data requests.

Inside that island, every active view is projected into one 1,480 × 900 world from its reviewed image calibration and a shared pixels-per-millimetre factor. Deterministic arrangement helpers own initial positions and fitted-camera recovery; ordinary arrangements rebuild all placements and fit the complete active set when layers change or a preset is reapplied. Overlay mode groups every active layer by view token across all subjects. Movement selects Custom and new layers are added alongside retained placements. The optional field snapshot in [ADR 0020](decisions/0020-shareable-comparison-edits.md) restores placement, stacking, rigid rotation and per-view colour and opacity controls over the analytical query. The camera and active selection remain local. Pointer movement writes layer transforms through animation frames and commits state on release, while keyboard arrows, explicit z-order/removal controls, zoom buttons/slider, `Fit all`, and `Reset layout` provide complete non-pointer recovery. Fitted-camera bounds use calibrated visible alpha subject rectangles, and the figure/image wrappers are pointer-transparent so only hit paths positioned within those rectangles can intercept selection. Ordinary desktop wheel/trackpad events remain document scrolling; a non-passive native listener consumes only modified wheel input for camera zoom and suppresses page scrolling/page zoom, while Cmd/Control-modified empty-space drag and two-finger touch provide camera navigation.

Compare receives both compiled measurement references from its Server Component. Measurement previews use the submission form’s `MeasurementDiagramFigure`, class-specific definition numbers and preferred views. The selected profiles determine available methods independently of the directed pair. Only an open preview mounts the annotated image.

The subject rail is deliberately compact and height-bounded by the desktop workbench row. Subject cards and table headers share the same stable-ID reorder operation, while common/scientific names remain visible in analytical headers. Card and table reordering preserves the selected Difference pair's positional Skull slots and remaps its record IDs to the subjects now occupying those slots; subject removal retains the existing valid-ID fallback semantics. Card `dragstart` creates a temporary, exact-size clone in `document.body` and passes it to `DataTransfer.setDragImage`; `dragend` and unmount cleanup remove the clone, keeping the native preview limited to the card rather than the surrounding rail/workbench. The measurement section derives a primary profile-aware matrix plus a full union of selected profiles' primary/additional keys; cross-class width/height mappings are independent of the chosen Difference pair. Comparison images use the validated full public WebP directly so Next's thumbnail-sized optimizer response cannot become the limiting resolution at field zoom.

Workbench downloads stay client-side. The CSV serializer projects only the selected records' original numeric measurement keys and measured/approximate status into long or wide rows; it never serializes display-level mapped rows or computed Difference text. The PNG renderer is loaded only after an export request. It snapshots the visible viewport, camera, calibrated layer geometry, placements, stacking, per-view rotation, colour matrix, opacity, label/scale-bar state, and existing public WebP paths before decoding images, then composites at up to three times CSS resolution within bounded canvas dimensions. The two backgrounds are pure black or a canvas reproduction of the UI grid/radial surface. Selection outlines, menus, and editing controls are outside the exported composition. Decoding/encoding errors surface as an inline status and do not download an incomplete image.

## 13. Styling and component architecture

Tailwind utilities operate on semantic CSS variables defined in the global token layer. Components use domain-oriented names and small variants rather than a generic theme library. Native HTML is preferred; accessible Radix primitives are permitted only where native elements cannot provide robust dialog/popover behavior.

Server components own the museum shell, Home composition and hub previews, taxonomy landings, default catalog model/cards, static record content, methodology source loading, and route metadata. Client components are placed at the lowest practical interactive boundary. Home enhances the field and the source selector. The field uses photo hit paths and same-origin scan silhouettes. Visible moving scans interpolate adjacent half-degree mesh renders, and the 120° sweep loads in four 30° sheets, each about three seconds before it is needed. One shared clock (`src/features/home/fieldClock.ts`) moves the scans and the drift in the same frames, 30 times a second, because every screen update costs the operating system about the same however little changed. Never start a second animation loop or a running CSS animation in the field. The depth filters sit inside the moving layer, so a still photograph is filtered once instead of on every frame. A turning scan applies the same filter to each small view on its canvas (`data-toned`) and hands it back to the stylesheet when it stops, is highlighted or is selected. Browsers without a canvas filter keep using the stylesheet. Click outlines follow the turning only while a pointer is over the field. Focused scans use the transparent full-turn sheet for the shared turntable controls. Focus settles the scene and offers a separate Load 3D action. This creates one isolated viewer document with the existing camera and original geometry. Closing it destroys the frame. The directory uses native links and CSS only. The combined catalog island receives serialized published records and owns only discovery/view state; it keeps real links and prerendered default content. Native dialog controls own filters, measurement/age/condition guidance, and compact multi-specimen selection; the taxonomy drawer uses one responsive semantic nested-list component with a mobile focus trap; Home's comparison card is now a normal `/compare` link and does not embed workbench code. The measurement island receives a serialized validated reference model and adds hover/focus names, touch previews, synchronized selection, table-to-diagram targeting with originating-row restoration, and a compact non-modal detail panel over static figures and the complete semantic table. That panel tracks and inversely scales against the Visual Viewport during browser pinch/page-scale zoom, so it remains in the visible corner without a backdrop while the diagram stays usable. Accessibility state—names, expanded/selected/current semantics, live result/search changes, Escape, and focus restoration—is part of component APIs, not a post-release patch.

The owner-authorized `/guides/skull-preparation` route now prerenders the complete reviewed beginner guide, bounded illustrated workflow, semantic comparison tables, native method disclosures, inline citation popovers and a complete reference list from `.generated/preparation-guide-v1.json`. The restricted MDX compiler parses allowlisted literal Figure/Aside/Details/Subheading/Disclosure blocks and descriptive media links without executing JSX; strict frontmatter, stable heading/disclosure/citation/workflow integrity and public editorial-media validation run in the normal content build. The server groups blocks by level-two heading. The reader progressively shows one group or the full article. Fragment navigation reveals and focuses the destination, opening enclosing disclosures. Search builds a local list of passages from the rendered article on first use. The complete reference list, native summaries and article remain available without JavaScript. Eighteen declared WebPs are processed explicitly from ignored masters; ordinary image links and collapsed troubleshooting case thumbnails progressively enhance to native quick-preview/body-level lightboxes, while direct WebP destinations remain available without JavaScript. Normal builds have no staging or network dependency. This implements ADRs 0001–0003 and does not modify collection CSVs or load MapLibre or the catalog search index on the guide. See [skull_preparation_guide.md](skull_preparation_guide.md) for the bounded system and content decisions.

See [design_system.md](design_system.md).

## 14. Metadata, indexing, and semantics

- Route metadata is generated from canonical records.
- Taxon and exact specimen pages have distinct titles and descriptions.
- Canonical and redirect behavior follows [ADR 0005](decisions/0005-species-and-specimen-url-model.md). Specimen, linked model and embed routes share the same historical pairs. Archived taxon overviews redirect to a single destination or list the moved specimens when destinations differ. Linked model geometry stays attached to the physical ID. Publication callbacks match either the original submission or a deployed correction ID.
- Next.js generates sitemap and robots output from published routes.
- JSON-LD is built from validated values and serialized safely.
- Schema.org `Taxon` is used only where its semantics fit; catalog-level `Dataset` metadata is added only after rights/licensing text is internally consistent.
- Open Graph images use validated public media. Concise per-image credit remains in the gallery and the global footer states the all-rights-reserved notice; structured source fields and `RIGHTS.md` remain the authoritative publication boundary even though the earlier large rights panel was removed.

## 15. Security and privacy

The v1 threat surface is intentionally small.

- No secrets are required for a normal local build.
- No untrusted HTML is rendered; MDX components are allowlisted and repository-reviewed.
- No uploads, accounts, application cookie state, advertising, custom events, or runtime content mutations. Vercel Web Analytics is mounted only in the Vercel production environment and records automatic page views without third-party cookies.
- The analytics `beforeSend` boundary removes query parameters and fragments before a page-view URL is sent, keeping free-form catalog searches and URL-backed selection state out of telemetry.
- The public `/privacy` route describes the provider, data categories, production-only boundary, and contact path. Changes to analytics scope require updating that notice and this architecture record.
- EXIF/GPS is stripped from published image derivatives.
- Public coordinates are explicit reviewed data, never read from image metadata.
- Production headers include a least-privilege CSP, HSTS, `X-Content-Type-Options`, restrictive `Permissions-Policy`, and `Referrer-Policy`.
- Dependency changes are pinned, reviewed, and scanned by GitHub/Dependabot.
- The production dependency graph currently clears `pnpm audit --prod`; the gray-matter-compatible `js-yaml@3.15.2` security override and the MapLibre maintenance decision are recorded in ADR 0008.
- Draft notes and staging files are Git-ignored and excluded by schema publication state.

Security headers are introduced alongside the feature hosts they must permit, then verified in release hardening.

## 16. Environments and deployment

| Environment | Source | Purpose |
|---|---|---|
| Local | Working branch and local content | Development and authoring |
| CI | Pull-request commit, clean install | Deterministic checks and production build |
| Preview | Vercel pull-request deployment | Visual/content review against exact commit |
| Production | Vercel deployment from `main` | Public site only |

Phase 7 uses Git-connected Vercel deployments: feature branches create Preview deployments and only `main` creates Production. The canonical metadata URL resolves from an explicit `NEXT_PUBLIC_SITE_URL` override or Vercel's stable production-domain environment value. The v1 name is `Skull Collection`, the public contact is `rasmus.allesoee@gmail.com`, and the first release uses the assigned production domain `https://skullwebsite-xi.vercel.app`. Release completion requires deployed header/metadata checks, a reversible rollback exercise, and tag `v1.0.0`. The v1.0.1 follow-up adds `@vercel/analytics` in a small client island rendered only when `VERCEL=1` and `VERCEL_ENV=production`; the component forces production mode and redacts query parameters/fragments before sending page views. Local and Preview builds render no analytics component, and the privacy notice is part of the public route/sitemap. `next build` type-checks with `tsconfig.build.json`, which leaves out tests: deployments omit `tests/` (`.vercelignore`), so a test that imports a fixture there would otherwise fail the deployment's build. `pnpm check` still type-checks everything.

For same-network phone/tablet development, `dev:network` binds to `0.0.0.0`, while `next.config.ts` supplies exact loopback and currently detected non-internal IPv4 values to `allowedDevOrigins`. Visitors use the computer's LAN IP, never the bind address. This prevents the Next.js development HMR WebSocket from being rejected and repeatedly reloading the page. `preview:network` is the production-like fallback and has no development HMR channel.

## 17. Verification architecture

### Pull requests

- frozen lockfile install;
- formatting, lint, and strict typecheck;
- unit/component tests;
- production build of the live collection;
- production build of the reference collection, and Chromium Playwright smoke/accessibility tests against it;
- content/media validation and invalid-fixture diagnostics.

### Tests and a growing collection

Publication adds specimens and taxa on its own: an approved submission arrives as a pull request that merges itself once CI passes (submission plan section 8.3). So no test may need editing when the collection grows. Every test runs on a frozen reference collection: the 16 taxa and 19 specimens published when the tests' counts, search results and layouts were written (`scripts/lib/reference-collection.ts`).

- **Unit and component tests:** every loader reads the compiled collection through `src/data/collectionSource.ts`, which `src/test/setup.ts` replaces with the reference records. A test that reads content sources or generated files itself filters them with the same helpers.
- **Browser tests** run against `pnpm build:e2e`, an ordinary production build of the reference collection (`SKULL_TEST_COLLECTION=reference`). Their global setup refuses a build with later records.
- **The live collection** is checked by `pnpm validate:content`, `pnpm validate:media` and the ordinary `pnpm build`, which pre-renders every live page. CI runs both builds: the live one first, then the reference one for the browser tests.

Move the reference forward only together with the expectations that depend on it. The golden ingest cases keep their own, older baseline (`goldenBaseline` in `tests/fixtures/submissions/repository.ts`).

### Phase and release gates

- Chromium, Firefox, and WebKit journeys;
- manual keyboard, screen-reader spot checks, reduced motion, and 360–390 px layouts;
- visual snapshots for core page families;
- broken links/media, metadata, structured data, third-party requests, and console errors;
- Lighthouse budgets and security headers.

Testing details and phase ownership live in [implementation_plan.md](implementation_plan.md).

## 18. Operational rules

- `docs/project_status.md` is the only current-state ledger.
- GitHub issues/milestones track active implementation tasks; do not introduce another backlog system.
- Every phase ends with verified evidence and one coherent Git checkpoint.
- Data corrections are ordinary reviewed changes, not database hotfixes.
- Dependency updates run through CI and are not merged merely because they are automated.
- Generated outputs can be deleted and rebuilt; sources, snapshots, and migrations cannot.

## 19. Accepted ADR index

- [ADR 0001: Static-first Next.js App Router](decisions/0001-static-first-nextjs.md)
- [ADR 0002: CSV and MDX content compilation](decisions/0002-csv-mdx-content-compilation.md)
- [ADR 0003: Curated web media in Git](decisions/0003-curated-web-media-in-git.md)
- [ADR 0004: Build-generated client search and route-lazy map](decisions/0004-client-search-and-route-lazy-map.md)
- [ADR 0005: Species-first pages with stable specimen URLs](decisions/0005-species-and-specimen-url-model.md)
- [ADR 0006: Curator-facing specimen crosswalk](decisions/0006-curator-facing-specimen-crosswalk.md)
- [ADR 0011: Specimen 3D viewer and free asset delivery](decisions/0011-specimen-3d-viewer-and-free-delivery.md)
- [ADR 0012: Inline specimen 3D and model discovery](decisions/0012-inline-specimen-3d-and-model-discovery.md)
- [ADR 0013: Model catalog and independent scans](decisions/0013-model-catalog-and-independent-scans.md)
- [ADR 0021: Specimen photographs on a free static host](decisions/0021-specimen-photos-on-a-free-static-host.md)
- [ADR 0022: Published skull reference measurements](decisions/0022-published-skull-references.md)

New ADRs are reserved for decisions that materially change data identity, public URLs, deployment, security, ownership, or cross-cutting technology. Phase 3's static rank routes/catalog queries and optional class-specific columns extend ADR 0001, 0002, and 0005 without changing the accepted source-of-truth, identity, URL, or runtime boundaries, so no new ADR is required. Small implementation choices belong near code or in the relevant canonical document.

## 20. Specimen 3D viewer and model delivery

The owner approved [ADR 0011](decisions/0011-specimen-3d-viewer-and-free-delivery.md) and [the maintained implementation plan](plans/3d-specimen-viewer.md) on 2026-11-13. The dedicated `/species/{taxonSlug}/specimens/{specimenId}/3d` route is a static HTML shell with a client viewer activated explicitly by the visitor. Published-model eligibility controls route generation and specimen/taxon entry actions. Model files are served from the free Cloudflare static-asset host recorded in each published declaration. A draft (a model whose file is not uploaded yet) is available only through deliberate local preview, so production never links to a missing file.

The renderer is Three.js through stable React Three Fiber on WebGL2, with a shared camera controller for centred orbit and opt-in Auto Depth, procedural studio illumination, runtime material variants, and a single optional postprocessing composer. Camera/control/material/effect state has separate ownership. The renderer module and source model do not load while ordinary photographs are selected or on an unactivated dedicated viewer. Feedback 2 adds an on-selection same-origin embedded document that reuses this renderer; see ADR 0012. Demand rendering stops after controls settle; resource ownership handles cancellation, unmount, bitmap closure, workers, and context-loss fallback. One source geometry is retained; display-resolution changes are not mesh LODs. The unlit source-texture and UV-checker modes reuse that geometry, bypass the composer/tone mapping, and retain source UV transforms. A small generated UV grid has explicit runtime ownership and disposal. Native help/Model Info dialogs stay inside the fullscreen root so they work in the browser top layer; CSS tied to their native open state locks background scrolling without leaking an imperative body-style change on unmount; statistics come from maintenance-inspected declarations, with no model request on opening. Settings start closed on both surfaces and on fullscreen entry. The height-bounded right overlay serves wide layouts. Narrow layouts put a scrollable panel beneath the icon toolbar, including in fullscreen. State class names use an explicit array join so class formatting cannot strip their separators.

`content/models/` declarations compile offline into `.generated/models-v2.json`, independently of photographic `MediaAsset` arrays and specimen-record identity and measurements. The model ID and revision determine the asset paths. A confirmed specimen link determines the nested viewer URL. An independent model URL under `/3d/{modelId}` redirects permanently to that nested viewer after linkage. Both use the same exhibit and workspace. Large packages are prepared in ignored staging and served directly by the static asset host. Source and inventory hashes link the original scan to the delivered bytes. `content/model-assets.json` retains published rollback paths.

The 3D document/decoder paths receive narrowly scoped WASM, worker, embedded-image blob-fetch, and configured model-origin permissions. Surrounding pages permit same-origin frames while retaining their existing worker/WASM/connect restrictions; MapLibre keeps its independent tile/worker policy. Only the embed endpoint changes anti-framing to SAMEORIGIN and self ancestors. Other pages still deny being framed. The child and host validate both origin and source Window for expansion messages, enabling a parent-sized fullscreen fallback without a broad renderer policy on the museum. Enter and leave the 3D document with native navigation, following ADR 0009's document-CSP constraint. Draco/Meshopt decoders are copied deterministically from the pinned Three package into ignored `public/model-decoders/` with MIT/Apache notices; no runtime decoder CDN is required. The bundled Basis transcoder fails this production policy because its JavaScript glue requires `unsafe-eval`. KTX2 preparation experiments remain available, but KTX2 publication is rejected and local viewing fails clearly until a separately pinned CSP-compatible upstream build is integrated and tested. Do not weaken CSP to bypass that gate.

Maintenance uses a loopback asset server and an explicitly enabled local calibration inspector. It exports source-space landmarks/quaternion settings; the compiler derives a positive uniform metre scale from canonical specimen measurements. It creates no public administrative route, runtime write API, account system, or database. Draft preview/candidate flags are rejected on Vercel. Source geometry is unchanged unless a separately reviewed evidence-based intervention is approved.

The local `models:preview` launcher checks the prepared package bytes against their declarations and starts the loopback model server and development command. It can serve all drafts or one selected model. The local inspector can work on an eligible draft before it has a poster. Ordinary builds validate posters and compile only eligible public entries. `models:publish` prepares the asset inventory, uploads it, verifies the hosted bytes and promotes the drafts in one explicit maintainer step.

The selected host is Workers Static Assets on Workers Free with its included hostname, no application Worker script, and no paid binding. Wrangler can generate a platform no-op 404 stub for asset-only deployment; this is not a custom request-processing feature. Account/publication and live URL verification remain explicit maintenance actions. The main application stays on its existing host, and production release approval remains separate.

### Inline view, discovery, and camera follow-up

The catalog server adapter overlays eligible ID, href, poster, and turntable fields onto specimen cards. Each model card hydrates one small `ModelTurntablePreview` island without Three.js. On intent it fetches the same-origin, hash-versioned WebP sheet, which needs no CSP change. It draws frames to a canvas and never requests models or decoders (ADR 0014). Articulated models (ADR 0015) are rigged at load: the mandible node is reparented under a pivot at the declared condylar hinge, and part visibility and jaw angle are applied imperatively from viewer settings. Inspection raycasts skip hidden parts. The local `models:turntable` command captures those sheets through a `window.__skullTurntable` hook that exists only for draft-preview records. `models=1` intersects search and feature filters on the same physical specimen, restores through history and reload, and shows native poster cards to the exact model. `/3d` projects all eligible models, including pending specimen links, into the same model card. It filters static cards by names, aliases, ID, class, rank and available specimen facts. The server projects the canonical hierarchy for represented taxa. The model suggestions use local results and poster URLs, and selection opens the viewer by document navigation. Both catalogs share the resize behavior and compact card CSS with related exhibits using the same card CSS. Home and the header advertise the catalog when a model is browsable. The catalog retains the ordinary CSP, and viewer documents receive the 3D CSP on native navigation. Published canonical viewers and the published catalog enter the sitemap.

Gallery models remain distinct from photographic `MediaAsset`s. The model view sits directly after the lateral photograph, and its thumbnail records selection through the native `#specimen-3d` fragment. Selecting it shows a `ModelTurntablePreview` of the same hash-versioned sheet as the catalog cards, inside a load button. The preview needs no model, decoder or CSP change. Only that explicit load mounts `EmbeddedModelFrame`, and the child starts the renderer when it is running inside that frame. A loaded flag lets the visitor return to the viewer without reloading the preview. Photo inspection continues to cycle photographs only. The compact gallery heading link enters the dedicated document by native navigation. A new specimen ID remounts the gallery, preventing an old specimen's selection from silently starting another model. Returning to photographs removes the frame and its renderer context. The frame exposes the shared inspection toolbar and settings. In compact layouts it reports only the measured controls height; the parent validates the message origin, source Window, and numeric bounds before adding that height to the shared photographic stage size. Its host owns background inertness/scroll restoration and fills the parent viewport for non-native fullscreen; child dialogs and focus remain in the viewer document. The embed is noindex, absent from the sitemap, and excluded from page-view analytics.

Perspective and true orthographic cameras share loaded geometry, controls, and an anatomical frame. Field of view is 1–179° (35° default); 180° is excluded because the perspective projection is singular at that angle. Projection changes retain camera orientation, anchor position on screen, and apparent scale at the active depth; resize preserves zoom relative to the exact bounds fit for the current camera direction. Initial/reset/preset framing fits all eight world-bounds corners with a small margin, including narrow screens. Near/far planes follow camera depth to retain telephoto precision while zooming. Camera controls never replay a stale command or reload the asset.

Centred orbit uses the anatomical centre as a fixed pivot and a world-up yaw with bounded pitch. A rigid camera transform keeps the centre at the same screen position after panning. Selecting either navigation mode preserves the camera pose. Auto Depth uses nearest visible triangle picks on the loaded skull at drag or zoom start. A rigid camera orbit keeps an off-centre pivot under the original pixel. The zoom math preserves an anchor under the pointer in both projections. Empty-space rotation reuses the last surface point or anatomical centre. A same-origin worker builds the indirect three-mesh-bvh index for large static triangle meshes after their first display, under the existing viewer CSP. Raw Three.js picking is the exact fallback while indexing or if the worker is unavailable. Indices belong to the renderer session and do not enter the model package or photographic document.

Optional three-point `orientationReference` evidence defines the reviewed midsagittal plane independently of the two scale endpoints. The quaternion must place those points at constant Z; frontal inspection targets that plane rather than an asymmetric bounding-box centre. The mesh, original glTF transforms, texture, and reference length stay intact.

## Gate 7 public presentation

The four public contribution resources are static and included in the sitemap. The submit and status pages remain excluded. Enter the form with a native link to apply its CSP. After hydration, the form consumes the landing page’s `#start` once and creates a draft only when none are stored. A direct visit shows the chooser. The server supplies fixed-size SPEC-0003 photo references to the empty slots. These examples remain outside draft storage and submission payloads. The guide index uses native fragments and CSS, with all sections available without scripting. A small optional client control reveals two images with a keyboard and touch range slider. The shared measurement figure is a client component because Next’s image loader runs there. Diagram selection, definitions, examples and page composition stay on the server. Home projects three sets of aggregate counts to a small client selector.

The data guide reads the shared vocabulary and methodology references. The photo guide reads the rule configuration, severities, view instructions and published silhouettes. The frontal comparisons use SPEC-0003’s published photo through the shared image loader. Metadata-stripped WebP examples under `public/media/contribute/` are teaching illustrations, served by the standard local variant pipeline. They never enter the specimen host, form fingerprints or calibration data.

## Gate 9 correction workflow

The form retries a lost finish response once using the same upload token. A retry succeeds only for the stored payload. Competing versions of one revision return a conflict. The server checks the bounded set of photo headers concurrently and reads status lists in groups of eight. Publication runs one at a time with up to 100 pending approvals (`queue: max`), checking up to 1,000 open pull requests for reserved IDs.

The static record endpoint under `/contribute/submit/records/{specimenId}` exposes only editable facts and a version digest. The server reads its own generated correction bases. Recompute the digest from the canonical specimen at publication. Bind revisions to the same target and version, and check the reviewed target against intake. Processing includes an escaped change summary. The shared writer compares previous JSON before replacement and restores prior bytes on validation failure. No master or delivery file is written. Keep the private publisher in sync with `scripts/submissions/intake-repository/`.

Test IDs alone cannot freeze edited records. The test-only source fixture in `tests/fixtures/submissions/reference-records.json` supplies the original 16 taxa and 19 specimens for reference builds and the earlier golden subset. The normal build validates the live records.

## Skull statistics

`scripts/lib/skull-references.ts` validates `content/skull-references/` and writes `.generated/skull-references-v1.json`. `src/domain/statistics/` compiles, matches and describes the references without React. The specimen page prerenders the charts in `src/features/statistics/` as HTML and SVG, with no request of their own. Three small client islands add interaction: `ChartTips` reads tooltip text from the marks' `data-tip` attributes, `SizeScatter` switches regions of the graph on and off, and `ReferenceTable` filters, groups and sorts rows that are already in the page. Round every coordinate that `SizeScatter` prints, because server and browser differ in the last digit. Pass the table plain rows without individual skull values. Everything stays readable without JavaScript. Matching rules are in [ADR 0022](decisions/0022-published-skull-references.md).

`/statistics` ([ADR 0023](decisions/0023-collection-statistics-page.md)) is prerendered from `src/data/collectionStatistics.ts`, which reuses `compareSpecimen`, so both pages always agree. One client island in `src/features/statistics/collection/` holds the picture, filters and table. `src/domain/statistics/collection.ts` turns reference groups into one position per skull. `src/domain/statistics/stage.ts` places the photographs as pure functions, and `stageLayout.ts` maps each question onto them. The stage writes positions as shares of its size, so the prerendered page has a picture before scripts run. Moving between questions changes only these numbers, and CSS animates them. The address holds the question, measurement, sort, filters and highlighted skull. The filters reuse the Species catalog's parameters and panel.
