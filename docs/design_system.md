# Design system

**Status:** Combined Phase 3.2 catalog-first and Phase 4 discovery system implemented; owner review pending

**Last reviewed:** 2026-09-10

## 1. Design intent

Skull Collection should feel like a contemporary dark natural-history museum: quiet, exact, spacious, and photographic. It is not gothic, macabre, occult, tactical, or game-like. Bone, specimen labels, archival dividers, and dark exhibition space inform the language without turning it into imitation parchment or a themed prop.

The system must support two simultaneous modes:

- **Display mode:** large imagery, editorial hierarchy, generous negative space.
- **Reference mode:** compact, aligned labels, filters, taxonomy, measurements, and citations.

Components should move between those modes without creating two visual products.

## 2. Principles

1. **Image first, never image only.** Photography leads; names, states, rights, and controls remain available.
2. **Calm hierarchy.** Scale, spacing, and contrast establish order before borders, boxes, or ornament.
3. **Bone is the brightest object.** UI surfaces should not compete with pale transparent specimens.
4. **Archival precision.** Labels, numeric alignment, captions, and dividers feel deliberate and consistent.
5. **Meaning survives presentation.** Color, hover, spatial position, transparency, and motion are supplementary cues.
6. **Honest states.** Draft, uncertain, approximate, not recorded, and not applicable each have explicit text.
7. **Restraint earns delight.** Motion and dramatic scale are concentrated in the gallery, not scattered across controls.

## 3. Color tokens

Initial approved dark-only palette:

| Semantic token | Value | Use |
|---|---:|---|
| `--color-bg` | `#0B0D0C` | Page background and deepest gallery field |
| `--color-surface` | `#141816` | Cards, navigation, filter regions |
| `--color-surface-elevated` | `#1C211E` | Popovers, dialogs, selected layers |
| `--color-text` | `#E8E1D3` | Primary headings/body; “bone” tone |
| `--color-text-muted` | `#A6A299` | Secondary labels and captions |
| `--color-border` | `#343A36` | Fine structural dividers |
| `--color-accent` | `#B79A68` | Brass interaction accent and focus companion |
| `--color-data` | `#71958A` | Verdigris charts, exact/verified data cue |
| `--color-danger` | `#D18A7A` | Errors/destructive warnings |
| `--color-warning` | `#D0AE6A` | Incomplete/approximate warnings |
| `--color-success` | `#79A58A` | Confirmed completion state |

Derived interaction tokens must be tested rather than created through arbitrary opacity:

- primary link and hover;
- focus ring and focus offset;
- selected surface/border;
- disabled foreground/background;
- overlay/scrim;
- exact and approximate map markers; and
- data visualization sequences.

Text and controls must meet WCAG 2.2 AA contrast. Large skull imagery does not excuse weak UI contrast. Avoid pure white and pure black except where a technical image edge requires them.

## 4. Typography

### Families

- **Newsreader:** display headings, specimen titles, editorial introductions, scientific-name emphasis.
- **IBM Plex Sans:** navigation, controls, labels, body copy, tables, measurements, code-like IDs.

Both are self-hosted from pinned Fontsource packages as reviewed licensed WOFF2 assets; runtime font downloads are not allowed. Licence notices live in `licenses/`. Use semantic fallback stacks after the named local face:

```css
--font-display: Newsreader, Iowan Old Style, Palatino Linotype, Georgia, serif;
--font-sans: IBM Plex Sans, Inter, ui-sans-serif, system-ui, sans-serif;
```

### Scale

Use fluid sizes within bounded ranges rather than breakpoint jumps.

| Role | Suggested range | Notes |
|---|---|---|
| Specimen display | `clamp(2.75rem, 7vw, 7rem)` | Short home/taxon statements only |
| Page title | `clamp(2.25rem, 5vw, 4.75rem)` | Editorial display face |
| Section title | `clamp(1.6rem, 3vw, 2.6rem)` | Clear page landmarks |
| Card title | `1.125–1.375rem` | Common name; two-line maximum |
| Body | `1rem–1.125rem` | 1.55–1.7 line height |
| Label | `0.75–0.875rem` | Sans, modest tracking, never tiny |
| Measurement | `1rem–1.25rem` | Tabular numbers and aligned units |

Scientific names use semantic emphasis/appropriate styling, not manual asterisks in data fields. IDs and measurements use tabular numerals. Uppercase is reserved for short archival labels; never uppercase long headings or body text.

## 5. Spacing, width, and grid

Base spacing progression: `4, 8, 12, 16, 24, 32, 48, 64, 96, 128` px. Components use semantic aliases so values can evolve:

- compact control gap: 8–12 px;
- card internal gap: 16–24 px;
- section gap: 64–128 px depending on viewport;
- page gutter: `clamp(1rem, 4vw, 4rem)`;
- readable prose width: 65–72 characters;
- data panel width: approximately 34–46rem;
- wide specimen-display shell: up to approximately 100rem.

Gallery grids use CSS Grid with minimum card widths and no hard-coded item count. Reference tables become definition lists/cards on narrow screens rather than horizontal overflow by default.

Responsive checkpoints are content-derived, with explicit QA at:

- 360 and 390 px phones;
- 768 px tablet portrait;
- 1024–1280 px laptop/tablet landscape; and
- 1440 × approximately 696 normal-browser desktop as the primary wide specimen target, plus 1440 × 900 and wider/taller displays.

## 6. Shape, borders, depth, and texture

- Radii are restrained: 2–4 px for labels/images, 6–10 px for interactive surfaces/dialogs. Avoid pill-shaped containers except compact statuses or removable filter chips.
- Borders are usually 1 px and low contrast; grouping primarily uses spacing.
- Shadows are soft, broad, and nearly black. Avoid floating-card stacks.
- A subtle radial light may sit behind a transparent skull. It must not create a visible halo around poor alpha edges.
- Fine archival rules, index numbers, and specimen labels are allowed when functional.
- Do not use paper textures, blood-red accents, faux damage, heavy grain, or decorative skeleton motifs.

## 7. Photography treatment

- Transparent skull cutouts sit on the dark field with the specimen's own contours preserved.
- Lateral images lead catalog cards and specimen heroes.
- Subject bounds generated by the media compiler support precise centering/cropping of transparent canvas margins. Only the dedicated comparison combines those bounds with recorded maximum length and one shared scale to imply calibrated relative anatomical size.
- Never crop anatomy to fill a card unless the context is explicitly a decorative preview with a separate complete view.
- Image containers preserve room for long rostra, antlers/horns if later present, and separated mandibles.
- The active gallery image is eager/high priority only when above the fold. Other views and related cards lazy-load.
- Gallery presentation uses the validated full-resolution master and its subject-bounds view box for the active image; never enlarge a small responsive derivative until it becomes visibly soft or blocky. Thumbnails may use lightweight responsive variants.
- Zoom and the standalone comparison field use the original validated public
  WebP rather than enlarging a small responsive optimizer variant; retained
  `Photo:`/rights context stays available wherever the image is presented.
