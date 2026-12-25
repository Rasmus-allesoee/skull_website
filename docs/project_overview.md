# Project overview

**Status:** Approved product specification

**Working title:** Skull Collection

**Interface language:** English

**Last reviewed:** 2026-09-24

## 1. Vision

Skull Collection will be a fast, visually led online natural-history museum built around consistent, high-quality photographs of real animal skulls. It should feel calm, precise, and contemporary: visitors encounter the skull first, then reveal taxonomy, measurements, preparation, provenance, and cited natural-history information according to their interest.

The site begins with the collector's own Danish specimens but is designed for a larger, carefully curated reference collection. It must be credible enough for identification and comparison, accessible enough for curious non-specialists, and structured enough to remain maintainable as specimens, contributors, countries, and media types grow.

The v1.1.0 release is live at the assigned production domain. It adds the standalone `/compare` workbench and the owner-approved preparation-guide refinement to the v1.0.1 baseline. The museum also includes the shared shell, redesigned Home, class/order/family/genus routes, reviewed 15-taxon/18-specimen collection, catalog discovery, `/map`, and the static `/methodology` reference with 21 definitions, five skull diagrams, and 24 registered SVG occurrences. The comprehensive interactive tree (Phase 3.3), remaining supporting/editorial routes, and any further collection migration remain deferred.

## 2. Product principles

1. **The specimen is the focus.** Large, consistent photography is the primary interface, not decoration around a database.
2. **Structure without clutter.** Taxonomy, filters, metadata, and citations should be systematic while using progressive disclosure.
3. **Species-first, specimen-precise.** Visitors browse taxa; individual physical skulls remain independently addressable and comparable.
4. **Truthful uncertainty.** Missing values, partial dates, approximate locations, and uncertain identifications are explicitly labelled.
5. **Fast by default.** Core pages are statically generated, responsive, indexable, and useful before client JavaScript completes.
6. **Accessible alternatives.** Every map, gallery, and visual measurement aid has a keyboard-operable and text-based equivalent.
7. **Durable sources.** Human-edited source data is validated and compiled; generated outputs are never manually maintained.
8. **Curated growth.** Contributions expand the collection only through documented photography, metadata, rights, and review standards.

## 3. Audience and use cases

### Curious visitors

- Browse striking skull photography.
- Learn what animal a skull belongs to and how it differs from related taxa.
- Understand how a found animal becomes a prepared specimen.

### Naturalists, collectors, students, and educators

- Navigate systematically through classes, orders, families, genera, and taxa.
- Search scientific, English, or Danish names.
- Compare measurements and view a consistent set of anatomical angles.
- Link directly to a particular specimen or cited identification note.

### Potential contributors

- Understand the exact photography and metadata protocol.
- Learn which rights and attribution information are required.
- Contact the curator with a structured proposed contribution.

### Curator and maintainers

- Add or correct records through reviewable CSV/MDX changes.
- Preserve stable IDs and public URLs through taxonomy changes.
- Detect invalid taxonomy, missing required media, or unsafe data before deployment.

## 4. Release scope

### Included in the first public release

- English interface with scientific, English, and Danish search aliases.
- Home, Species, taxonomy landing pages, Map, the illustrated Measurements reference, and the complete Skull Preparation guide.
- Class → order → family → genus → taxon navigation where those ranks exist.
- Search across taxa, taxonomic ranks, aliases, and specimen IDs.
- Species and specimen result modes with skull-length and skull-weight filters.
- A canonical taxon page selecting one default specimen.
- Stable nested pages for each published physical specimen.
- Six-view galleries where available, with lateral view mandatory.
- Measurements, specimen biology, provenance, preparation, rights, and citations.
- A Denmark-first interactive map with an equivalent result list.
- A public contact action in the global footer, without forms or uploads.
- Production-only Vercel Web Analytics for aggregated automatic page views; no custom events or advertising.
- A concise public privacy and analytics notice.
- Static metadata, sitemap, Open Graph imagery, and structured data.

### Explicitly excluded from v1

