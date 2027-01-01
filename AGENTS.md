# AGENTS.md — Skull Collection repository index

This file is the mandatory entrypoint for every coding agent or maintainer working in this repository. Read it before editing. Keep it current whenever important rules, plans, Markdown documents, commands, or context sources are added or changed.

## 0. RASMUS INFORMATION TO AGENT (DON'T DELETE)

### Ask when my preference matters

When a decision is subjective, has meaningful tradeoffs, or depends on my preferences, ask me before choosing. Present the main options with a brief explanation of the tradeoffs, clearly indicate your recommended option, and let me select.

Do not ask about routine implementation details, obvious best practices, or choices that are easily reversible and do not meaningfully affect the result.

When uncertain whether my opinion matters, prefer asking rather than assuming.

### GitHub authentication

GitHub authentication is verified valid in the user’s regular Terminal; if Codex’s sandbox reports an invalid token, treat it as an environment mismatch, and use the available authenticated GitHub integration for remote operations.

## 1. Mission and current boundary

Build a fast, visually led online natural-history museum for animal skulls. Photography leads; taxonomy, measurements, specimen provenance, preparation, rights, and citations are progressively disclosed.

Current phase: **v1.3.0 is live**. Gate 9 is implemented on `codex/gate9-corrections`. Correction proposals must preserve specimen identity, original rights and credit. Follow [ADR 0005](docs/decisions/0005-species-and-specimen-url-model.md) for all historical links. Use the same reviewed path for owner corrections. Consult `docs/project_status.md` for current verification and the merge map.

Use the owner-selected public v1 name **Skull Collection** from central site configuration.

**3D boundary (released in v1.2.0):** The owner approved [the maintained specimen 3D plan](docs/plans/3d-specimen-viewer.md); it shipped in v1.2.0 from `main`. [ADR 0011](docs/decisions/0011-specimen-3d-viewer-and-free-delivery.md) owns fidelity and free delivery. [ADR 0013](docs/decisions/0013-model-catalog-and-independent-scans.md) adds the 3D catalog, independent model IDs, and later specimen linkage. Preserve uploaded geometry and one active model per linked specimen. Handle orientation and reference scale through local maintenance. [ADR 0015](docs/decisions/0015-articulated-mandible.md) adds declared skull/mandible articulation with part toggles and a jaw hinge: through the mandibular condyles in mammals and the quadrates in birds. Model files are served from the owner's free Cloudflare static-asset host (`skull-collection-models.skull-collection.workers.dev`). `draft` only means a model's file is not uploaded yet; `pnpm models:publish --confirm-free-account` uploads, verifies and promotes every draft in one step. Seven models are published, and the gannet SPEC-0011 is a draft until its upload. SPEC-0003, SPEC-0011, SPEC-0015 and SPEC-0018 use the articulated mandible controls. KTX2 publication is blocked until a CSP-compatible Basis build is integrated. See project status for current verification and next actions.