- A placeholder is a quiet framed state with view/status text, never a generic broken-image icon.

## 8. Iconography and diagrams

- Use one simple line-icon family or custom SVGs with consistent 1.5–2 px optical stroke.
- Icons never replace unfamiliar labels.
- Measurement methodology uses five mammal views and three SPEC-0004 bird views with registered programmatic SVG dimensions. Preserve anatomical endpoints and canvas geometry; annotated staging PNGs are positional evidence only and generic outline substitutes remain prohibited.
- Taxonomy diagrams prioritize readable hierarchy over decorative branching.
- Map marker differences combine shape/icon, label, and text—not color alone.

## 9. Core components

### Global shell

- **Skip link:** first focusable item, visibly enters above navigation.
- **Site header:** working title, only real primary destinations, one active-page state, and a native responsive mobile menu inside a labelled navigation landmark. Catalog search remains scoped to `/species`; a global-header search is added only if later evidence justifies it.
- **Footer:** a quiet global copyright notice, links only to implemented destinations (including the current privacy/analytics notice), and the owner-approved public email contact.
- **Page intro:** Primary destinations in the site header have no breadcrumb. Compare, Measurements and Preparation share one top inset. Deeper pages use `site-breadcrumb`, an ordered list immediately below the header with Home first, slash separators, a current page, wrapping links and no bottom rule. Align the heading, workflow and trail to the wordmark using the shell gutter once. Keep article text within its reading measure.

### Discovery

- **Home specimen field** fills the width under the header. Vary distance, angle and size. Keep the centre open around a selected skull, dim and push away competing silhouettes, and place the common and scientific names with the direct link below. On selection, moving the pointer across the skull, swiping horizontally or pressing the arrow keys turns the transparent preview. Keep the field visible behind the full 3D inspection stage. Put Pause, Shuffle and catalog entry outside the scene. The resting field has no permanent labels.
- **Home totals and directory** use a single source selector, a divided numeric strip and underlined links. At narrow widths the totals form two rows. The directory pairs a dense icon-led list with one large preview on hover or keyboard focus. Narrow screens put a thumbnail beside each destination. Use one heading per destination and a short description of the action.

- **Catalog search:** full-width labelled combobox with grouped rank/taxon/specimen suggestions, canonical lateral thumbnail, English/scientific/Danish names, result type, live status, selected state, Arrow/Enter/Escape behavior, and touch selection. The suggestions surface is constrained to the available viewport height, remains internally scrollable, and hands wheel/touch scrolling back to the page immediately at its boundaries without queuing document-level smooth-scroll animations. Species mode presents one parent suggestion per matching taxon and progressively discloses non-default exact specimens for multi-specimen taxa; Specimens mode presents matching physical specimens directly. In both Species and Map, transparent skulls sit directly on the suggestion row and inherit its highlight. The field has a neutral border at rest, a lighter border on hover and the brass focus outline only while focused, so it never looks preselected. Exact specimen-ID searches open the relevant Species-mode subsection and return only the requested physical specimen in Specimens mode and the result grid. Fuzzy matching tolerates credible name typos but must not surface unrelated ranks/taxa because they share a common taxonomic suffix, a partial phrase token, or an ID prefix. Grouping happens before presentation limits so valid current records are not hidden by duplicate taxon/specimen rows. The browser-native search cancel control is suppressed when the explicit labelled Clear action is present.
- **Control region:** One sticky toolbar includes the Species catalog title, search, live mode counts and a three-stop card-size range between small and large grid icons. The second row groups class shortcuts, taxonomy, filters, 3D, the photo selector and sorting. Active chips occupy a single scrollable line only when needed. Narrow layouts use native selects and named icon buttons. Keep the toolbar within a quarter of the 390 × 844 viewport even with filters active.
- **Filter panel:** one shared component for the Species catalog, the map and `/3d`. On wide screens a compact native modal drops from the Filters button (34rem wide, clamped inside the viewport, re-placed on scroll and resize) over a light backdrop, so results stay visible. On narrow screens it is a bottom sheet whose footer button (“Show 12 taxa”) returns to the results. A header holds the short title, one ⓘ popover with the matching rules and the missing-value note, the live result count, Reset and close. Each filter is one row: a brass uppercase name with a line icon, then its choices, then a reset that appears only while that row is active. Recorded values are pill checkboxes in a natural order (life stage, preservation scale, then Unknown/Not recorded). Each value counts the skulls that also match every other choice; a value with no match is dashed but still selectable. Length and mass are paired number inputs whose placeholders show the recorded range. Choices apply immediately: the first change in a session pushes one history entry and later ones replace it. The Filters button shows a count badge and an accessible “Filters, n active” name. Escape, ×, a backdrop click or the sheet button close it and return focus.
- **Result mode switch:** segmented radio semantics with “Species” and “Specimens” on wide screens; a labelled native select at narrow widths. It never becomes an ambiguous icon-only control.
- **Sort and direction:** Common name (default), Family groups, scientific name, skull length, and skull mass remain available in both result modes. One adjacent labelled toggle exposes A–Z/Z–A or low–high/high–low and serializes direction. Family groups renders real family sections for taxa or specimens; explicit name/measurement sorts flatten globally. Species numeric sorts identify and display the largest recorded matching specimen used as the taxon's sort key and exact link. Unknown measurements remain last in either direction.
- **Taxonomy drawer/sidebar:** one class → order → family → genus → taxon semantic nested list from canonical nodes. It is a sticky alongside-grid panel on wide screens and a focus-trapped modal drawer on narrow screens. Chevrons expand branches. Selecting a rank filters in place and selecting it again clears that scope. Opening a scoped catalog reveals its branch. The class rows use bird and mammal profiles. Reset collapses branches while preserving filters. Escape, the backdrop and Close return focus to the trigger. A native no-JavaScript `<details>` list preserves complete route access. It is not the Phase 3.3 comprehensive tree or a phylogenetic-timescale claim.
- **Taxon card:** a bounded image leads a compact facts area. The footer pairs length and mass with Compare and any 3D action. The Compare link names the exact specimen on hover and keyboard focus. Each subject frame fits both the available stage width and height while preserving its compiled subject aspect ratio, so wide responsive cards never stretch tall skulls. Show common/scientific/Danish names, specimen count, skull length, and skull mass. Each metric is selected independently from the largest recorded specimen (or largest specimen still matching the active query/filters) and may differ from the curated default lateral image or from the other metric's specimen. Show the source ID in a hover and focus tooltip on each measurement. Do not repeat a separate confidence/uncertainty line when the scientific label already communicates a genus-level `sp.` or family-level "genus undetermined" record. For multi-specimen taxa, the count in the upper-right metadata line is the compact chooser trigger.
- **Specimen card:** use the same photo stage and footer. Pair age with sex and condition with date. Label icons with semantic terms and keep visible labels where space permits. Show the immutable specimen ID, common/scientific/Danish names, skull length, skull mass, age, sex, condition, and date. Keep missing values explicit and use dividers to make the dense facts legible; do not make the card tall merely to enlarge the image or to accommodate long locations.
- **Class entry card:** representative lateral image with visible vertical breathing room, class name, live published taxon/specimen counts, and one complete class-landing link. Subject bounds must never be allowed to touch the top or bottom edge merely to maximize scale.
- **Catalog grid:** Small, Medium (default) and Large fit six, four and three cards per row at 1440 px with taxonomy closed. Track widths respond to available space. At 390 px, Small fits two columns and the other sizes one. Use the same angle across the grid, lateral by default. Offer each canonical view, with a visible fallback label when a photograph is absent. Models use turntables and hide the photo selector. All sizes preserve the complete skull, names, facts and actions. Family groups uses compact headings that filter the grid. Filtered species cards show matched and total counts and recorded ranges.
- **Multi-specimen chooser:** the compact specimen-count action in a multi-specimen taxon card's upper-right metadata line opens a native dialog. A small mouse/tap cue supplements the labelled action. The header identifies the taxon once. Each row links its thumbnail, ID, default marker and six icon-labelled facts to the exact specimen. The catalog’s Compare action and any 3D link sit beside these facts, beneath the image on phones. In this dense surface, missing values use `N/A`, dates use abbreviated month/year when available, and `Excellent` is shortened to `Ex.` so facts remain single-line on narrow screens. It closes with its labelled control or Escape and restores focus.
- **Rank landing:** breadcrumb, rank/title/count intro, separate child-rank links, compact descendant index, and scoped taxon gallery. One template owns class, order, family, and genus; class/order galleries group by family while family/genus landings do not over-segment sparse results.