- Accounts, authentication, saved collections, or user profiles.
- Direct uploads, moderation dashboards, or a public submission database.
- Runtime database or headless CMS.
- Custom event analytics, advertising, and behavioral tracking. Production-only automatic page-view analytics is included in v1.0.1 without third-party cookies.
- 360° turntables and animal-around-skull illustrations. Specimen 3D viewing is an owner-approved addition, published with v1.2.0; see the maintained 3D plan.
- Full Danish interface translation.
- A public API or licensed dataset download.
- E-commerce or monetization.
- The Guides hub, About, Rights, Accessibility, broader methodology sections, comprehensive taxonomy tree, and standalone Comparison page. The owner explicitly deferred these supporting routes from v1 so the first technical release could prove deployment; the Comparison workbench was approved as a focused post-v1 addition on 2026-09-11, and the concise Privacy notice is included in v1.0.1 because production analytics is enabled.

These exclusions describe the original v1.0.0 scope. The standalone comparison workbench and preparation-guide refinement were subsequently approved and shipped in v1.1.0; the remaining deferred items and their prerequisites are tracked in [implementation_plan.md](implementation_plan.md).

The current release includes the standalone comparison workbench and the preparation-guide refinement with reviewed photos, numbered method disclosures, and expandable maceration/adipocere troubleshooting.

## 5. Information architecture

| Route | Purpose | Primary content and actions |
|---|---|---|
| `/` | Museum entrance | Interactive specimen field, eight source-aware totals and eight destination previews |
| `/species` | Main catalog | Indexed search/suggestions, compact class presets, taxonomy drawer, feature/measurement filters, sorting, species/specimen modes, active state, and lateral-image results |
| `/3d` | 3D model catalog | Searchable rendered previews for all eligible scans, with specimen facts where linked |
| `/3d/{model-id}` | Model-only exhibit | Full inspection for a scan whose specimen record is pending, with a stable redirect after linkage |
| `/species/{taxon-slug}/specimens/{specimen-id}/3d` | Linked 3D exhibit | Full inspection and a direct path to the exact specimen's photographs and measurements |
| `/taxonomy/{rank}/{slug}` | Rank landing page | Breadcrumb, rank summary, child index, filtered image gallery |
| `/species/{taxon-slug}` | Canonical taxon display | Default specimen gallery, specimen selector, taxonomy, measurements, collection record, preparation, and reviewed editorial content when available |
| `/species/{taxon-slug}/specimens/{specimen-id}` | Exact specimen display | Same composition focused on one physical specimen, with unique metadata and canonical relationship |
| `/map` | Geographic exploration | Clustered map, filters, selected-specimen popup, synchronized accessible result list |
| `/compare` | Skull comparison workbench | One-to-five calibrated subjects, movable multi-view layers, a directed difference pair, and a class-aware measurement table |
| `/statistics` | Collection statistics | Every skull in one picture with four questions (its species, true size, weight, shape), all common measurements in one table, shared filters, and a visitor's own skull |
| `/guides` | Editorial guide hub | Deferred after the first technical release |
| `/guides/skull-preparation` | Preparation guide | Implemented illustrated five-phase guide, numbered method comparisons, nested maceration troubleshooting, searchable step index, preparation photographs, source-checked practical text and one reference list |
| `/contribute` | Contribution protocol | Acceptance, gaps, four steps, guides, rights and native entry to the form. Live sending availability with a draft fallback |
| `/contribute/photo-guide`, `/contribute/data-guide` | Practical references | Six selectable views, separate photo quality examples and fixes, field criteria, shared measurement diagrams and methods |
| `/contribute/terms` | Contributor terms v1 | Rights retained, display licence, credit and removal |
| `/contribute/submit`, `/contribute/status` | Submission and private review progress | Start opens the first of seven steps directly for new contributors. Returning contributors choose a saved draft or a fresh record. Review, local saves and checks remain available. Package mode or hosted review, revision and withdrawal. Both routes remain noindex and outside the sitemap |
| `/about` | Collector and project story | Deferred after the first technical release |
| `/methodology`, `/methodology/birds` | Illustrated measurement reference with Mammals and Birds links | Five mammal views with 21 definitions or three bird views with nine definitions, anchored definitions, per-view photo toggles, an illustrated measurement picker, in-place table previews and semantic static fallback; identification confidence, taxonomy, missing-data, coordinate, and update sections remain later scope |
| `/rights` | Rights summary | Deferred page; the repository `RIGHTS.md`, per-record rights, credits, and footer notice remain authoritative |
| `/privacy` | Privacy statement | Submission processing, public records, privacy rights, retention and production analytics |
| `/accessibility` | Accessibility statement | Deferred page; WCAG-oriented implementation and release checks remain required |