**Specimen submissions (approved, in implementation):** The owner approved [the specimen submission plan](docs/plans/specimen-submission-system.md) on 2026-12-01 with every recommendation (P1–P12), and [ADR 0016](docs/decisions/0016-reviewed-community-specimen-submissions.md) is Accepted. It replaces the owner's CSV workflow with one reviewed submission system for the owner and external contributors. OD1–OD4 are one-click review, hybrid photo rules, balanced required fields with family as the minimum identification, and any mammal or bird. Implementation proceeds gate by gate on `agent/specimen-submission-system`; follow the plan's gate order. Gate 2 built the shared submission domain in `src/domain/submissions/` with thresholds in `content/submissions/rules-config.json` and the package-mode command `pnpm submissions:ingest` ([content data model](docs/content_data_model.md) section 20). Gate 3 (complete 2026-12-04) added the form at `/contribute/submit` in package mode (`src/features/submission/`, unlinked and `noindex`, with its own CSP); calibrate photo-rule thresholds with `pnpm submissions:photo-report`. Country borders for LOC-OUTSIDE are public-domain Natural Earth data in `content/submissions/country-borders.json`, rebuilt only with `pnpm submissions:borders` from a download kept in ignored `.staging/`. Gate 4 (complete 2026-12-06) added automatic cut-outs ([ADR 0018](docs/decisions/0018-automatic-cutouts-python-worker.md)): a pinned Python worker in `scripts/submissions/cutout/` runs BiRefNet Dynamic, with BiRefNet lite as the second opinion, and is set up with `pnpm submissions:cutout-setup` (environment and models in ignored `.staging/`). The checks and the owner's failure policy live in the pure `src/domain/submissions/cutout.ts`; never publish a flagged cut-out without the owner's choice. MEAS-PHOTO compares width and height ÷ length with the dorsal and lateral outlines. Gate 5 added the checking model ([ADR 0019](docs/decisions/0019-checking-model-in-the-form-and-trimmed-cutouts.md)): u2netp (`content/submissions/checker/`, pinned in `photos.checker`) runs through `onnxruntime-web` in the form's photo worker, so every photo check runs before Submit, and in processing, where it trims BiRefNet's cut-out to the skull. Its outline is for checks and trimming only, never published. Owner decisions Q1 (an incomplete skull records the length of what remains), Q2 (a map pin is published where placed), Q3–Q5 (cut-out sign-off, failure policy, Dynamic), Q6 (photo checks run in the browser before Submit, on a small checking model's outline; the published cut-out stays in processing) and Q7 (the email is verified by a code in the form, so nothing is asked of a contributor after Submit) are in plan section 16. Every submission path must use `evaluateSubmission` and `ingestProposal`; never write a submitted record by hand, and never add a rule without a registry ID, a firing test case and a clean run over the published collection. Age, condition and other answer criteria live once in `src/domain/vocabulary/`. Gate 5's services exist ([setup record](docs/plans/specimen-submission-setup.md)): the owner authorized the agent to set them up on 2026-12-07 and lifted the rule that the agent never sees a key. That record lists the stores, repositories, GitHub Apps, Turnstile widget, mailbox and every variable name. The website generates its own signing key and keeps it in each private Blob store. Hosted intake (route handlers in `src/app/api/submissions/`, logic in `src/server/submissions/`, the form's hosted mode, `/contribute/status`, revisions and withdrawal) is built and closed unless `SUBMISSIONS_OPEN` is `owner` or `open`. It is merged into `main` (#53), and Gate 5 is complete (2026-12-11: the owner's production submission was published as `SPEC-0020`); production intake is open to the owner only (`owner`, since 2026-12-10) until Gate 8, and the Gate 5 branch's preview stays open for that branch only; change a stored status only through `updateStatus`/`applyEvent`, never by overwriting `status.json`. The private review repositories' workflows are canonical in `scripts/submissions/intake-repository/` and run the website's own `pnpm submissions:intake`; edit them only here and install them with `pnpm submissions:sync-intake` (architecture section 4). Owner decision Q9 (amended 2026-12-09): the agent tests the private beta on the preview, and the owner submits one specimen on production (setup record, "Production check"). A species' Red List status comes only from the server's own GBIF check (`src/server/submissions/gbifCheck.ts`, stored as `review.iucn_category`), never from the browser; ingest then publishes a threatened species' community point generalized to about 10 km with `coordinate_generalization` (P7). Never write or move a generalized point by hand. The security review is plan section 10.5. **Gate 6 (complete 2026-12-17, #62, [ADR 0021](docs/decisions/0021-specimen-photos-on-a-free-static-host.md)):** specimen photographs are not in Git. They live on the free static host `skull-collection-media` as each master plus fixed WebP variants, with the private archive repository `Rasmus-allesoee/skull-collection-media` as the durable copy; `content/media-files/{SPEC-ID}.json` records what was published and the build reads it instead of image files. Publish photos only with `pnpm media:publish` (or ingest, which uses the same library); never edit a `content/media-files/` record or a published host folder by hand, and never commit a WebP under `public/media/specimens/`. `next/image` uses the custom loader in `src/lib/imageLoader.ts`, so no image is resized on request. Only Compare may load photos with CORS (architecture section 12.0). Gate 7 merged in #63. [Gate 8 operations](docs/plans/specimen-submission-operations.md) cover intake controls, incidents and privacy. Only Maintenance may pause or rotate keys. Unanswered revisions close after 90 days. Check project status for launch evidence. Gate 7 adds `/contribute`, `/contribute/photo-guide`, `/contribute/data-guide`, `/contribute/terms` and submission privacy copy. Keep the editorial WebPs in `public/media/contribute/` separate from specimen records. Keep guide fragments aligned with rule and field targets. Use document navigation to enter the form. A people icon marks community cards. `source=curator` or `source=community` filters physical specimens on Species, Map and 3D. Home totals default to both sources. Opening the public form, pushing, merging and deploying still need the owner's explicit request. The owner approved Gate 8 launch and release on 2026-12-18. Check the live endpoint before assuming access.

**Skull statistics (approved 2026-12-23):** Follow [the plan](docs/plans/skull-statistics.md) and [ADR 0022](docs/decisions/0022-published-skull-references.md). Reference measurements live in `content/skull-references/REF-####.json`, one file per source, with values exactly as printed. Check scanned tables as images and verify citations before entering them. Never pool sources, simulate skulls, infer a specimen's sex from its size, or enter a measurement whose landmarks differ. Always show both sexes. Let the charts and numbers answer instead of sentences. `/statistics` compares the whole collection ([ADR 0023](docs/decisions/0023-collection-statistics-page.md)): it reuses the specimen page's comparison, gives a skull of unknown sex a position that counts both sexes equally, never calls a young skull unusual against adults, and never stores a visitor's own values.

## 2. Mandatory reading order

1. `AGENTS.md` — repository rules and source hierarchy.
2. `docs/project_status.md` — current phase, completed work, blockers, evidence, exact next action.
3. The active task/issue, relevant section of `docs/implementation_plan.md`, and the applicable maintained plan indexed in `docs/plans/README.md`.
4. `docs/project_overview.md` — product scope, routes, journeys, and feature requirements.
5. `docs/architecture.md` — technical boundaries, rendering, data flow, and integration rules.
6. `docs/content_data_model.md` for any content, taxonomy, ID, CSV, citation, measurement, location, or media change.
7. `docs/design_system.md` for any UI, content presentation, interaction, responsive, motion, or accessibility change.
8. Relevant accepted records in `docs/decisions/`.
9. `docs/competitive_audit.md` only when working from reference-site patterns.

The historical approved master plan is `agent_context/website_plan_from_planmode.md`. Canonical working guidance now lives in `docs/`; do not create a competing plan. If documents conflict, stop, identify the conflict, update the canonical sources deliberately, and record material decisions as an ADR.

Substantial new feature plans belong in `docs/plans/`; material decision records remain in `docs/decisions/`. Maintain a plan as implementation discoveries change its recommendations, alternatives, evidence, and remaining gates. Proposed plans do not silently supersede implemented canonical contracts. Do not relocate historical owner prompts merely to populate the new directory.

## 3. Non-negotiable product rules

- English interface; scientific, English, and Danish names/aliases searchable.
- Species/taxa are the primary browsing experience; every physical skull has a stable nested specimen URL.
- Taxon/specimen identity, public slugs, and published URLs are never silently regenerated.
- Uncertain and genus-level identifications are permitted only with explicit rank/qualifier/confidence labels.
- Missing data never becomes zero or a fabricated date. Use “Not recorded” and “Not applicable” semantics.
- Exact public coordinates are used when explicitly known; approximate and unknown precision remain explicit. Never infer points from locality text or image EXIF.
- The site has no user accounts, runtime database/CMS, advertising, custom events, 360° sequences or AI animal overlays. Hosted intake uses private uploads and mandatory human review. 3D models load on demand. Analytics is limited to automatic page views on public production without tracking cookies.
- Gate 7 adds public guidance, contact, terms and a link to the form. Never open production sending to visitors without owner approval.
- The public repository contains curated public assets only.
- Code is MIT; photographs, written content, and collection data remain separately reserved under `RIGHTS.md`.
- Prioritize technically appropriate, extensible solutions. Do not weaken architecture merely because the owner is new to web development; explain choices clearly instead.

## 4. Architecture invariants

- Node.js 24.x is required (local validation baseline: 24.18.0), with pnpm 11.21.0, Next.js 16.4.6, React 19.3.1, and strict TypeScript.
- Next.js App Router and React Server Components by default; client islands only for search/filters, gallery, calibrated comparison, guidance/specimen-chooser dialogs, the preparation guide reader and citation previews, a future interactive tree, the approved route-local specimen 3D viewer, the model-card turntable preview, MapLibre, the specimen submission form, the Home field and totals selector, the contribution availability notice, the optional photo guide comparison slider, and the skull statistics tooltips, graph regions and reference table, and the collection statistics page (one island for its picture, filters and table).
- Specimen 3D follows `docs/plans/3d-specimen-viewer.md` and ADRs 0011–0015. Keep `content/models/` distinct from photo and specimen data. Large source and delivery assets stay ignored. `pnpm models:preview` validates the prepared packages and serves every model, drafts included, on loopback by default. `/3d` lists eligible scans using renders of the meshes, with the Species catalog's search field, shared filter panel and sort controls and URL parameters; a scan whose specimen record is pending matches only while no filter is active. The Species 3D mode intersects specimen filters and opens the precise linked model. An independent scan uses its stable model ID and published taxon while the specimen record is pending. All viewer surfaces share centred orbit by default, an Auto Depth toggle, and the full settings. Settings start closed, with a right accordion drawer on wide stages and a tabbed bottom panel on narrow stages; explanations open from ⓘ popovers, and the toolbar's Original texture toggle switches from the default Photographic display. The gallery's 3D entry follows the lateral photograph and records its selection with the `#specimen-3d` fragment. It shows a turntable preview, and only clicking that preview mounts the isolated same-origin viewer (ADR 0012). The parent validates child layout/fullscreen messages by origin and Window. The narrow decoder/asset CSP is limited to viewer documents. Model cards scrub a 36-frame turntable WebP sheet whose frame 0 is the poster. All posters share one lateral-oblique camera and are rendered only by `pnpm models:turntable` against the running local preview (ADR 0014). Cards never load models, decoders, or Three.js.
- Known public routes are statically generated and useful before interactive JavaScript finishes.
- Canonical structured sources are one JSON file per taxon (`content/taxa/TAX-####.json`) and per specimen (`content/specimens/SPEC-####.json`) under schema version 8 ([ADR 0017](docs/decisions/0017-per-record-canonical-sources.md)), cited MDX, and reviewed media/reference declarations. A record states only what is recorded: an omitted field means its documented missing value, and explicit defaults are rejected. Write records with the canonical serializer in `src/domain/content/sources.ts`; `pnpm content:table` gives read-only spreadsheet views.
- Normal builds never call a live spreadsheet, GBIF, map API, or runtime database.
- Taxonomy refresh is explicit, reviewed, snapshotted, and never silently rewrites identifications.
- Generated JSON/search/GeoJSON is replaceable, ignored build output—not hand-edited source.
- Keep the public collection map and its MapLibre bundle on `/map`. Preserve the complete semantic list and the separate contribution pin picker. Derive Places from recorded country codes and locality labels. In view scopes only the list, never the map source or the camera.
- The Measurements class links switch between `/methodology` (21 mammal definitions, 24 SVG occurrences, five curated derivatives) and `/methodology/birds` (nine definitions, 12 occurrences on the three published SPEC-0004 WebPs). Bird definitions and native WebP coordinates live in `content/methodology/bird-measurement-*`. Keep numbering class-specific across the board, comparison links and submission form. Annotated positional sources remain ignored evidence; the production page uses only metadata-stripped WebPs plus programmatic SVG geometry, non-destructive registered presentation viewports, adaptive viewport-aware tooltips/previews, and a complete semantic table. Centre mammal badges on the dimension lines and preserve the registered bird labels. Open table previews in place using the same `MeasurementDiagramFigure` as the submission form.
- Home server-renders an art-directed field with up to 16 subjects (nine on phones). Cycle by nine to cover every featured subject without a fixed collection ceiling. Curator photographs use compiled silhouette paths. Eligible scans include independent models and use the transparent full-turn renders from ADR 0014. Resting scans use separate half-degree renders for a steady 120° sweep. Keep movement pausable and respect reduced motion and data saving. Move everything in the field on the one shared clock in `src/features/home/fieldClock.ts`, because every screen update costs the operating system the same however little changed. Selecting a scan focuses its preview in place for pointer, horizontal swipe and keyboard rotation. Only Load 3D creates the transparent same-origin viewer under `/3d/{modelId}/embed` (ADR 0012). The source selector scopes eight totals and their links, leaving the field independent. The eight destinations are normal links with static previews. Home never loads MapLibre or the search index.
- Page code consumes typed records and `MediaAsset` interfaces, not constructed filenames or raw CSV rows.
- True-to-scale comparison uses explicit reviewed per-image calibration spans tied to canonical measurements. Lateral orientation remains explicit; dorsal/ventral use reviewed maximum-length spans, frontal uses the profile-appropriate width, mandible dorsal uses a diagonal hemimandible landmark span, and oblique remains ineligible. Approximate reference measurements must remain labelled as approximate.
- The static `/compare` route composes one client workbench island over the shared comparison domain: one to five subjects, at most ten calibrated view layers, one shared physical-scale world/camera, shareable per-view placement, stacking, rigid rotation and display edits ([ADR 0020](docs/decisions/0020-shareable-comparison-edits.md)), one directed class-aware difference pair, URL-backed analytical state, and a semantic responsive table. Client-side CSV downloads expose only selected subjects' original recorded measurement values and statuses; a high-resolution PNG captures the current visible field with either pure black or the UI backdrop. It does not load MapLibre, Orama, a runtime database, or external data.
- The schema-version-8 specimen record is one format for every class: mammal, bird, and fallback profiles control applicability and presentation without parallel specimen tables. An omitted measurement compiles to `not_recorded` inside the profile and `not_applicable` outside it; recording a value outside the profile fails validation. The optional `species_name + specimen_id_raw` pair is a legacy curator crosswalk only; immutable `SPEC-####` remains the public identity. Public condition evidence belongs only in `condition_description`; private `distinguishing_features` notes never enter canonical or generated public data. `record_source` is `collection` or `community`; community records need their `SUB-` submission ID, a contributor credit and `contributor_licence_v1`. Identification certainty lives on the specimen, not the taxon.
- The catalog taxonomy drawer, no-JavaScript nested list, rank pages, search rank documents, and cards are projections of the same published class → order → family → genus → taxon hierarchy. A family-level taxon (rank `family`, qualifier `indet`, slug `{family}-indet`) has no genus and attaches directly to its family node in every projection. Both catalogs share the size slider and compact card styles with the same taxonomy filters. Related exhibits use the same cards. Keep top-level navigation destinations free of breadcrumb trails and use the shared `site-breadcrumb` style below them. The catalog defaults to a continuous common-name grid. `sort=browse` groups by family. The drawer and family headings filter in place, and exhibit breadcrumbs open the scoped catalog. Preserve public rank pages for inbound links, indexing and no-JavaScript navigation. Any comprehensive Phase 3.3 tree must preserve tree/list route parity and cannot invent group characteristics or divergence claims.
- On `/species`, the URL restores `q`, `mode`, `models=1`, `class`, `scope`, controlled-value filters, length/mass bounds, `sort`, `direction`, card `size` and photo `view`. Only this catalog projects additional photo angles. Keep Medium and lateral as defaults and label missing-angle fallbacks. Compare and card photography must follow a matching specimen. The physical-skull filters are one shared live panel (`CatalogFilters`) whose value counts respect every other active choice. The generated Orama artifact is replaceable ignored output and loads only after a query is entered.
- Preparation media links use the typed editorial-media contract, a native portal lightbox as progressive enhancement, and a direct WebP link as the no-JavaScript fallback. Troubleshooting cases remain native disclosures with their details collapsed by default.
- Accessibility targets WCAG 2.2 AA and is part of component/API design, not a later overlay.

## 5. Content and media safety

Local context paths:

- `agent_context/3d_model/feedback_4_3d_model.md` and its screenshots — owner input for the Home 3D preview, hare render, marten roughness, first-click gallery activation, and the centred orbit default with opt-in Auto Depth. The Home preview master stays in ignored `agent_context/3d_model/home-3d-models-preview-master.png`.
- `agent_context/3d_model/prompt_add_new_models.md` — owner input for the dedicated 3D catalog, specimen-linked 3D card previews and three new local scans. ADR 0013 owns independent model identity and the linkage path.
- `agent_context/3d_model/feedback_3_3d_model.md` and its two mobile screenshots — owner input for Auto Depth navigation, compact bottom settings, photo-height stages, and native gallery 3D navigation.
- `agent_context/3d_model/3d_model_settings_panel_group_titles.png` and `3d_model_viewing_area_too_wide.png` — owner evidence for feedback 5: the compact settings panel, distinct group headings and the taller desktop stage (plan section 17.10).
- `agent_context/3d_model/specimen_page_3d_button_poor.png` — owner evidence for the awkward boxed `3D ↗` gallery heading button, replaced by the Explore in 3D link (plan section 17.11).
- `agent_context/3d_model/3d_model_missing_v1.png` and `3d_model_missing_v2.png` — evidence of the ordinary development build excluding the draft hare model. Use the local preview command documented in README.

- `agent_context/3d_model/feedback_2_3d_specimen_page.md` and its two screenshots — owner-approved follow-up: midline orientation calibration, camera projection/FOV, catalog 3D links and URL-backed model-only filtering, interactive final carousel entry, and compact exhibit heading. [ADR 0012](docs/decisions/0012-inline-specimen-3d-and-model-discovery.md) owns iframe/CSP/fullscreen boundaries; the maintained 3D plan owns current details.
- `agent_context/3d_model/feedback_1_3d_specimen_page.md` and its four screenshots — owner-approved local viewer refinement: larger stage, icon controls, right-side fullscreen drawer (explicitly selected), individual/group resets, unlit texture, UV checker, orientation adjustment, and on-demand Model Info. Canonical behavior lives in the maintained 3D plan/design/data documentation; screenshots remain ignored evidence.
- `agent_context/3d_model/` — ignored photogrammetry discussions, the owner's `prompt_3d_planning.md`, and source GLBs for the approved specimen 3D viewer. Never publish these files directly. The maintained implementation plan is `docs/plans/3d-specimen-viewer.md`; approval and asset-publication gates are explicit there. Actual commands and local-review instructions live in `README.md`; `scripts/models/sources.json` is the explicit source allowlist, and `.staging/models/` is ignored package/experiment/release evidence.

- `agent_context/skulls_meta.csv` — incomplete illustrative draft; ignored by Git; never production input.
- `agent_context/skull_images_clean/` — local high-resolution staging images; ignored by Git; never publish directly.
- `agent_context/species_list.md` — rough inventory; not verified taxonomy.
- `agent_context/prompt_initial_plan.md` — original user brief.
- `agent_context/prompt_begin_phase_1.md` — Phase 0/1 authorization.
- `agent_context/website_plan_from_planmode.md` — approved historical master plan.
- `agent_context/prompt_phase_2_raccoon_dog_slice_feedback.md` — owner review that defines the Phase 2.1 refinement scope.
- `agent_context/prompt_phase_2.1_raccoon_dog_slice_feedback.md` — owner review that defines the Phase 2.2 refinement scope.
- `agent_context/implement_interactive_true_to_scale_skull_comparison.md` — owner-approved functional specification for the Phase 2.2 comparison component.
- `agent_context/website_screenshots/` — owner-supplied visual targets and defect evidence for Phase 2.2; context only, never runtime assets.
- `agent_context/class_aware_dynamic_measurement_architecture.md` — Phase 3 design input for the implemented class-aware measurement profiles and comparison matrices; canonical rules live in `docs/` and executable schemas.
- `agent_context/prompt_phase_3_feedback.md` — owner feedback defining the bounded Phase 3.1 catalog/migration/refinement scope.
- `agent_context/interactive_taxonomic_tree_plan.md` — owner product direction for the Phase 3.1 tree foundation and future comprehensive Phase 3.3 experience; canonical guidance lives in `docs/interactive_taxonomic_tree.md`.
- `agent_context/interactive_tree_sketch.png` and the Phase 3.1 reference-site screenshots — local visual context only, never runtime assets.
- `agent_context/metadata_csv/` — ignored partial spreadsheet exports supplied during Phase 3; migration evidence only, never runtime or canonical input.
- `agent_context/prompt_species_page_redesign_suggestions.md` and `agent_context/species_page_redesign_phase_3_2.md` — owner-approved input and binding Phase 3.2/Phase 4 catalog specification; canonical implemented behavior lives in `docs/`.
- `agent_context/phase_5_map_feature_plan.md` — owner-authored map-only Phase 5 implementation brief; supporting/editorial pages remain deferred.
- `agent_context/home_page/prompt_home_page_redesign.md`, `agent_context/zero-gravity-specimen-field-design-brief.md` and the three Home concepts guide the 2026-12-18 redesign. Only published museum assets enter Home. Use `pnpm models:preview --field` and `pnpm models:turntable --field --all` for the transparent scan renders (README and ADR 0014).

- `agent_context/home_page_plan.md` — owner-authored Home-page redesign implementation brief covering the interactive specimen-field entrance, live collection statistics, destination hub cards, static map preview, and current-route boundaries.
- `agent_context/home_page/interactive_parallax_specimen_field_plan.md` — owner-authored Home hero specification for the interactive parallax specimen field, including its visual intent, interaction, responsive behavior, source boundaries, and acceptance criteria.
- `agent_context/home_page/interactive_parallax_specimen_field_mockup_v1.png` — visual concept reference for the Home hero; context only, never a runtime asset.
- `agent_context/home_page/prompt_hero_field_refinement.md` — owner feedback defining the bounded Home hero depth/composition and identity-card refinement.
- `agent_context/home_page/hero_specimen_labels_error.png` — owner visual evidence for hero identity-card clipping; context only, never a runtime asset.
- `agent_context/home_page/hero_too_big_hitboxes.png` and `agent_context/home_page/hero_too_big_hitboxes_v2.png` — owner visual evidence for broad/overlapping Home hero hitboxes; context only, never runtime assets.
- `agent_context/home_page/hero_mobile_big_pop_up_error.png` — owner visual evidence for oversized mobile Home identity cards; context only, never a runtime asset.
- `agent_context/measurement_page_plan.md` — owner-authored measurement-page product specification covering the `/methodology` reference page, programmatic SVG overlays, supplied measurement definitions, interaction, and acceptance criteria.
- `agent_context/comparison_page/prompt_comparison_page_redesign.md` — owner brief for the compact Compare redesign. Keep the picker shared with specimen pages and follow the current contract at the top of `docs/skull_comparison_page.md`.
- `prompt_comparison_page_plan.md` — owner feedback and expanded product direction for the standalone comparison workspace; the approved implementation contract is `docs/skull_comparison_page.md`.
- `agent_context/measurement_page_feedback_v1.md` — bounded owner review of the first `/methodology` implementation; owns the refined geometry, compact detail surface, diagram order/cropping, mobile preview, and table-linking requirements.
- `agent_context/mobile_tooltip_too_large_hide_skull.png` — owner visual evidence for the v3 mobile preview refinement; context only, never a runtime asset.
- `agent_context/prompt_preparation_guide_redesign.md` — owner brief for the step-by-step reader, sticky navigation, comparison tables and inline sources. Keep the complete static article, all existing fragment links and the Full guide option. See [the guide contract](docs/skull_preparation_guide.md).
- `agent_context/preparation_page/` — ignored owner preparation brief/photographs, the feedback-supplied oily-patch, brain-material, adipocere, dark-skull, and mummified-badger sources, and generated degreasing master; maintenance-only input. The canonical page system is `docs/skull_preparation_guide.md`; reviewed content/media live under `content/guides/`, and `pnpm media:process:preparation` creates the validated public derivatives.
- `agent_context/prompt_prep_guide_page_feedback_v1.md`, `troubleshooting_adipocere_feedback.md`, `reddit_processing_carcass_101.md`, `animal_bone_preparation_guide.pdf`, and `JoNSC-Vol7-Munoz-Saba_et_al_2020_Dermestidae_cleaning.pdf` — owner feedback and ignored research inputs for the bounded preparation-guide v1 overhaul and its local refinement; canonical decisions and reviewed citations live in `docs/` and `content/guides/`. The refinement also records the reviewed OddArticulations maceration and adipocere pages as external sources.
- `agent_context/measurement_page/` — local measurement-page staging context including the three owner-supplied bird JPEG references in `annotated/` (the lateral image has different framing and the numbers differ by view). Other inputs include annotated positional references, the supplied measurement-description CSV, and the source prompt; these inputs are not runtime assets until explicitly promoted through the canonical content/media pipeline.
- `agent_context/website_screenshots/localhost_3000_species.png` — ignored before-state visual evidence only, never a runtime asset.
- `agent_context/specimen_page/prompt_specimen_page_redesign.md` — owner brief for the compact shared species and specimen display. The record and measurements sit beside the gallery by default at desktop widths. The three follow-up screenshots in the same folder cover Wide view, photo fullscreen, compact 3D settings and the turntable background. The specimen switcher uses lateral previews, the scale comparison supports an overlay and length sorting, and the static SVG locator uses the public point and local Natural Earth borders. See the [design system](docs/design_system.md) and [architecture](docs/architecture.md).
- `agent_context/skull_statistics/` — owner-supplied papers behind `REF-0019` to `REF-0023`. Cite their numbers only. Never publish the files.
- `agent_context/species_catalog_page/filter_pop_up_poor_design.png` — owner evidence for the oversized “Filter physical skulls” dialog, replaced by the compact live filter panel shared by the Species catalog, map and `/3d`; context only, never a runtime asset.
- `agent_context/specimen_upload_system/prompt_contribute_page_feedback.md` — owner feedback on submission and privacy layouts, separate angle and quality guidance, and future animal groups.
- `agent_context/specimen_upload_system/new_user_specimen_upload_page.md` — owner brief for the unified specimen submission system and the public contribution page. The maintained plan is `docs/plans/specimen-submission-system.md`.
- `agent_context/photo_quality_checks/` — owner-supplied calibration photographs for the submission photo-quality rules: `no_background/` (116 transparent PNG cut-outs) and `original_background/` (76 unedited JPEGs with their backgrounds). Measurement input only; never publish or commit them.
- `agent_context/` as a whole is now ignored by the root `.gitignore`, so new local context stays out of Git by default. Files that were already tracked (the 21 listed by `git ls-files agent_context`) remain tracked.

Phase 2 uses only staging metadata row `ID = 1` and the six `mårhund_*_1.png` files as migration evidence for `TAX-0001` / `SPEC-0001`. The reviewed canonical values live in `content/`; never make a normal build depend on the ignored staging sources. Owner feedback supersedes the initial slice's display wording and condition classification, but it does not authorize inventing unrecorded pathology, trauma, teeth-set, skeleton, age-evidence, or reuse facts. The Phase 2.2 adult-human comparison source is also ignored staging input; only its reviewed declaration and processed public WebP derivative belong in Git.

Phase 3.0 expanded the one canonical `specimens.csv` header with reviewed mammal/bird measurement fields and explicit statuses. Phase 6 completed the audit of 22 taxon rows and 52 specimen rows while retaining the 15-taxon/18-specimen public set reconciled to 104 images. Raw exports/masters remain ignored; 31 source specimens without reviewed media remain deferred and three are rejected. The final decisions live in `docs/phase_6_migration_audit.md`.

Archival `.af`, PSD, camera originals, TIFF/PNG masters, raw workbooks, private notes, and EXIF/GPS-bearing media stay outside Git. Public specimen derivatives use immutable specimen IDs and canonical views only after `pnpm media:process` and `pnpm validate:media` confirm metadata stripping and the rest of the media contract. Public comparison references use stable reference IDs and the separate `pnpm media:process:reference` maintenance command.

Before any content/media edit, read `docs/content_data_model.md`. Do not invent stable IDs, taxonomy, measurements, rights, credits, dates, or public-safe notes. Drafts may be incomplete but must remain build-safe and unpublished.

## 6. Repository map

```text
src/                 application routes, features, typed domain/compiler and data loading
content/             per-record taxon/specimen JSON, published skull references, reviewed MDX, media declarations, taxonomy snapshots
public/media/        curated site WebPs only (specimen photos are on their host, ADR 0021)
scripts/             content, taxonomy, fixture and media tooling
tests/e2e/           Playwright journeys and accessibility smoke tests
docs/                canonical specifications, status, and ADRs
licenses/            third-party licence notices; shipped with deployments (docs/ is not)
docs/plans/          maintained feature/migration plans, indexed by approval state
.github/              CI, issue forms, PR template, dependency updates
agent_context/        planning context plus ignored local source/staging data
```

Do not move responsibilities across these boundaries casually. Material source-of-truth, URL, identity, deployment, rights, or cross-cutting technology changes require an ADR.

## 7. Commands and quality gate

Use the pinned toolchain and frozen lockfile:

```bash
corepack enable
corepack install
pnpm install --frozen-lockfile
pnpm check
pnpm build
pnpm build:e2e
pnpm exec playwright install chromium
pnpm test:e2e
```

Available focused commands are documented in `README.md`. `validate:content`, `validate:media`, and `test:fixtures` are real blocking checks; `content:build` emits replaceable ignored artifacts. Taxonomy refresh and media staging/processing are explicit maintainer commands, never implicit build steps.

No test may need editing when the collection grows, because approved submissions publish themselves once CI passes. The reference record fixture in `tests/fixtures/submissions/reference-records.json` preserves pre-correction facts. Every test runs on the frozen reference collection (`scripts/lib/reference-collection.ts`): unit tests through `src/test/setup.ts`, browser tests against `pnpm build:e2e`. Never write a live collection total into a test ([architecture](docs/architecture.md) section 17).

Before a checkpoint:

- run the checks proportionate to the change;
- inspect staged paths/diff and ignored-file behavior;
- ensure private/staging/generated/unrelated files are absent;
- update canonical docs and this file when rules/commands/context changed; and
- add exact verification evidence and next action to `docs/project_status.md`.

## 8. Git and GitHub workflow

- Initial repository bootstrap occurs on `main` as explicitly approved.
- `main` is the stable, deployable integration branch. For this solo project, do not create a permanent `dev` branch; use short-lived task branches instead.
- After bootstrap, branch from the latest `main` using `agent/<short-description>` and use focused draft pull requests.
- Keep each branch and pull request focused on one phase, coherent feature, or independent fix. If an unrelated bug or improvement is discovered during a phase, record it separately, create a new branch from the latest `main`, and merge that fix into `main` before merging the updated `main` back into the phase branch. A change may remain in the phase branch when it is genuinely required for that phase.
- Use a conventional commit title with a prefix such as `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, or `ci:`. The title should summarize the main change without trying to describe every edited file.
- A title-only commit is appropriate only for a small, single-purpose change whose title fully explains what changed. When a commit changes several meaningful things, or when its title does not provide enough information, include a structured commit body after a blank line; this will usually apply to most non-trivial commits. Explain the important implementation changes that are not obvious from the title and why they were chosen; do not turn the body into a file-by-file change list. Structure the body as a `What changed:` heading and a `Why:` heading, each followed by bullet points (`- `), one point per bullet. Never write either section as one block of prose (owner instruction, 2026-12-05).
- Never stage unrelated user files silently. Audit the complete scope before commit/push.
- One coherent verified checkpoint closes each phase; do not mark status complete on code presence alone.
- Stage and commit each coherent implementation or fix as its own checkpoint; do not accumulate unrelated changes into one giant commit.
- **Commit automatically (owner standing instruction, 2026-11-28).** Committing needs no approval. As soon as a coherent, logical piece of work is complete and its proportionate checks pass, commit it on the current task branch without asking. Commit along the way during long tasks instead of leaving everything for the end. Before each commit, audit the staged scope. Leave out unrelated, private, generated or owner files that the task did not create. Mark that checkpoint in `docs/project_status.md` as committed. Never commit failing or half-finished work only to save progress. This covers local commits only. Pushing, opening or merging pull requests, tags, releases, and deployments still need the owner's explicit request.
- Preserve meaningful commit history. Merge completed pull requests with GitHub's `Create a merge commit` / a normal non-squash merge so individual coherent commits remain visible; do not squash or rewrite them unless the owner explicitly requests it.
- After a merge, update local `main` and create the next task branch from the updated `main` rather than from a stale feature branch. Preserve merged feature branches locally and remotely by default; delete one only when the owner explicitly requests deletion. Avoid rebasing or force-pushing branches that have been published for review.
- GitHub issues/milestones are the active implementation tracker. Do not add a second competing tracker.
- Production later deploys only from `main`; no production/Vercel configuration belongs to Phase 3.

## 9. Documentation ownership

| Document | Owns |
|---|---|
| `CLAUDE.md` | Claude Code entrypoint only: it imports this file with `@AGENTS.md`. Keep all rules here so both agents read the same source |
| `README.md` | Setup, commands, high-level repository orientation |
| `docs/project_overview.md` | Product vision, scope, routes, page/feature behavior |
| `docs/competitive_audit.md` | Dated reference-site evidence and adopted/rejected patterns |
| `docs/architecture.md` | Technical system, boundaries, integrations, deployment/testing strategy |
| `docs/content_data_model.md` | IDs, fields, controlled values, taxonomy, citations, media, validation |
| `docs/design_system.md` | Visual tokens, components, interaction, content voice, accessibility |
| `docs/implementation_plan.md` | Phase order, deliverables, dependencies, gates, deferred backlog |
| `docs/plans/README.md` and `docs/plans/*.md` | Maintained feature/migration plans, approval state, reasoning, implementation gates, evidence, and changes in approach; not a competing issue tracker |
| `docs/project_status.md` | Current truth, verification and blockers. Keep one current next action immediately below the snapshot date. Add completed tasks as numbered 0.xx checkpoints, newest first, preserving earlier identifiers. |
| `docs/phase_3_1_migration_audit.md` | Accepted/blocked review-slice records, normalization decisions, Phase 6 obligations |
| `docs/skull_preparation_guide.md` | Preparation page structure, components, source/media contracts, content decisions and verification intent |
| `docs/skull_comparison_page.md` | Approved standalone comparison layout, multi-subject/multi-view calibration contract, interactions, architecture, and acceptance gate |
| `docs/interactive_taxonomic_tree.md` | Phase 3.1/tree-drawer foundations and comprehensive Phase 3.3 requirements |
| `docs/decisions/*.md` | Historical material architecture decisions |
| `CONTRIBUTING.md` | Contributor branch/PR and quality workflow |
| `RIGHTS.md` | Code versus content/media/data rights boundary |

Update documents in the same change as behavior. Do not leave important decisions only in chat, issue comments, or code.

## 10. Definition of done

Work is done only when it matches active scope, handles relevant mobile/keyboard/missing/error/reduced-motion states, respects rights/privacy/security, passes appropriate checks, updates documentation, preserves source boundaries, contains no unrelated/private files, and leaves `docs/project_status.md` accurate.

If blocked by credentials, missing content decisions, rights, or external state, complete all safe local work, record exact evidence and the smallest required user action, then stop without claiming the phase gate passed.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