### Specimen display

- **Gallery:** complete main figure, labelled thumbnails, previous/next, direct selection, focused arrow/Home/End keys, one-finger horizontal swipe, concise interaction hints, view label, and optional-view availability through the actual gallery controls rather than a visitor-facing incomplete-set warning. Gallery swipe and double-tap act only at 100% page scale, so they never hijack a visitor's own page zoom. At the primary 1440 × approximately 696 normal-browser viewport, the gallery shows complete anatomy, controls and adjacent facts on entry; 1440 × 900 remains equally usable.
- **Wide view and fullscreen:** On desktop the gallery toolbar toggles the full content width, bringing back the pinned section links and putting the record and measurements below. Preserve the active image, zoom and 3D frame across layout changes. Where supported, photos have native fullscreen with navigation and zoom controls. Double-click still zooms. The 3D viewer retains its own fullscreen action. Use the rail or previous/next to return to photographs.
- **Gallery optical alignment:** Frame the complete subject from its alpha bounds and leave a slim inset above the lateral view. Preserve original image pixels, calibration and zoom geometry.
- **Responsive view rail:** same vertical extent and image-frame proportion as the main stage, right of the image on desktop and mobile landscape, independently scrollable when the set exceeds its height; below the image in mobile portrait.
- **In-place zoom (2026-11-28, replaces the inspection dialog):** the photograph zooms inside the gallery stage, up to 600%, using the full-resolution master it already shows. Zoom by touch or trackpad pinch, ⌘/Ctrl + scroll, double-click or double-tap at the pointer, the − / + buttons, or +/− keys on the focused stage. Plain scrolling at 100% keeps scrolling the page, and a brief centred note says "Hold ⌘ and scroll to zoom" (Ctrl elsewhere). Once enlarged, drag, one finger, scrolling and arrow keys move the picture, and scrolling past an edge returns to the page. The zoom group (− · percentage · + · Reset) replaces Inspect image between Previous and Next. Reset, 0, Escape, double-click on an enlarged view, and changing view all return to 100%. The cursor shows zoom-in, grab and grabbing. The enlarged picture fills the whole stage beneath the caption.
- **Specimen selector:** Keep the exact ID link beside the specimen name. A native popover lists multiple specimens with their lateral images, summary measurements, biological traits, selected/default status and available 3D links. Preserve scroll position when switching skulls. On smaller screens offer section shortcuts and pin them on tall displays.
- **Taxonomy breadcrumb:** ordered hierarchy with current-page semantics.
- **Status badge:** text-first qualifier/confidence/precision—not a color dot.
- **Measurement panel:** Put primary class-specific measurements under the collection record beside the gallery at desktop widths. Keep additional values in a disclosure, with definitions behind an accessible information button. At smaller widths show the panels after the gallery.
- **Scale comparison:** two lateral skulls share one calibrated maximum-length scale. Display them side by side by default. Overlay centres both bounds on one track and adds a keyboard-operable blend slider. The current specimen stays primary; an adult-human reference is the default comparison. Preserve full morphology, use compiled subject bounds rather than transparent canvas width, flip only in presentation when orientation differs, and label approximate reference values. A selected collection specimen is a semantic exact-record link activated by double-click and keyboard; non-collection references remain non-navigable. A concise selected-record note may appear below the selector; generic scale mechanics are not repeated in public copy.
- **Comparison selector:** search icon and `Compare with…` open a centred searchable combobox/listbox with lateral images, lengths and IDs. Offer default reference-first order, closest length, longest first and shortest first. Keep the current specimen excluded, keyboard navigation, clear empty state, easy return to the adult-human default, focus restoration, and live announcement of selection.
- **Measurement differences:** compact profile-selected table to the right of the skull pair at wide widths and below it when constrained: six mammal rows, nine bird rows, six explicitly mapped bird/mammal rows, or four shared fallback rows. The current specimen is always the comparison numerator. Absolute wording states longer/shorter, wider/narrower, higher/lower, or heavier/lighter; a restrained semantic color is supplementary; ratio uses sensible precision. Cross-class tables state that mapped width/height landmarks differ. Approximation guidance appears only when a displayed result uses an approximate source measurement.
- **Standalone comparison workbench** uses a height-bounded desktop rail, a horizontal card strip on narrow screens and persistent Add skull and Smallest vs largest controls. View menus track their trigger. View chips select layers even under overlays. Keep scale shared, captions upright and editing controls at screen size. The editor sits beside the active view or below narrow fields. Use matching markers, thumbnail headers, class names, sticky measurement labels and equal-width subject columns with bars relative to the row maximum. Keep difference values directional, reversible and explicitly labelled. Grips and full-column highlighting indicate reordering. Preserve positional pair slots on reorder. Use two named difference selectors with a swap button. Expose field actions directly and use a thin non-scaling selection stroke. Measurement names open the shared annotated diagram with a description, on hover or activation. See the [current Compare contract](skull_comparison_page.md#current-redesign-contract).
- **Comparison manipulation:** alpha-derived silhouettes receive pointer drag while keyboard focus remains generous; transparent figure/image wrappers are pointer-transparent so only the alpha path can intercept a pointer. Selection adds a non-color outline and compact layer toolbar; Arrow/Shift+Arrow moves, explicit buttons change stacking/remove, Cmd/Control-modified empty-field drag pans the camera, Ctrl/Command+wheel and the 25–2,000% slider zoom, and `Fit all`/`Reset layout` always recover the composition. Ordinary desktop wheel/trackpad input over the field remains document scrolling rather than field movement; a non-passive native listener suppresses that page scroll during modified zoom. One-finger touch starting on a skull moves it in any direction without page scrolling; a touch starting on empty field space scrolls the page, and two-finger touch navigates the camera. A movable bare 100 mm scale bar grows with field zoom; its display-calibration caveat lives in a collapsed-by-default field guide whose complete text wraps when opened. View labels can be hidden, `Custom` preserves manual positions while centering newly added layers, and outside activation/Escape dismisses transient controls. Field zoom changes every skull together; it never implies altered recorded measurements or calibrated monitor life-size output.
- **Comparison exports:** keep Copy link, a small `Download CSV` disclosure, and a low-priority `More` disclosure in the page heading. The CSV disclosure names long/tidy and wide formats; More offers field PNG with pure black or grid background. Native menus close after an action or outside activation, and the existing live status reports completion or failure. A PNG contains the visible skull composition, optional view labels and scale bar, without selection outlines or editor controls.
- **Collection record:** Separate sex, age and condition with vertical rules and icons above compact provenance rows. Preserve age and condition evidence and link to both guides with information icons. Keep routine confidence under additional data, with identification exceptions next to the name. The location panel pairs the public point on a static regional map with the locality, coordinates and precision. A native link opens the focused map.
- **Skull preparation:** Show three ordered rows with distinct symbols and underlined links to the corresponding guide sections. Show recorded times and concentration with their method. Introduce any public note as Cleaning notes.
- **Preparation condition table:** the starting-condition table may pair each row with a compact square condition thumbnail. Thumbnails have an ordinary image-link fallback, a visible AI-illustration note when generated, brass internal guide links in the “Best place to start” column, and a native quick-preview dialog when JavaScript is available. The dialog is nonessential enhancement; the table text and links remain fully usable without it.
- **Guide dialog:** native modal semantics, labelled close control, left-aligned title/note, single-line desktop title where space permits, scrollable table, mobile row cards, Escape, and focus restoration.
- **Citation list:** stable keys/backlinks, readable metadata, external-link indication.
- **Related taxa:** up to three same-family cards and three deterministic collection-wide cards; current/duplicate taxa excluded and empty groups omitted. With one published taxon the component deliberately renders nothing.

### Map and editorial

- **Measurement reference board:** Mammals and Birds links beside the heading identify the active class with `aria-current`. The heading includes the catalog class icons, a measurement picker and a Definitions link. View shortcuts and individual Photo only controls let visitors inspect the landmarks on the original photograph. The bird board leads with a full-width lateral view above paired dorsal skull and mandible views. The mammal board uses five semantic figures with unannotated transparent WebPs and one shared intrinsic coordinate system per image/SVG pair. Dorsal/ventral lead and compare at equal size; lateral follows at full width; mandible and cropped canine share the next wide row. Canonical presentation viewports crop empty canvas without cropping anatomy or changing registration; figures stack without page overflow at constrained widths.
- **Measurement annotation:** independent keyboard-focusable SVG group with stable diagram/number hooks, two-ended dimension line, shared dashed landmark extensions where anatomically appropriate, numbered badge at the midpoint of each mammal dimension (including widths) or the registered bird position, circular keyboard focus treatment, and a generous painted hit line. Arrowheads scale with the dimension stroke. The shaft begins inside each head to keep the registered tip sharp. Repeated numbers share selected state across views. Every drawing carries the shared `--measurement-outline`, a dark drop-shadow outline of about 1.5 CSS pixels, so pale and brass lines read where they cross bone (owner feedback, 2026-12-04: cranium, rostrum, postorbital and interorbital widths and mandible body height were hard to see); forced-colors mode removes it.
- **Measurement preview/detail** — Hover or keyboard focus shows the name. Touch previews the name on the first tap and opens details on the next tap or activation of the name. A single non-modal panel replaces the tooltip while open. Position it near the activated circle, keeping the complete drawing clear where space permits. Prioritize the dimension and then the badge on constrained screens. Track scroll, resize and visual viewport zoom. Escape and Close restore focus. Distinguish a primary outside tap from a pan, cancellation or multi-touch gesture.
- **Measurement reference table** — Keep all 21 mammal or nine bird definitions and their stable row IDs available in static HTML. Stack the rows on phones. A number opens the shared isolated diagram in a native dialog and keeps the table in place. Offer the same preview from the picker and detail panel. Allow switching among registered views of that measurement, with Previous, Next and horizontal arrow keys for adjacent methods. Closing returns focus to the originating control.

- **Map toolbar** — Keep the title beside catalog search, Places, Filters and the records count. Put class totals, basemap style, uncertainty, fit and the key on a second row. On phones, give search its own line with Filters. Show active facets as removable chips.
- **Map canvas:** viewport-dominant labelled region with class icons, exact/approximate treatment, geodesic uncertainty areas, clusters, zoom, provider attribution, and no horizontal overflow. Map movement is restrained or immediate under reduced motion.
- **Map records** — All results includes matching skulls without a public point. In view follows the map after movement stops. A transparent lateral crop, common, scientific and Danish names, locality, ID, date and recorded length identify each skull. Link the whole row to the specimen and give the adjacent target its own map focus action. Desktop opens the rail by default. On narrow screens the optional horizontal strip shares space with the map and scrolls independently.
- **Map cards** — Use the catalog specimen card with the locality and precision beside the names. Keep the recorded radius or generalization visible, and retain Compare and eligible 3D actions. Keep the card beside the pin where possible and below it on narrow maps. Clusters offer direct links to every skull, individual map focus and a zoom to the group.
- **Map key and markers** — Use identical bird and mammal silhouettes on the map, in the class filters and in the key. An extra outline marks approximate points. Segments around cluster counts show the class mix. Keep count and class breakdown available as text, and keep every cluster keyboard accessible.
- **Article shell:** breadcrumb, title/summary, metadata, table of contents, prose, figures, citations.
- **Callout:** information, caution, or safety state with explicit heading/icon/text.
- **Preparation workflow:** five bounded stage cards with internal method dividers, an explicit `Move on when` label, and a separate basic-route callout. On phones the same cards stack without losing their image, method links or outcome hierarchy.
- **Preparation method disclosure:** native summary plus brass italic H3 or brass H4, explicit open/close text, bordered body and stable deep-link ID. Hash navigation progressively opens the target; without JavaScript the native summary remains the complete control. Shared preliminary steps remain visible while method-dependent instructions stay collapsed by default.
- **Preparation troubleshooting cases:** the maceration troubleshooting block is an outer native disclosure whose body presents only case summaries by default. Each case is a nested native `details` panel, so a reader can open one diagnosis at a time without losing the direct method context or no-JavaScript behavior.
- **Preparation citation card:** the brass inline reference number is a button that opens one small native popover with author, title and external source action. The complete numbered reference list remains below the article for scanning and fallback.
- **Preparation media link/lightbox:** a brass underlined descriptive phrase is an ordinary direct WebP link first. JavaScript progressively enhances it to a native body-level lightbox with an explicit “Close image” control, backdrop dismissal, caption/credit, and focus restoration; the image itself is not required in the prose flow.

## 10. Interaction states

Every component specifies:

- default, hover, focus-visible, active/pressed, selected/current;
- disabled only when the reason is perceivable;
- loading/skeleton only when real latency exists;
- empty and no-results recovery;
- warning/incomplete/approximate;
- validation error with recovery guidance; and
- offline/external-resource failure where relevant.

Do not show false skeletons on statically available content. Avoid disabled navigation to unpublished routes; omit it or label it honestly during development.

## 11. Motion

- Standard transition duration: 150–300 ms.
- Animate opacity and transform when possible; avoid layout-shifting height animations around content.
- Gallery crossfades may clarify view changes but cannot hide selected state.
- Map movement follows direct user intent and offers a reset; deep-link focus should not create repeated animation.
- The Home field alone permits gentle independent drift, automatic scan motion and bounded depth parallax. Keep angular speed steady across the 120° sweep, easing only at the two reversals. Everything that moves by itself shares one clock at 30 frames a second. Pointer responses keep the full rate. Pause stops these effects. They also stop during inspection and outside the viewport. Reduced motion and data saving keep the field still. Do not animate page layout or require motion to find or open a specimen.
- Under `prefers-reduced-motion: reduce`, remove smooth scrolling, large transforms, crossfades, and nonessential transitions.

## 12. Accessibility requirements

- Target WCAG 2.2 AA.
- Preserve semantic headings, landmarks, lists, tables/definition lists, figures, captions, and buttons/links.
- Minimum touch target generally 44 × 44 CSS px; compact exceptions must retain adequate spacing and meet WCAG criteria.
- Focus ring is high contrast and not clipped by overflow.
- Visible labels remain available; placeholders are examples, not labels.
- Dialogs trap and restore focus; popovers/menus close predictably.
- Gallery order, selected view, zoom state, filter counts, result updates, and map precision are exposed to assistive technology without noisy announcements.
- Do not duplicate long alt text and adjacent captions. Describe the image's purpose in context.
- Charts/diagrams include text equivalents and map data includes a complete list.
- Test 200% zoom, browser text resizing, forced colors where practical, reduced motion, keyboard-only use, and screen-reader landmarks.

## 13. Content and voice

The writing voice is calm, precise, factual, and welcoming.

- Prefer common direct words over institutional filler.
- Preparation prose is beginner-first, practical and personal: give the action, useful range, finish test and troubleshooting consequence. Use first person for the owner's experience, identify community practice as such, and remove internal editorial debate or sentences about what the guide does not provide.
- Use “Not recorded,” “Not applicable,” “Approximate location,” and “Identification uncertain” consistently.
- Do not sensationalize death, roadkill, decomposition, or chemicals.
- Distinguish specimen observation from general species fact.
- Italicize scientific genus/species names; do not italicize higher ranks or common names.
- Give units with values and define measurement landmarks.
- Buttons use actions (“Explore species,” “View specimen,” “Clear filters”), not vague “Learn more” repetitions.
- External links and downloads say what opens.
- Use `display` in public copy rather than `exhibit`. Use `Photo:` rather than `Photography by`. Avoid decorative subtitles such as “Six-view study” and formulaic phrases such as “From specimen to exhibit.”
- Brass section kickers remain provisional. Preserve `Mammalia · Carnivora` and `Physical specimen`; reassess the other kickers after the stable release because several repeat or misclassify the heading below them.

## 14. Design tokens in code

Semantic tokens live in the global CSS layer and may be exposed to Tailwind. Component code should prefer names such as `bg-surface`, `text-muted`, and `border-subtle` over raw hex values. Raw palette values belong only in the token definition, tests/visual documentation, or exceptional data visualization calculations.

Token changes are reviewed against all core page families and accessibility states. A new one-off raw value is a signal to revisit the system, not an automatic new token.

## 15. Phase 2 visual-direction and Phase 3 system gates

The representative raccoon-dog vertical slice must demonstrate and receive user approval for:

- dark image field and photography treatment;
- display/sans hierarchy with real self-hosted fonts;
- taxon/specimen naming and confidence treatment;
- gallery desktop/mobile composition and controls;
- measurement panel, calibrated human/collection comparison, dynamic difference table, selector, and measurement-guide direction;
- metadata density/progressive disclosure;
- preparation timeline;
- focus, reduced-motion, empty/missing states; and
- performance with real processed assets.

That gate happens before the design scales to the shell/catalog. Material changes update this document and, when cross-cutting, an ADR.

Initial implementation evidence on 2026-08-13 led to the owner's detailed Phase 2.1 review. The 2026-08-14 refinement added the responsive rail, true-resolution inspector, working touch gestures, measurement-first hierarchy, and record guidance. Phase 2.2 on 2026-08-15 retuned the normal-Chrome gallery, used alpha-bounded full-resolution display, closed inspector/background gesture conflicts and the network-mobile reload defect, introduced the reusable true-to-scale comparison/difference system, and corrected metadata/dialog alignment. Phase 2.3 on 2026-08-17 removed redundant scale copy, made uncertainty copy demonstrably selection/status-driven, restored native page pinch over the ordinary mobile gallery, and added inspection swipe navigation. The owner approved that gate on 2026-08-17.

Phase 3.0 scaled the approved language into the final shell, Home, catalog, shared rank landings, class/taxon/specimen cards, error surface, and class-aware measurement variants. Phase 3.1 replaces fixture-only visual variety with 15 live taxon identities and 18 specimens across Mammalia/Aves; introduces six live Home statistics, family gallery rhythm, vertical image breathing room, the compact systematic tree foundation, and the multi-specimen chooser; and removes the duplicate Home featured section.

The 2026-09-01 Home milestone replaces that earlier entrance with the static-first interactive specimen field and one compact five-card hub. It retains the six canonical statistics, removes outdated Home class/tree/editorial sections, keeps MapLibre and search route-local, and introduces only one narrowly scoped motion exception with reduced-motion, keyboard, touch, forced-color, no-JavaScript, and image-failure coverage.

The combined Phase 3.2/4 checkpoint recasts `/species` as a working visual catalog: compact orientation, persistent discovery controls, grid-first density, multilingual suggestions, URL-backed filters/modes/sorts, active chips, a single responsive taxonomy drawer/list, and explicit empty/recovery states. Manual review covers 1440 × 900, 390 × 844, effective 200% reflow, reduced motion, and forced colors; axe remains separate from forced-color contrast emulation because that combination reports browser color remapping as authored contrast. The comprehensive interactive tree is Phase 3.3 and must follow `interactive_taxonomic_tree.md`. Exact gate evidence is recorded in `project_status.md`; owner product review remains open before later work begins.

## 16. Design anti-patterns

- Generic SaaS dashboard cards and gradients.
- Gothic display fonts, blackletter, horror red, occult decoration, or faux parchment.
- Tiny all-uppercase gray metadata.
- Image carousels without direct view selection or keyboard state.
- Controls that appear only on hover.
- Important facts hidden behind unlabeled icons or tooltips.
- Numerous nested bordered boxes where spacing could express hierarchy.
- Uncalibrated skulls visually overlaid as if dimensions were comparable.
- Animation that delays reading or ignores reduced motion.
- Accessibility overlays in place of correct components.

## Submission form

The `/contribute/submit` form (submission plan section 4.2) applies the system to data entry. Styles live in the route's `submission.css`.

- **Layout.** The compact guide header links to references in separate tabs. A sticky rail shows the draft name, required-answer progress, numbered steps, per-step counts and save status beside one question panel. At 52rem and below, the steps become a four-column grid with short labels. Empty photo slots show muted, labelled example views. All drafts remains available throughout editing and saves pending answers before returning to the list. Back, Next and Review sit under a rule at the end of each step.
- **Questions.** Each question's title uses the display serif at 1.3rem, a step below the step heading, so it stands apart from the sans-serif answers, chips and hints. A hairline closes each question. A follow-up that depends on the answer above it (a description after "Yes", a time after a method, the age evidence after the age) has no line between them; it is indented behind a 2px rule, with a 1.1rem title. Titles are not underlined, which would read as a link, and not brass, which marks actions and the Recommended tier.
- **Tiers.** `Required` (bone outline) and `Recommended` (brass outline) are text tags; optional fields carry none. Colour never carries the tier alone.
- **Controls.** Native inputs only. Radio cards for up to about seven choices, each with a short criterion; checkbox chips for several values; a native `<select>` for countries; decimal inputs with a fixed unit that accept a decimal comma; a cleaning time as a decimal input with a unit menu (days, weeks or months; hours or days for whitening); year, month and day for partial dates, where "Don't know" leaves the date shorter instead of inventing a value. Targets are at least 44 px tall.
- **Animal.** Results show a 48 px square: the lateral photograph of the default specimen for a collection taxon, cropped to the skull's bounding box on the dark well, and the Creative Commons iNaturalist photo for any other animal. The chosen card has its name block (with a 72 px skull for a collection taxon) and Change at the top right; "Not sure of the species?" and its broaden buttons sit on one row under a hairline.
- **Map point.** The picker uses the detailed Standard (OpenFreeMap Liberty) style, not the muted museum style of `/map`, because roads, paths and villages help place a pin. Pin and precision circle are a deeper brass (`#8a6424`) that keeps its contrast on the light map; precision is a native range slider ("How precise is the pin?", the chosen value beside the label, Exact and 100 km at its ends, `aria-valuetext` naming the stop); moving it zooms out until its circle fits, never in, and a restored pin opens with its circle in view.
- **Measurement diagrams.** A mammal or bird measurement with an illustrated method shows a "Where to measure" button at the right of the field: an 8rem (5.5rem on phones) thumbnail of the `/methodology` photograph's registered viewport with only that measurement drawn in brass with the dark measurement outline (line, arrowheads, dashed landmark extensions), from the same registered SVG geometry as the Measurements page. The numbered badges and their leaders appear on the board only. The photograph and the drawing are two stacked SVGs with one viewBox, because a CSS filter on an inner SVG element is not supported everywhere. A landmark line that the Measurements page draws once for two measurements is borrowed when one of them is shown alone (`standaloneExtensions`): condylobasal length shows skull length's anterior line, and the lower cheek tooth row the lower tooth row's posterior line. Pressing it (`aria-expanded`) opens the diagram across the field's width, up to 26rem tall, with the reviewed definition and a link to the Measurements page. Images come through the image optimizer at about twice their drawn size. Skull length, bill length and condylobasal length use the lateral skull; every other measurement the first diagram that draws it.
- **Findings.** A finding sits under its control and is tied to it with `aria-describedby`: "Fix needed" (danger edge) blocks, "Check" (warning edge) needs an acknowledgement on Review, "Tip" (verdigris edge) informs. Findings appear after a field is left or answered, never before, and all of them once Review has been opened. One-click fixes (such as converting centimetres) are buttons inside the finding.
- **Review.** A completeness meter (Incomplete, Basic, Good, Excellent) is a nudge, not a gate. Blocking problems open in an error summary that receives focus and links to each answer (GOV.UK pattern); warnings each need "I've checked this", with an optional note for the curator; per-step summary cards have Edit links. The save button stays disabled, with the reason beside it, until nothing blocks.
- **Photos.** Six view slots with a one-line instruction, a fixed 3:2 dark preview well in which any photo is letterboxed (a tall dorsal photo never stretches the slot), the file name and pixel size, "Passed the checks" or the photo's findings, and Replace or Remove. A photo with a background also gets "Preview cut-out" (a toggle with `aria-pressed`), which shows the checking model's outline on the charcoal stage, labelled as a rough preview; the final cut-out is made after Submit. "Passed the checks" appears only when every check ran in the browser; otherwise a muted note says the photo is checked after Submit, and why. Slots side by side share a CSS subgrid, so they start level however many lines their instructions take. A tray accepts several files at once; each shows a 4rem thumbnail, decoded one at a time at thumbnail size, and waits for a "Use as…" choice. Drag-and-drop is an addition, never the only way.
- **Focus.** Changing step moves focus to the step heading, or to the answer a link pointed at; arriving at Review with problems focuses the error summary.
- **Hosted mode (Gate 5).** When intake is open the last step is "Review and send". In step 7 the email field gets "Send code" behind the Turnstile widget, with a note above saying that it emails a six-digit code to type there and that the answer counts only once the code is confirmed. A bordered box then asks for the six-digit code: a large tabular input with `autocomplete="one-time-code"` and a Confirm button. A confirmed address reads "Confirmed: … Change" and stays remembered for every draft. Review's panel keeps "Send the submission" disabled, with the reason beside it, until the address is confirmed and nothing blocks. A brass progress bar shows the upload. Server findings are buttons that open their answers. Afterwards the panel says "Sent", with the ID and a "Follow its progress" link. "Save a package file instead" stays as a text button. `/contribute/status` uses the same page frame: the ID and status as a display-serif heading, one plain sentence explaining the state, and the curator's message as a brass-edged quotation. When the curator asks for changes, a brass "Revise the submission" button opens the form. It opens the draft the submission was sent from, or rebuilds it from the server's answers, whose photos are then added again. The form shows a brass-edged banner on every step: "Changes requested for SUB-…", the curator's message, and which revision Review will send. Review's panel then reads "Send the changes" and says that unchanged photos are not uploaded again. Below a rule, a quiet "Withdraw this submission" text button opens an inline confirmation. That confirmation names the submission and what withdrawing deletes, and offers Withdraw (focused) and "Keep it", which returns focus to the button. Withdrawal is offered until publishing starts.

## Preparation reference page

The preparation guide uses a five-stage image workflow with real phase/method links, short completion outcomes and an optional-whitening branch. Defleshing methods are numbered (`1.`–`5.`), and maceration troubleshooting is a smaller, indented `1.1.` disclosure beneath Water maceration. It opens four collapsed case rows; the dark-bone and adipocere rows show compact square owner-photo thumbnails in a left gutter outside the case divider lines, with the thumbnail links kept beside (not inside) the native summaries for valid interactive semantics. All case summaries share one minimum row height. The adipocere detail uses smaller muted sans-serif subheadings so its hierarchy stays below the case title and body copy. The sticky desktop rail expands the current chapter. At 60rem and below, the sticky bar keeps the contents drawer, Search guide and Full guide together. Escape, backdrop and Close restore focus. A native disclosure provides the static fallback. Reading position is a navigation cue, not a progress-completion claim.

Keep prose at roughly 75 characters per line. Comparison tables pair brass method links with icons and distinct timing, benefit and caution headers. Each row repeats those labels on phones. Citation previews sit beside their trigger and keep the external source reachable by keyboard. Larger figures preserve complete source framing; cropped workflow previews remain supplementary to text. AI provenance is visibly labelled. Safety/completion callouts stay open; only nonessential detail uses native disclosures. Descriptive case-image links use brass underlines in prose and a square zoom affordance in troubleshooting summaries; Condition illustrations and photographs share one viewport-fitted viewer with caption, a full-size link, a labelled close control and direct image-link fallbacks. Reuse existing neutral/brass tokens, visible focus, reduced-motion anchor behavior and forced-color semantics. Page architecture and content decisions live in [skull_preparation_guide.md](skull_preparation_guide.md).

## Specimen 3D inspection

The approved 3D feature uses a dedicated specimen viewer with a direct `3D` link above eligible galleries. Keep the dark museum palette, specimen identity and direct return to photographs. Model credit/rights and technical statistics live in Model Info rather than a permanent caption. The stage dominates. Settings start closed. Wide layouts use a bounded, independently scrollable right-side drawer over the stage. A compact toolbar exposes an Original texture toggle, camera reset, Auto Depth, expansion, settings, help, and Model Info. Original texture is a pressed toggle with a constant name; off is the default lit Photographic display. Camera settings provides zoom buttons for single-tap input. Fullscreen entry starts with the same drawer closed. Scrolled to, the desktop stage and toolbar fill the screen below the subtitle line (viewport height minus 8.5rem, 24–65rem); instructions are on demand. Group headings are elevated bands with a brass icon and a small uppercase brass title, so they stand apart from the sentence-case settings beneath. Each heading keeps its reset icon visible while closed, and it turns brass while the group differs from its defaults. Wide panels use an accordion with single-row settings: a fixed label column, the control and a fixed value column showing units. Narrow panels use one row of group icon tabs, a caption naming the selected group beside its reset, and that group's controls in two or three columns. Explanations live in ⓘ popovers that open on hover, click, tap or keyboard. A short italic line appears only where a group is bypassed. Double-click a slider or press Delete while focused to restore its default. Reset actions affect their own groups. Named anatomical views are an optional compact menu, not a permanent strip of large controls. Original texture (unlit) bypasses viewer illumination, tone mapping, and effects; UV checker uses the source UV mapping with a temporary numbered colour grid. These direct inspection modes retain other settings for restoration.

Group additional controls under Appearance, Camera, Lighting, Effects, and Display. Rich inspection capability is intentional: include matte/matcap/normal-direction modes, adjustable light direction/intensity/fill/environment/exposure, optional AO/contrast/saturation/sharpening/bloom/vignette, background colour, wireframe, grid/axes, and opt-in rotation. Keep an effect-free photographic reference and independent lighting/effect/camera reset semantics. Controls alter presentation, not the delivered specimen geometry. New effects do not justify silently degrading the source model.

The poster is a static render of the actual scan with the model's default neutral background. Every poster uses the same lateral-oblique turntable view and is frame 0 of the card's turntable sheet. On catalog cards, horizontal pointer movement over the image, a horizontal swipe, or arrow keys on the focused card turn the skull 10° per step. One card width is one turn. Leaving, blur, or Escape restores the poster. A 3px brass bar along the image base shows real download progress and disappears once the sheet is ready. Reduced motion removes its transitions and the indeterminate sweep. The preview is decorative (`aria-hidden`), and the card link keeps its accessible name. Articulated models add a **Skull parts** settings group with the anatomy icon. It holds Show skull and Show mandible checkboxes and a Jaw opening range in degrees from 0 to the declared maximum, which is disabled while the mandible is hidden. Its ⓘ explains the hinge. The group's reset restores both parts and a closed jaw. Reuse it in the dedicated viewer, the gallery entry, and the catalog cards. The Home directory pairs the 3D link with a static preview. Its separate static artwork pairs an orbit cue with a close-up from the actual hare scan. `Load 3D model` states the transfer size and activates downloading. Distinguish download from decoder preparation. Error, unsupported-graphics, context-loss, and no-JavaScript states retain the poster and a specimen-record link when available.

Wheel/trackpad zoom and pointer/touch rotation are primary. Default rotation is upright around the centre of the skull. A visibly pressed Auto Depth control enables a surface pivot and cursor- or pinch-anchored zoom for detail work. Switching modes keeps the current pose. Constrain captured gestures to the activated canvas; native page manipulation remains outside it. Arrow/Shift-arrow/plus/minus/reset alternatives, visible focus, labelled sliders and restrained live announcements are required. Fullscreen has a supported in-page expanded fallback with dialog focus containment, Escape, focus/scroll restoration, and background inertness. Reduced motion disables automatic rotation. Unverified scale never gains numbered real-unit grid claims; a calibrated reference does not imply physical life-size display on the visitor's monitor.

The dedicated 3D catalog and active Species 3D mode share the specimen card layout, with a static render and direct viewer link as the primary action. Available facts and Compare links stay tied to the modeled specimen. Model-only cards show “Specimen record pending” and “Not recorded” values. Both catalogs use the same sticky toolbar layout, density slider, taxonomy drawer, class shortcuts, filters and sort controls. Model search suggests actual scans with posters and opens the viewer by native navigation. The model count occupies the place of the species/specimen switch. Related exhibits reuse the compact cards in rows of up to three. Keep ordinary photograph cards' compact 3D action next to Compare. Visitors can reach the complete model catalog from the header, Home, and the Species 3D result header.

Eligible galleries put a 3D link in the view-count bar and a clearly labelled 3D thumbnail directly after the lateral photograph, so the model is found without scrolling the rail. The heading link opens the dedicated viewer. It is a brass uppercase "Explore in 3D ↗" text link with a cube icon, not a boxed button. It sits to the right of the view count on desktop and phones. The thumbnail turns its poster on hover or a horizontal swipe, like a catalog card. It is a native fragment link that preserves the first click while page scripts load. Selecting it shows the model's turntable on the stage, which turns the same way, on the viewer's own background. A small caption ("3D model · Move across to turn" or "Swipe to turn") sits below the skull on wide stages and above it on narrow ones. A brass "▶ Load 3D model · size" pill sits in the bottom-right corner, clear of the skull, and fills on hover or focus. Clicking anywhere on the turntable, the pill, or Enter loads the inline viewer, which starts at once. A horizontal touch scrub never loads it. Once loaded, returning to the 3D view in the same visit shows the viewer directly. Both surfaces use the full toolbar and settings. On narrow screens show one row of labelled icons at typical phone widths and the fixed-height tabbed settings panel below it. Keep the 3D stage as tall as the photo stage while toggling settings. Fullscreen fallback fills the parent screen, locks background interaction, and restores focus and scroll.

Use a compact heading with the scientific and Danish names beside it where space permits. Apply this consistently to default species and exact specimen exhibits. The Camera group uses a camera icon, perspective/orthographic selection, 1–179° vertical FOV, and independent reset; FOV is disabled in orthographic mode. Preserve material/light/effect choices when changing camera projection. Automatic framing keeps complete bounds visible on phones; intentional close inspection can zoom further.

## Community specimens

A small people icon below a specimen ID identifies a community specimen. Under a species count it means the group includes contributions. The chooser distinguishes the individual skulls. The exhibit names the contributor, explains the limits of review through ⓘ, shows identification confidence and identifier, and offers “Report a problem”. A non-standard photograph carries its own guide link below the stage. Compact identifications keep family names and qualifiers in roman type.

## Contribution reference

The contribution notice uses the form’s live availability check. Show public sending only for an open response, explain saved drafts for paused or restricted intake, and keep a neutral draft message while offline or without JavaScript.

Terms and privacy share the compact reference header and paired heading and text columns. Privacy links directly to submissions, public records, storage, analytics and rights.

Keep the landing page compact. Show public availability next to the contact link and keep the two illustrated guides beside the four-step process. The photo guide groups six silhouettes under Views, each with one setup example. Separate quality topics show common mistakes alongside fixes. A labelled range input compares the original frontal stack with simulated shallow focus and close wide-angle perspective. Show file properties and corrective actions directly. A close crop is fine if the entire specimen is visible. Keep checker scores out of the advice. Check labels mirror the form. The data guide uses the same answer criteria and measurement drawings as the form. Multiple age or condition descriptions may remain open for comparison.

Use a left topic list on desktop and a compact grid on narrow screens. A fragment selects the topic, including aliases for specific checks. Back and Forward restore earlier topics. Printed pages show all topics. Form links open guidance separately to preserve draft context.

## Corrections

Use a native “Suggest a correction” link next to “Report a problem” for every selected skull. The same form opens with the specimen ID, a reason field, direct links to factual sections and a comparison of the published and proposed values. Repeat the comparison at Review and link each edit back to its field. The correction path has no photo upload, ownership claim or replacement credit.

## Skull statistics

Let the charts answer. Do not add sentences that repeat what they show (owner feedback, 2026-12-23). A short note is right only for what a visitor cannot see, such as a young skull compared with adults.

Blue with ♂ is male, pink with ♀ is female, grey is both or unknown, and gold with a diamond or a full-height line is this specimen. Symbols come from `ExhibitIcon`, always beside a text label or legend.

In the graph, every reference skull is a small half-transparent dot and an oval holds about 95 in 100 skulls of each group. The oval tilts with the correlation between length and width. Say so in the caption when that tilt is estimated. Never draw simulated skulls.

The graph shows every region with data, always in the same position, so all specimens of a species share one picture. The regions used by the lanes are solid, filled and marked “nearest”. The others are thin outlines, each with its own dash pattern, and take no fill, average or sex symbol until pointed at. Dots from collections too small for an oval share one “Single skulls” entry. Each legend entry is a toggle, and pointing at one brings its region forward. Clicking an oval or dot hides its region. On touch, the first tap explains the mark and the second hides it. Hiding a region never moves the axes. Leave the legend out when it would hold a single entry.

Each measurement has one lane per group: a bar for the typical range with its limits printed below, the average above its tick, and “Larger than” as a percentage on the right. Mark an estimated percentage with ≈. Say when a sample is small. Keep four measurements open and fold the rest.

Tooltips open at once, follow the nearest dot, work on tap, and close on Escape, scroll or a tap elsewhere. They only repeat facts that are printed or in the table.

On `/statistics`, the photographs are the data points. They fly between the four questions, so a visitor can follow one skull, and stand still when reduced motion is requested. The bell curve shows the spread of the species, and gold marks a skull outside its typical range. Small gold ticks or points mark the exact position. In the true size and shape pictures the name and value stand below each skull. In the two pictures with an axis the axis gives the value, so only the name is shown, and unusual skulls also show theirs. Phones drop those names to keep the photographs large enough to recognise, and a tap names a skull. Pointing at a skull marks its table row and the other way round. Phones show one measurement at a time.

Each table cell repeats the specimen page's bars in small, on its own scale in millimetres: blue for typical males above pink for typical females, grey where a source does not separate the sexes, and this skull across them. Both sexes are always drawn, so no mark hides behind another. The age steps of a young skull share the bar of their sex. The symbol beside the percentage says which skulls it counts. Give every graph a title on each axis. A column whose name does not explain itself takes an ⓘ, and the measurement names show what they span when pointed at. State a relative weight in words with its reference, such as “43% heavier, birds usually 2.8 g”.

The reference table stays folded. It groups by measurement, keeps the sexes of one sample together, and draws each range on a shared axis.