“Guides” replaces the ambiguous working label “Other Stuff.”

## 6. Core visitor journeys

### Known-species lookup

1. Start search from Home or Species.
2. Enter a scientific, English, or Danish name.
3. Select an exact taxon result.
4. Arrive at the taxon page with its default specimen.

Target: no more than three meaningful interactions from entry to a specimen display.

### Systematic browsing

1. Choose a class such as Mammalia or Aves.
2. Open the catalog taxonomy drawer or its no-JavaScript nested-list alternative.
3. Filter the grid by class, order, family or genus. Without JavaScript, the list opens static rank pages.
4. Select a taxon card or, when needed, open its compact physical-specimen chooser.

The hierarchy, ordinary list, and gallery remain separate but synchronized through the same canonical records and routes: structure supports orientation; images support recognition.

### Measurement-led discovery

1. Open the Species catalog.
2. Select species or specimen mode.
3. Set skull-length and/or skull-weight ranges.
4. Review only records that contain applicable measurements.
5. Clear filters to restore records with unknown values.

Species mode groups physical matches by taxon and reports count/range. Specimen mode shows every matching skull and links directly to it.

### Map exploration

1. Open the Map and filter or move within the Denmark-first extent.
2. Select a cluster or marker, or select the corresponding list row.
3. Review a concise preview with names, specimen ID, locality, image, and precision.
4. Follow the exact specimen link.

The list provides the complete journey when the map cannot be used.

### Preparing a contribution

1. Confirm eligibility and prepare one lateral photograph. Five further views are recommended.
2. Use the data guide for rank, certainty, length, condition and country. Read the credit, rights and privacy notices.
3. Review any findings, using the linked guides without losing a draft.
4. When intake is open, verify the email and submit for curator review. Keep the private status link for changes or withdrawal.

## 7. Page specifications

### Home

The home page establishes the collection as a museum entrance and compact navigation hub, not a generic dashboard or duplicate catalog.

- The first screen is an interactive field of real skulls. The opening scene includes all seven current scans and a mix of curator photographs. Each subject links to its exact specimen, or to the independent scan when a record is pending. The server renders usable links without scripting.
- Pointer and keyboard attention identify a subject. Selecting it brings it forward with its name, scientific identification and record link. Load 3D starts free inspection in place for a scan. Back to field, Escape or empty space restores the same arrangement. Visitors can pause motion or shuffle.
- Eight live totals cover physical specimens, species, photos, 3D models, classes, orders, families and genera. Genus-level identifications do not count as species. Pending scans count only in the unfiltered 3D total. Underlined totals open the relevant destination with the chosen source.
- The directory links to Species, 3D models, Compare, Skull statistics, Map, Measurements, Preparation and Contribute. Each previews what the visitor can do there. The links keep search, maps and the comparison workspace on their respective pages.
- The retired standalone `Find a skull`, `Browse by class`, `Collection tree`, and `Behind the collection` sections are absent. Their useful workflows remain on the destination routes.
- No invented statistics, locations, comparison records, preparation procedures, or future routes are presented.

### Species catalog

The Species catalog at `/species` is the main way to browse every photographed skull.

- The sticky controls combine the title, multilingual search, mode counts, card size, class, taxonomy, filters, 3D, photograph view and sorting. A full medium row fits at 1440 × 696.
- The labelled combobox searches scientific, English, Danish, ASCII-folded, alias, taxonomy, and specimen-ID fields. Suggestions are grouped as ranks, taxa, and physical specimens, retain display spelling, show canonical lateral thumbnails where available, announce status, support Arrow/Escape/Enter and touch, and offer honest loading/error/no-match states.
- Choosing a taxon or a specimen opens its display. Rank suggestions, family headings and the taxonomy drawer filter in place. Exhibit breadcrumbs open the catalog with that group selected.
- Species mode returns one taxon card when any linked specimen matches and reports matching specimen count plus recorded ranges. Specimen mode returns every matching physical record with immutable ID, maximum length, prepared mass, age, sex, condition and date.
- Compact All classes/Mammalia/Aves presets, the responsive taxonomy drawer, controlled-value facets (sex, age, condition, defleshing), and maximum-length/prepared-mass ranges all query the same canonical records. Unknown/non-applicable measurements are excluded only while a numeric range is active and are never zero.
- The taxonomy component is a closed-by-default sticky sidebar at wide widths and focus-trapped drawer at narrow widths. Its semantic class → order → family → genus → taxon list separates the expansion control from the rank filter. Taxon links open the exhibit. A native `<details>` list preserves rank and taxon links without JavaScript.
- The URL stores the query, mode, size, photo view, 3D toggle, class, group, filters, numeric bounds, sort and direction. Direct load, reload and browser history restore these choices. Transient panel open state is intentionally not serialized.
- Common name is the default in a continuous grid. Family groups works in both result modes and remains selected when the visitor switches mode. Explicit common/scientific/numeric sorts flatten the results globally, and every sort has an ascending/descending direction. In Species mode, numeric sorts rank each taxon by its largest recorded matching specimen and use that identified specimen as the visible exact-linked representative. Unknown measurements remain last in either direction.
- The Small, Medium and Large slider changes grid density while keeping the current skull in view where scrolling allows. Lateral is the default photograph. The photo selector changes all visible cards together. A missing angle leaves a labelled lateral view. Cards retain scientific, English and Danish labels, identification uncertainty and the multi-specimen chooser with exact links.
- Removable chips summarize active filters, search and sorting. Clear all preserves mode, card size and photograph angle. Empty results explain measurement exclusion and offer clear/switch-mode recovery.
- The default cards and complete taxonomy links remain in statically prerendered HTML. Search code/data load only after a query is entered. The complete result set remains in one scrollable grid.

### Taxonomy landing pages

- Support class, order, family, and genus using one shared template.
- Display the rank and accepted scientific name clearly.
- Preserve breadcrumbs to the catalog and parent ranks.
- Show child-rank links separately from the image gallery.
- Explain uncertain or incomplete hierarchy rather than manufacturing missing ranks.
- Generate stable, indexable metadata for useful rank pages.
- Group class/order scoped galleries by family; do not subdivide family landings into sparse genus sections.

### Taxon and specimen displays

- Lead with the English, scientific and Danish names and the selected specimen ID. Keep rank, qualifier and confidence prominent when identification is incomplete, uncertain or unassessed. Routine confidence and the identifier are available in the record.
- Use clickable taxonomy breadcrumbs.
- Feature a large, uncropped gallery image with previous/next/inspection controls visible when the stage reaches the viewport top. Treat a normal wide Chrome viewport around 1440 × 696 as the primary desktop composition target while keeping 1440 × 900, narrower desktop, mobile portrait, and mobile landscape responsive. Use a height-responsive main frame and matching, independently scrollable thumbnail rail on the right at desktop and mobile landscape widths; stack thumbnails below the image in mobile portrait.
- Render the active view from the validated full-resolution WebP through its compiled transparent subject bounds so the skull fills the frame without cropping anatomy or enlarging a low-resolution responsive derivative. Thumbnails remain lightweight responsive variants; inspection loads the original validated master directly.
- Support direct thumbnail selection, previous/next controls, focused left/right/Home/End keys, horizontal one-finger swipe at 100%, and concise desktop/touch instructions. Recognize swipe and double-tap only at 100% page scale.
- Zoom and drag the photograph directly in the gallery stage; the owner retired the separate inspection dialog on 2026-11-28. Touch and trackpad pinch, ⌘/Ctrl + scroll, double-click or double-tap, − / + buttons, and `+`/`-`/`0` keys zoom at the pointer, up to 600%. Plain scrolling at 100% scrolls the page and briefly shows how to zoom, so passing visitors are never trapped. Once enlarged, mouse drag, one finger, scrolling and arrow keys pan within the subject, and scrolling past an edge returns to the page. Reset, Escape and changing view restore 100%. Zoom gestures never zoom the page.
- Keep the exact specimen link beside the names. For multiple skulls, offer a thumbnail switcher with ID, measurements, age, sex, condition and available 3D links. Preserve scroll position when switching specimens.
- Pair the gallery with the collection record and measurements on desktop. Keep the gallery first and provide section shortcuts when the data moves below it. A cited profile and skull-identification section return only after useful, reviewed, source-backed prose exists.
- Show the class-specific primary measurements, with additional values in a disclosure and an accessible measurement guide. Place the full-width size comparison after the gallery and record. Visitors can compare the images side by side or fade between centred, superimposed lateral views.
- The scale card compares canonical lateral views using recorded maximum length, compiled alpha subject bounds, explicit orientation, and one responsive pixels-per-millimetre factor shared by both skulls. Default to the reviewed adult-human reference, allow selection from every eligible published specimen/reference, align both skulls to the primary orientation without rewriting assets, and label approximate reference values honestly. Descriptive notes belong to the selected comparison record and disappear when that record has no note. This is a mathematically true relative-size comparison inside the card, not a claim that CSS pixels equal physical millimetres on the visitor's monitor.
- Include a centred keyboard-operable selector with lateral thumbnails, multilingual search and length sorting, including nearest length, plus a class-aware difference table. Mammal/mammal uses six rows; bird/bird uses nine; bird/mammal uses six explicitly labelled functional mappings, including orbital width ↔ maximum width and cranium height ↔ skull height. Cross-class mappings are descriptive comparisons between different landmarks, not claims of anatomical homology. Difference wording and ratio always describe the current page specimen relative to the selected comparison; wording, not color alone, communicates direction. Show the approximation explanation only when at least one displayed difference is actually derived from an approximate source value.
- Show sex, age, condition, ownership, acquisition source and date, and location in the collection record. Use small information buttons for age and condition guides. Disclose identification details, pathology, trauma, missing teeth and skeleton completeness together.
- Show a static locator and a `View on map` link to `/map?specimen={id}` for a public point. Always include a textual locality and coordinate record, with known precision, generalization and uncertainty. Keep MapLibre isolated to the map route.
- Link each skull preparation step directly to the corresponding guide section. Show durations and peroxide concentration when recorded and label any cleaning notes explicitly.
- Keep photography credit concise as `Photo: {name}`. Reserve collection/media/data reuse through the global `© {year} Rasmus. All rights reserved.` footer rather than a large rights panel; detailed legal scope remains in `RIGHTS.md` and the later Rights page.
- Hide an entirely empty optional section. Within a populated group, render missing values as “Not recorded” and non-applicable values as “Not applicable.”
- Give exact specimen URLs unique titles/descriptions and an appropriate relationship to the taxon canonical page.
- The Phase 3 suggestion query supports at most three same-family suggestions and three deterministic collection-wide suggestions. Exclude the current taxon, deduplicate the two sets, and omit empty sections rather than displaying placeholders.

Skull statistics compares the specimen with published measurements of its species. It always shows both sexes, uses young skulls for a young specimen when they exist, and cites every source. The graph shows every region with data and highlights the nearest. Visitors can switch regions off, and filter, group and sort every reference value. Species without a suitable source say so. A link opens the collection statistics with this skull highlighted.

### Skull statistics

- Answer four questions with the same photographs: how unusual each skull is for its species, how large the skulls are at one scale, how weight follows length, and how slender or broad they are.
- Let the visitor choose one of seven measurements and compare with the skull's own sex, males or females.
- List every measurement of every skull in one table below. Search, class and the shared skull filters apply to the picture and the table.
- Name the skulls that cannot be compared and say why.
- Let visitors enter their own measurements for a species. Never store or send them.

### Map

- Open with a large map and a hideable records rail. At narrow widths, show records on demand in a swipeable strip below the map.
- Load MapLibre and OpenFreeMap only on this route. Offer the supported Museum dark, Dark, Light, Standard, and Bright vector styles; do not imply satellite, hybrid, or terrain support.
- Reuse canonical multilingual search, taxonomy scopes, class, specimen facets, and length/mass ranges. Every result is a physical specimen; no duplicate species/specimen mode is needed.
- Search the countries and localities of matching records in Places, then fit their public points. Keep the Denmark fallback for an empty map. Cluster overlaps, show the class mix, expose every member in an anchored scrollable card and allow zooming into the group.
- Keep coincident approximate records individually selectable at high zoom with deterministic small presentation offsets while preserving their canonical coordinates and uncertainty area.
- Keep clustering close to marker-scale physical contact, preserve the current camera when the basemap changes, and retain the current exploratory camera when an unfiltered popup closes. Filtered popup close may refit the active filtered collection.
- Distinguish Mammalia/Aves/fallback markers and exact/approximate precision without relying on color. Render positive curator-supplied uncertainty radii as geographic areas, automatically for a selected approximate specimen and globally through an explicit toggle.
- Synchronize map selection, compact popup, URL, live status, and the complete semantic result list. Preserve filtered published records without points in a `Not mapped` group.
- Keep All results as the default. In view follows the visible points, including cluster members, without filtering the map itself. Rows open specimens directly and a separate target locates each mapped skull. Selected pins use the catalog specimen card with the recorded locality, precision and applicable uncertainty or generalization.
- Keep the map key aligned with the actual local marker assets, approximate marker ring, and circular dashed uncertainty-area rendering, including a usable mobile disclosure.
- Support `/map?specimen={id}` deep links and exact `View on map` links from specimen Collection records. Unknown/unavailable IDs recover honestly without inventing coordinates.
- Keep every exact specimen link usable without JavaScript, WebGL, or provider tiles. Include navigation, zoom, reset, attribution, responsive/touch behavior, reduced motion, and accessible failure/retry states.

### Guides and preparation guide

- Preparation guides use editorial long-form layouts with stable headings and a table of contents.
- The illustrated overview opens any of five steps independently. The sticky index shows the current step’s topics on desktop and opens a contents drawer on phones. Search includes closed sections. Full guide and the static HTML support continuous reading. Method-specific preparation, all five numbered defleshing methods and all three degreasers use native disclosures so visitors open only the instructions they need. Maceration troubleshooting is a smaller `1.1.` disclosure nested visually under `1. Water maceration`.
- The preparation guide covers first-find intake, separation/skinning, method-specific trimming, defleshing, degreasing, optional whitening, teeth/jaw assembly, drying, storage and optional records. Six responsive comparison tables, actionable callouts and anchored source previews on hover, focus and tap support quick reference. Eleven owner photographs, one clearly labelled AI degreasing illustration and six AI-generated condition cues are curated through the media pipeline. Brain-material and dark-skull phrases use brass underlined links; dark-skull and adipocere cases also show square thumbnails that open native lightboxes when JavaScript is available and remain direct image links otherwise. The mummified-badger photograph is linked from the above-ground method comparison, not troubleshooting. Personal and community observations remain explicit and cited recommendations remain claim-linked. See [skull_preparation_guide.md](skull_preparation_guide.md).
- Methodology will later include dedicated illustrated measurement, age-estimation, and specimen-condition sections. The owner must supply/review real-skull landmark and reference imagery; age claims require species-aware citations and caveats.
- Specific chemical or biological safety claims require source review before publication.
- Images, diagrams, warnings, and comparisons should carry information that prose cannot convey as clearly.

### Contribution

- Specify background/surface, lighting, focus stacking, camera alignment, scale/calibration, minimum resolution, color profile, file format, canonical views, and naming.
- Request taxonomy guess, locality/date precision, measurements, preparation, owner/credit, rights grant, and public notes.
- Explain acceptance, requested corrections, attribution, edits, takedown contact, and non-guaranteed publication.
- Use Suggest a correction on a specimen to edit prefilled facts or its identification. Review changes before sending. Owners follow the same route.
- Use direct contact for questions and takedowns. The hosted form handles file transfer while intake is open. Contributors have 90 days to respond to requested changes.

### About and supporting pages

- About remains personal and factual: collection purpose, acquisition sources, ethical/legal context, preparation, photography, and project development.
- The implemented first Methodology section documents the collection's measurement vocabulary without claiming a universal osteometric standard or retroactively redefining stored legacy values. It uses real-skull reference imagery, programmatic annotations, a complete semantic table, and direct links from specimen measurement guides.
- Later Methodology sections still separate observations from external species facts and explain confidence, taxonomy, date, and coordinate semantics.
- Rights and Accessibility pages remain deferred. The Privacy page was added with v1.0.1 because the approved production analytics integration changes the site's visitor-data behavior; it must remain synchronized with the actual provider/configuration.

## 8. Cross-cutting behavior

### Search

- Index taxon, taxonomic-rank, and specimen documents separately.
- Rank exact scientific/common/specimen-ID matches above prefix, curated alias or synonym, fuzzy match, and profile text.
- Normalize case, punctuation, whitespace, and diacritics for matching while preserving original display text.
- Selecting a rank suggestion filters the catalog. Taxon and specimen suggestions open the corresponding display.

### Taxonomy and uncertainty

- Taxon rank and identification qualifier are independent fields.
- Accepted species, subspecies, genus-only records, and uncertain identifications may be published when labelled correctly.
- Scientific-name updates must preserve immutable local IDs and old public URLs through redirects.
- External identifiers support verification; they never replace local identity.
- Repeated hierarchy name/slug pairs must agree across canonical rows so one generated rank URL never acquires conflicting labels or parents.

### Class-aware measurements

- Per-record taxon and specimen files remain the only canonical collection records; bird measurements do not create a second specimen source.
- Mammal and bird profiles control applicability, table order, definition guidance, and comparison rows. Unknown future classes use the conservative shared-field fallback until a reviewed profile is added.
- `not_recorded` means an applicable measurement was not supplied; `not_applicable` is reserved for fields outside the specimen's class profile.
- The exports under `agent_context/metadata_csv/` are ignored migration evidence, not runtime/public files. Phase 6 completed the source-row, rights, note, taxonomy, and publication audit while retaining the accepted 15-taxon/18-specimen public set. Specimen records keep the validated taxon-plus-owner-label crosswalk beside immutable public IDs.

### Photography and gallery

- Canonical views are lateral, oblique, frontal, dorsal, ventral, and mandible-dorsal.
- Lateral is required for publication; absent optional views produce author warnings.
- Images retain transparent backgrounds and consistent framing. Ordinary galleries do not imply common scale; the dedicated calibrated comparison may share scale only for eligible lateral images with recorded maximum length, compiled subject bounds, and explicit orientation.
- Rights and credit attach to every asset/record.
- Public captions use `Photo:` plus the stored credit. The public footer carries the concise all-rights-reserved notice; structured rights fields continue to enforce publication safety even when no dedicated rights panel is rendered.

### Accessibility

- Meet WCAG 2.2 AA for the v1 scope.
- All functionality is keyboard operable at 360 px and larger.
- Focus is always visible; target sizes and control labels remain usable on touch.
- Color, hover, motion, or map position is never the sole carrier of meaning.
- Motion respects `prefers-reduced-motion`; zoom/fullscreen preserve focus and expose an escape path.

### Performance and resilience

- Core pages are statically prerendered.
- Lighthouse mobile targets: Performance at least 90; Accessibility, Best Practices, and SEO at least 95.
- LCP at most 2.5 s, CLS at most 0.1, and INP at most 200 ms under the agreed lab profile.
- Shared initial JavaScript targets at most 170 KB gzip, excluding route-lazy map code.
- Above-the-fold mobile imagery targets at most 250 KB where the photograph remains credible.
- Builds do not depend on GBIF, a map service, or another runtime database.

## 9. Content success and publication rules

A record may be marked `published` only when it has:

- a unique stable local ID and valid link to its taxon;
- an identification rank/status and reviewed taxonomy state;
- a public slug or stable nested URL;
- a lateral hero image with alt text, credit, and rights state;
- no invalid cross-record references;
- public-safe provenance and notes; and
- a valid default-specimen relationship when it is a taxon.

Draft records may be incomplete but must remain build-safe and invisible in production output.

## 10. Product acceptance criteria

The first public release is complete only when:

- known taxa are reachable through search or taxonomy in at most three meaningful interactions;
- all routes in the release scope have reviewed content and responsive states;
- every published taxon/specimen passes schema, relationship, media, rights, and taxonomy validation;
- a complete keyboard journey works from Home to an exact specimen;
- map content has equivalent non-map access;
- automated and manual release checks in [implementation_plan.md](implementation_plan.md) pass;
- no draft/private files or unexpected third-party requests are present in production; and
- production rollback to the previous Vercel deployment and Git tag has been tested.

## 11. Naming and future change

The owner selected “Skull Collection” as the public v1 name. The first deployment uses its assigned Vercel domain and `rasmus.allesoee@gmail.com` as the public contact. The existing repository-created skull favicon is the no-cost v1 mark; a custom domain or replacement identity can be added later without changing product structure.

The Phase 2.2 specimen-page scale card established the reusable calibrated comparison primitives now composed by the approved post-v1 `/compare` workbench. The workbench supports up to five selected subjects and ten calibrated view layers while retaining one explicit directed measurement-difference pair. A shared link can restore a freehand layout and per-view image adjustments. The owner later authorized analysis-ready CSV export of selected source measurements and a field-only PNG export. Split sliders, 360°, illustrations, direct contributions, database administration, custom-event analytics, localization, and broader data export remain deferred work and require their documented prerequisites and a new scope decision.


## 12. Specimen 3D addition

The owner approved the [specimen 3D viewer plan](plans/3d-specimen-viewer.md) on 2026-11-13. Models belong to a published taxon and may link to a confirmed physical specimen. The **3D models** navigation and Home preview open the complete catalog once eligible scans are available. The Home card illustrates rotation and close inspection with two renders of the hare scan. Its controls match the Species catalog: the same search field (common, scientific or Danish name, class, order, family, alias, or model or specimen ID), the shared filter panel and the sort select with its direction toggle (common name, scientific name, skull length, skull mass). Filters read each scan's linked specimen record, so a scan whose record is pending is hidden while a filter is active. Model suggestions open the exact scan. The query, class, rank, filters, sort and three card sizes share the Species URL parameters. The 3D taxonomy tree includes only taxa with eligible scans. Each card opens its viewer directly. Pending specimens have “Not recorded” metadata. The Species catalog's `models=1` mode shows rendered cards for matching specimen-linked models and links to the complete catalog.

The visitor explicitly loads one full-quality model, then rotates, pans, zooms, switches texture/material modes, adjusts lights and effects, and can expand the view. Ordinary browsing requires only static images. Help and technical facts sit behind compact controls. Inspection includes unlit original texture, a numbered UV checker, and group and individual-slider resets. Orientation and reference-linked scale preparation belong to the maintainer workflow. The five current scans are published; their files are served from a free Cloudflare static-asset host. AR, downloads, clipping/measurement tools, and multi-model 3D comparisons require later scoped work.

The linked gallery heading’s 3D link opens the dedicated page. The 3D thumbnail follows the lateral photograph. It shows a turnable preview of the scan on the gallery stage, and clicking that preview loads the interactive gallery viewer. All viewer surfaces share the full toolbar, closed-by-default settings, and orthographic/perspective camera controls. The camera orbits the skull’s centre by default. The Auto Depth toggle lets visitors rotate and zoom around an exact surface detail. Narrow layouts place compact settings below a single icon row, preserving the gallery photo height for the model.

### Community records

Species, Map and 3D share a Source facet. Curator (`source=curator`, stored as `collection`) and Community (`source=community`) intersect every other physical filter. Home counts all published records by default. Its selector recomputes distinct taxa and ranks within a source without changing the curated field. Community submissions are excluded from automatic field placement. Species cards mark groups containing contributions and specimen pages explain credit, review, identification and reporting.
