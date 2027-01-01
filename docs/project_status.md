# Project status

**Snapshot date:** 2027-01-01

**Next action:** Move the lower end of mandible height to the tip of the angular process ([plan](plans/skull-statistics.md#mandible-height)). The new definition, diagram and form guide come first, then the owner measures the 14 mammal jaws again.

**Current phase:** [v1.3.0](https://github.com/Rasmus-allesoee/skull_website/releases/tag/v1.3.0) is live with public sending. The owner approved Gate 9 integration and production publisher sync.

**Branches:** Home merged in #65 at `890e9fb`. Gate 9 merged in #66 at `0f181fe`. The guide redesign is on `agent/preparation-guide-redesign` from that merge.

**Deferred follow-ups:**

- Load a fixed gallery variant until zoom to address mobile LCP above 5 s. Triage 32 dependency alerts separately (section 0.63 originally recorded 20). Public input reaches Zod 4.6.7 and decoded images, with fixed model sources on Linux. Windows shell and untrusted model-loading advisories are outside this upload path.
- Measure the photo checker on a real phone (15 s per photo) and collect real-phone GPU evidence for the 3D viewer (3D plan section 17.13).
- Keep the documentation restructure queued until all submission gates are complete.

## 0.107 Cut-out worker on current packages (2027-01-01, committed)

The Python packages behind the automatic cut-outs moved together to current versions: PyTorch 2.16.0, torchvision 0.29.2, transformers 5.27.1, NumPy 2.6.0, timm 1.0.32, kornia 0.9.2 and ONNX Runtime 1.32.0 ([ADR 0018 amendment](decisions/0018-automatic-cutouts-python-worker.md#amendment-packages-after-the-intel-mac-2027-01-01)). The Intel Mac had held them back. The tool now needs Python 3.12–3.14 and, on a Mac, Apple silicon. Of 28 security notices one remains, for a part of Pillow that nothing here calls and that has no fixed release. This replaces Dependabot's pull requests #54 and #68.

The cut-outs are the same: no pixel differs by more than 1 of 255 and no outline changes, on six photos with BiRefNet Dynamic and 28 with lite. Scores and verdicts are equal too. `pnpm submissions:cutout-setup` created the environment on the new Mac, so package-mode cut-outs work here again.

**Large photos no longer freeze the runner.** The private review repository runs this tool on a Linux runner with 8 GB for every contributor photo that needs a cut-out. Its first large photo froze it, which would have left a contributor's submission stuck. The models now run one at a time and work in pieces, with the same cut-outs ([ADR 0018](decisions/0018-automatic-cutouts-python-worker.md#both-models-in-8-gb)). Three photos in one job passed there, including the largest possible pass, at about 4–5 minutes each. The peak was 6.9 GB, so test later changes on that runner too.

**A reflection could be published by mistake.** When BiRefNet Dynamic's outline already matched the skull, lite's outline was not trimmed. A reflection that only lite had kept then counted as a disagreement, and the rough edge brought it back. Both outlines are now always trimmed. None of the 28 benchmark photos changes its verdict.

`pnpm check` passed with all 690 unit tests. The browser suite runs on GitHub before the merge.

## 0.106 Third Dependabot batch (2027-01-01, committed)

`agent/dependabot-batch-3` combines #71 (17 minor and patch updates, among them Next.js 16.5.3, MapLibre 6.23.1 and Wrangler 4.177.0), #72 and #73 (both fonts, major), #74 (`@vercel/blob` 3.0.1, major) and #75 (Nodemailer 11.4.1, major). Each branch is merged as it is, and the lockfile is regenerated once.

- **Installs.** #71 failed because only one exact version of `workerd` was allowed to run its install script, and Wrangler brings a new one almost every time. Installs, builds, tests and a dry run of the model upload work without any install script, so none may run now.
- **Security.** `pnpm audit --prod` reports no known vulnerability. Before, the website's packages included flagged versions of `cross-spawn`, `zod` and `js-yaml`. `ws` inside Wrangler's local simulator had two new notices on the day, so an override in `pnpm-workspace.yaml` moves it to 8.23.4. Remove the override once Wrangler brings that version itself.
- **Majors.** Nodemailer 11 changes named services and connection URLs, and the site uses neither. `@vercel/blob` 3 needs Node 22 and drops most of its own dependencies. No real email or upload to the private store was sent.
- **Tests.** jsdom 31.3 has media queries, so the Home test supplies an `IntersectionObserver`. Chromium 161 accepts only small touch IDs, so four touch journeys use 1 and 2.
- **Left out.** #54 and #68 update the Python cut-out worker, which section 0.107 replaces.

Formatting, lint, types, content, model and media validation, the invalid fixtures and all 688 unit tests passed. The full Chromium suite passed: 151 journeys, with one skipped, the four touch journeys after their IDs were corrected. Twelve pages and the 3D viewer were compared with the previous build in Chrome. At most 0.11% of pixels differed on a page and none in the viewer. Fonts add about 10 KB per page. Safari, Firefox and a physical phone were not run.

## 0.105 Northern gannet in 3D (2027-01-01, committed)

The owner's scan of `SPEC-0011` is the first bird in 3D. It has a separate cranium and mandible, and the jaw opens to 45° about the quadrate joints ([ADR 0015](decisions/0015-articulated-mandible.md#bird-amendment-2027-01-01), [plan section 17.16](plans/3d-specimen-viewer.md)). The specimen page, both catalogs, the full viewer and Home show it, and `/3d` gained its Aves button. Its file is on the public host, where all eight model files were verified after the upload, so the next site deployment shows it.

The local preview can now open published scans beside drafts. Its security policy used to block the public host they load from.

Formatting, lint, types, content, model and media validation, the invalid fixtures and all 688 unit tests passed. The full Chromium suite ran against a reference build with the gannet marked as published: 150 passed, one was skipped, and the jaw journey failed because it still expected the hint's old wording. It passed on a new build after the wording was settled. The specimen page, both catalogs, the viewer and Home were opened in Chrome at desktop width, and the viewer and `/3d` at an emulated 390 px. Safari, Firefox and a physical phone were not run.

## 0.104 A lighter Home (2026-12-28, committed)

The owner's Mac used 70–100% of a core in WindowServer while Home was open, and dropped when the field was paused. The cause was the number of screen updates, not the effects. The field now moves on one clock at 30 updates a second, its filters run once per view, and it makes no repaints while no pointer is near. [ADR 0014](decisions/0014-turntable-model-card-previews.md#home-amendment-2026-12-28) has the measurements: WindowServer 62% before, 42% after and 17% paused, with the graphics process halved. At 20 updates a second it would drop about 10 points further. The owner kept 30.

The turning scans were rendered again from the packaged meshes as four AVIF sheets each. Home had really downloaded about 8 MB of them within 40 seconds (6 MB on a phone), because the second half followed after 20 seconds. It now loads 1.5 MB at first and 2.9 MB within 40 seconds (1.1 and 2.2 MB on a phone). Scan renders with a content hash in their address are now cached for a year.

A picture of the field with its own filters differs from the stylesheet's version by 0.24 of 255 on average. With motion off, the field is the same as before to within 2 of 255.

Formatting, lint, types, content and media validation, the invalid fixtures and all 684 unit tests passed. The full Chromium suite passed: 151 passed and one was skipped. The filter handover was then simplified, and the Home and release journeys passed again on that version. The path for browsers without a canvas filter was tried in Chrome with the filter removed. Safari, Firefox and a physical phone were not run.

## 0.103 Reference landmarks and a cleaner photo (2026-12-28, committed)

The figures of the five papers with a mandible height show three different end points. Only the beech marten paper matches ours, so the other four values were removed and `/statistics` now compares six measurements. The oystercatcher's interorbital width was removed too, because two photographed skulls show that the paper did not measure the narrowest point. The doubts about `SPEC-0005` and `SPEC-0019` are settled in favour of the records.

The lateral photograph of `SPEC-0001` lost its 126 loose specks and was published again. Its outline now ends at the jaw, so the skull stands on its shelf in True size and its scale in Compare is about 1% more accurate.

A review of the branch before merging fixed two rare cases on `/statistics`: a skull without a recorded length, and a slip such as 14,900 mm under “Add your own skull”.

Formatting, lint, types, content and media validation, the invalid fixtures and all 676 unit tests passed. The live and reference collections were built in separate worktrees. The full Chromium suite then passed: 151 passed and one was skipped. Two journeys needed a second run: the gallery one had the old outline of `SPEC-0001` written into it, and the map styles one timed out while other groups ran and passed alone. A crawl of the 95 pages found no broken link, and 15 of them opened without a console error. Firefox, WebKit and a physical phone were not run.

Two older costs remain. Home downloads about 4 MB of turning-scan images after loading (3 MB on a phone), and the specimen gallery loads its full photograph before any zoom.

## 0.102 Clearer statistics table and graph (2026-12-26, committed)

The owner found the table's blue and pink dots hard to read, because a skull's own sex always hid behind its diamond. Each cell now draws the specimen page's bars in small: typical males, typical females, or one grey bar where a source does not separate them, with the skull across. A symbol beside the percentage says which skulls it counts. The weight graph has a title on each axis. “Weight for its length” names the class and the usual weight, and ⓘ notes explain the calculated columns. Pointing at a measurement name shows what it spans.

A skull inside the typical range of one possible sex is no longer called unusual. This changes one published value, the postorbital width of `SPEC-0008`.

Formatting, lint, types, content and media validation, the invalid fixtures and all 675 unit tests passed. The reference build passed, followed by six statistics journeys and 16 Home and release journeys in Chromium. Reviewed at 1440, 1100, 1030, 820 and an emulated 375 px. The other browser suites, Firefox, WebKit and a physical phone were not run.

## 0.101 Collection statistics page (2026-12-25, committed)

`/statistics` is in the main navigation, the footer, Home and the sitemap. One picture shows every skull and answers four questions: how unusual it is for its species, its true size, its weight for its length, and its shape. The same photographs move between the questions. A table lists all seven measurements at once. Search, class and the shared skull filters apply to both. Visitors can add their own measurements, which stay in the page. [ADR 0023](decisions/0023-collection-statistics-page.md) records the decisions.

The beech marten `SPEC-0008` is now compared with mainland Greek skulls for cranium width, because island samples come after the mainland. The size graph on specimen pages stays beside the bars down to 768 px.

Formatting, lint, types, content and media validation, the invalid fixtures and all 671 unit tests passed. The reference build passed, followed by the full Chromium suite: 151 passed and one was skipped. One 3D viewer journey timed out while three groups ran at once and passed alone. The first photographs weigh 256 KiB, and pointing at a skull redraws the page in about 16 ms on the owner's Mac. Reviewed at 1440, 1024, 965, 820 and an emulated 375 px. Firefox, WebKit and a physical phone were not run.

## 0.100 Every region in the size graph (2026-12-24, committed)

The length and width graph now draws every region with data and highlights the nearest. The other regions are thin outlines with their own dash patterns. A legend entry or a click on an oval or dot switches a region off, without moving the axes. On touch, the first tap explains an oval and the second hides its region.

Formatting, lint, types, content and media validation and the invalid fixtures passed. All 630 unit tests passed. An earlier run timed out in two unrelated tests while pages were being loaded on the same machine, and both passed alone and in the full rerun. The reference build passed, followed by three statistics journeys, one of them by touch, and 19 specimen page and release journeys in Chromium. Reviewed the fox, beech marten, weasel, raccoon dog and badger graphs at desktop width and the fox at an emulated 375 px phone. The other browser suites and a physical phone were not run.

## 0.99 Fox, raccoon dog and cat references (2026-12-24, committed)

The owner's two papers add 739 Czech red foxes by sex and age, and 65 Finnish and 104 Japanese raccoon dogs. An open study adds braincase widths of 37 cats by sex. The database now holds 288 reference groups from 24 sources. The typed fox values reproduce the printed coefficients of variation, and their t-values agree with the printed ones wherever the table is free of its one misprint.

Denmark and southern Sweden now form one area, so a Danish fox is still compared with Swedish foxes first. Separate sexes are shown beside adults that a source combines.

Formatting, lint, types, content and media validation, the invalid fixtures and all 626 unit tests passed. The reference build passed, followed by both statistics journeys and 19 specimen page and release journeys in Chromium. Reviewed the fox, raccoon dog and cat panels at desktop width and one raccoon dog at an emulated 375 px phone. The other browser suites and a physical phone were not run.

## 0.98 Skull statistics after owner review (2026-12-23, committed)

The graph now draws every known reference skull as a dot inside a tilted oval, and tooltips open at once. Each bar prints its average, typical range and the percentage of reference skulls that are smaller. The sentences and verdicts are gone, ♂ and ♀ symbols mark the sexes, and the reference table can be filtered, grouped and sorted. The section's ⓘ note uses the text font.

Three papers from the owner add 303 single harbour seal skulls, seven badger measurements by sex and the first oystercatcher sample. The seal rows reproduce every printed group size, average and deviation. The owner's corrected `SPEC-0008` measurements agree with its photographs.

Formatting, lint, types, content, media and model validation, and the invalid fixtures passed, as did all 623 unit tests. The reference build passed, followed by both statistics journeys and 19 specimen page and release journeys in Chromium. Later changes to the rounding of printed limits and to two age notes reran only the statistics unit tests, lint and types. Reviewed at desktop width and an emulated 375 px phone, where a simulated tap opened and closed a tooltip. The other browser suites and a physical phone were not run.

## 0.97 Skull statistics (2026-12-23, committed)

Each specimen page compares its skull with published measurements of the species. The reference database holds 18 sources and covers all ten mammal species with typical ranges, plus single skulls for three birds. The oystercatcher has no source, and skulls identified only to genus are not compared.

The build validates each source and rejects standard errors entered as deviations, implausible means and misread counts. All 525 values typed from text sources were found again in those texts. Scanned tables were read as page images. Reviewed the panel in Chromium at desktop width and an emulated 375 px phone.

Formatting, lint, types, content and media validation and five invalid fixtures passed. The 620 unit tests passed, one of them after moving its accessibility scan to a smaller panel because it timed out under load. The reference build passed, followed by the two new statistics journeys and 19 specimen page and release journeys in Chromium. A physical phone was not tested.

## 0.96 Preview dialog selector (2026-12-20, committed)

PR #67 found two gallery checks that detected the retired inspection dialog selector on a related specimen chooser. Renamed the shared preview class. Confirmed no application references to the retired selector remain. Formatting and four catalog card tests passed.

## 0.95 Specimen chooser alignment (2026-12-20, committed)

Centre icon labels and values together in the chooser. Chromium measured zero vertical centre offset for all twelve pairs in the two European badger rows at 1440 × 665. CSS formatting passed.

## 0.94 Measurement diagrams and in-place previews (2026-12-20, committed)

Centred all 24 mammal badges on the reviewed dimensions, including widths. Retained the original bird placements, drawing coordinates and definitions. The selected badge has a circular keyboard focus indicator. The nearby definition panel follows scroll and zoom. Each figure offers Photo only. Table numbers and Find a measurement open the shared annotated drawing without moving the page. Visitors can switch between registered views or step through the definitions.

`pnpm check` passed with 602 tests and five invalid fixtures. The 141-page reference build passed eight Measurements journeys plus shared layout, Compare and the submission diagram in Chromium. Verified the midpoint of every mammal badge, the placement of the nasal length panel, unchanged table position on desktop and phone, keyboard restoration, axe, zoom, touch, reduced motion, forced colors and static access. The submission check ran after regenerating the frozen data for the existing reference build. Phone checks used emulation. The 143-page full build passed.

## 0.93 Preparation images and specimen chooser (2026-12-20, committed)

Condition illustrations and photographs share one viewport-fitted viewer with a full-size link. The species chooser reuses the card actions beside each specimen, including 3D where available. Checked both dialogs in Chromium at 1440 × 665 and 375 × 780. The reference build, changed-file ESLint, 15 guide and card unit tests and 12 Chromium journeys covering the reader and chooser passed.

## 0.92 Preparation guide redesign (2026-12-20, committed)

The illustrated selector opens one step at a time. Full guide keeps the continuous reading option. The sticky desktop index becomes a contents drawer on phones. Local search reaches passages inside closed methods and cases. Comparison rows link to procedures, each defleshing method links to its trimming directions, and sources appear beside the citation. The reviewed MDX, 22 sources and 18 assets are unchanged.

`pnpm check` passed with 602 tests and five invalid fixtures. Four optional frontal views remain absent. The 141-page reference build passed 12 targeted Chromium tests across Preparation, the specimen link and shared layout. These covered axe, touch and keyboard use, history, nested search, source previews, image failures, reduced motion, forced colors and static access. The mobile menu now includes the visible step in its accessible name after the first axe check flagged it. The 143-page full build passed. Reviewed desktop and emulated phone layouts down to 320 px. A physical phone was not tested.

## 0.91 Submission reliability review (2026-12-19, committed)

Retry a missing receipt once with the same submission token and refuse a different payload for an already stored revision. Check photo metadata concurrently, batch status reads and queue approved publications so a burst of approvals does not replace waiting work. The production sync dry run changes only the private publisher workflow.

The full local check passed with 590 tests and five invalid fixtures. All 14 submission browser journeys passed. Chromium recovered a deliberately lost correction receipt under the same submission ID. The hosted submission journey covered upload, revision and withdrawal.

## 0.90 Home rotation smoothness (2026-12-19, committed)

Rendered both halves of each scan's 120° sweep at half-degree intervals. Home draws on every animation frame and eases only near the endpoints. The opposite sheet loads on the return trip. Focused rotation uses the existing 72-view sheet.

All seven canvases drew on 181 of 181 Chromium animation frames over three seconds, up from 91 of 182. Checked each adjacent pair of rendered poses for movement. Both builds, media validation, changed-file ESLint, 44 focused unit tests and all 13 Home Chromium journeys passed. Physical phone performance remains unmeasured.

PR #65 exposed stale Home link labels in the Compare and model catalog journeys. Both now exercise the redesigned directory, including the 3D preview on hover. Both passed against the reference build (committed).

## 0.89 Home field and directory feedback (2026-12-19, committed)

Re-rendered all seven model previews as transparent 72-frame sheets. Resting scans sweep through 120° at about the original turn speed. Selecting a scan opens the full turntable for pointer, horizontal swipe and keyboard controls. The Species preview uses the catalog itself. Measurements pairs the published mammal and bird diagrams. Contribute shows the photograph, document and submit-for-review steps. The 3D models entry uses the catalog cube icon.

Media validation, changed-file ESLint, 44 focused unit tests and the 122-page reference build passed. Twelve Home Chromium tests passed on the first run. The accessibility test passed on its own after an initial timeout. Verified automatic scan motion, mouse rotation and an emulated 390 px touchscreen swipe in Chromium. Checked the three new directory previews at desktop size.

## 0.88 Home redesign (2026-12-18, committed)

Replaced the sidebar and ten fixed slots with an edge-to-edge scene, 16 desktop and nine narrow positions, pause, shuffle and in-place inspection. The cycle reaches every curated subject without the previous 30-record ceiling. Keep the two independent scans separate from physical records. Load 3D opens a transparent same-origin document on demand. The directory includes Contribute. Source selection updates eight totals and the associated links.

`pnpm check` passed (591 tests and five invalid fixtures). Four optional frontal views remain absent. The 122-page reference build passed all 13 Home Chromium journeys, including axe, source changes, reduced motion, keyboard, simulated touch, failed images and static links without JavaScript. The 123-page full build passed. Confirmed all seven inspection documents return 200 with SAMEORIGIN and noindex, stay out of the sitemap and keep mesh URLs out of the initial Home HTML. Checked the full red fox scan loading, drag rotation and Escape in Chromium. Reviewed desktop, focus, 390 px and 320 px layouts. Physical phone GPU performance remains unmeasured.

## 0.87 Home scan previews (2026-12-18, committed)

On `agent/home-specimen-field` from #64, captured seven transparent stills and 280 half-degree frames from verified local packages. Existing declaration values matched the originals after excluding the optional field. Content compilation and 29 model tests passed. No model or photograph was uploaded. Gate 9 remains separate on `codex/gate9-corrections`.

## 0.86 Gate 9 corrections and re-identification (2026-12-18, committed)

Implemented factual proposals through the shared form and review path. The original source, rights, credits and media stay attached to the specimen. Reject stale or unchanged edits, protect generalized points and preserve legacy facts. A former overview redirects to one destination, or lists the moved skulls when split. Test-only reference sources preserve the original baseline after edits.

`pnpm check` passed (589 tests and five invalid fixtures). Added a further protected-pin test and reran all five correction tests, lint and TypeScript. Production and reference builds passed. The hosted Chromium correction journey passed with accessibility checks, saved draft, email confirmation and no photo upload. In an isolated production build a synthetic move returned HTTP 308 directly to the new overview, specimen, 3D and embed URLs, each returning 200. An unrelated pair returned 404. No real specimen or production workflow was changed.

## 0.85 Gate 9 stable specimen URLs (2026-12-18, committed)

Amended ADR 0005. The compiler validates former associations and correction IDs. The specimen and 3D routes cover former names and archived taxa. Publication recognizes a correction only when its ID ships. Checked content compilation, catalog routes and hosted publication.

## 0.84 Gate 8 released (2026-12-18)

PR #64 merged at `355c7ef`. Production pause, capacity and resume worked. Verified live public sending, mobile entry and guide routes. Main CI passed with 142 browser tests and one preview-only skip. Published v1.3.0 on the verified merge.

## 0.83 Gate 8 launch preparation (2026-12-18, committed)

Added [six operating procedures](plans/specimen-submission-operations.md), a live availability notice and the revised privacy disclosure. The account-specific mail limitation is recorded in the runbook. Local `pnpm check` passed (581 tests and five invalid fixtures). Both production and reference builds passed (116 and 115 pages). Four optional frontal views are missing as before. Production preflight confirmed owner access, hidden verification codes, the ten-endpoint firewall rule and four successful Maintenance runs. Workflow sync dry run changed only Maintenance and Review.

Release order: green PR checks, normal merge, sync private workflows, verify maintenance and public availability on deployed main, then tag the verified merge. Preserve owner-only access until the launch switch. Record the resulting merge and release in the next checkpoint.

## 0.82 Gate 8 intake controls (2026-12-18, committed)

Revisited all four beta risks. Added single-use code limits, upload reservations, shorter presigns, fail-closed pause checks, maintenance key rotation and the owner-selected 90-day revision timeout. All 44 server tests and TypeScript passed, including competing attempts and concurrent revision protection. Production remains owner-only at this checkpoint.

## 0.81 Gate 7 complete — final review and handoff (2026-12-18)

Owner review completed. Restored numbered checkpoints and a single next action at the top. The final review covered source filters, community credits, scientific name rendering, guide links and the owner-only intake boundary. Production settings are unchanged.

## 0.80 Gate 7 final photo guide review (2026-12-18)

`4dbcd69` · Overhead mandible examples compare matte paper with reflective glass and tools. Framing accepts close crops of a complete outline. Files shows keep, convert and replace examples by format and dimensions. Reduced repeated role labels across the guides and form. The 136 focused tests, changed-file lint and validation of all 21 teaching images passed. The full build generated 116 pages. Chromium checked five revised guide sections at 320, 390 and 1,280 px.

## 0.79 Gate 7 submission redesign (2026-12-18)

`2070920` · Start opens identification directly for a first draft. Existing drafts still go to the list. The editor uses the shared guide header, a progress rail, a labelled mobile grid and example views from SPEC-0003. All drafts saves before leaving the editor. Public sending stays closed.

`pnpm build:e2e` and 12 Chromium submission journeys passed, including the local hosted flow, keyboard-only package, mobile accessibility and draft restoration. The guide opened all 15 topic and angle links at 320, 390 and 1,280 px, with both sliders keyboard-tested. Nine direct links also passed without scripting. The privacy layout preserves the 16 original paragraphs. Following visual review, the larger form placeholders use photographs and the mobile introduction is shorter. `pnpm check` passed through type checking. Two of 575 unit tests exceeded five seconds while the build ran. Both affected suites and the guide passed on one worker at the same timeout (44 tests), and `pnpm test:fixtures` passed all five cases. The full collection build generated 116 pages with four existing optional frontal warnings. On that build Chromium verified first and returning visits, immediate draft switching, six loaded example photographs, the privacy disclosure and all eight steps at 320, 390, 840 and 1,280 px without horizontal overflow.

## 0.78 Gate 7 separate camera angles and photo quality (2026-12-18)

`8213477` · This revision introduced six individual angles and separate quality topics with 22 teaching images and the published SPEC-0003 frontal stack. The colour and subject-size checks now link directly to the applicable fixes. Guide and registry tests passed (136), and media validation verified all 22 examples.

## 0.77 Gate 7 privacy layout and future animal groups (2026-12-18)

`1e432f6` · Privacy follows the terms layout with section shortcuts. The maintained plan records future animal groups while current intake stays limited to mammals and birds.

## 0.76 Gate 7 guides, terms and privacy (2026-12-17)

`c2aa945` · `/contribute`, photo and data guides, terms and privacy. The initial photo guide paired twelve labelled ImageGen examples based on SPEC-0003 with real silhouettes, a swipe comparison and links from the form. The data guide reuses shared criteria and class-specific measurement figures. The terms preserve acceptance ID `contributor-terms-v1` and rights value `contributor_licence_v1`. Production settings are unchanged.

`pnpm check` passed (574 tests in 77 files, five invalid fixtures, 12 metadata-free guide illustrations). `pnpm build:e2e` generated 115 pages and 11 focused Chromium tests passed, including form, filtering, accessibility and sitemap coverage. Playwright also verified both source URLs on Species, Map and 3D and all three Home settings on that reference build. The frozen collection has no community records, so component tests simulate them. The final `pnpm build` generated 116 pages with four existing optional frontal-view warnings. Against that build, Chromium exercised all 18 guide topics at 1,280, 390 and 320 px with no horizontal overflow, failed responses or page errors, tested the swipe slider by keyboard, and checked seven direct fragments and a disclosure with scripting off at 375 px. These are browser checks, not physical phone timings.

## 0.75 Gate 7 community specimens and source filters (2026-12-17)

`61863bf` · Community marks and exhibit provenance, report link, view-specific quality note, shared source filter, source totals and compact scientific names. TypeScript and 103 focused tests across 20 files passed. The owner selected ImageGen examples based on a collection skull. The Home field capacity change waits for the redesign.

## 0.74 Gate 6: photo delivery without runtime transformations (complete 2026-12-17)

Merged into `main` as #62 (`d7fd16f`) on 2026-12-17 after CI passed; originally on `agent/gate6-media-delivery`, built from the redesigns, which merged as #61 ([ADR 0021](decisions/0021-specimen-photos-on-a-free-static-host.md), architecture section 12.0, plan Gate 6).

- **Built:** a master plus WebP variants 320, 480, 640, 800, 1,024 and 1,600 px wide (quality 85) per photo, in folders named after the master's SHA-256 and the variant settings. `content/media-files/` records replace image files in the build. A custom `next/image` loader serves them, with build-time variants under `/_img/` for the site's own images. `pnpm media:publish` and `media:verify`. Ingest and the review repository's publish workflow route photos to the host, and Compare loads photos with CORS.
- **Services (owner's approval):** private archive repository `Rasmus-allesoee/skull-collection-media` and static-assets-only Worker `skull-collection-media` on the free Cloudflare account.
- **Migration:** all 116 photos (812 files) published, deployed as version `f33b6a7b-1c6d-4656-b7ff-c22d002f84ba`, and verified byte for byte with type, CORS, immutable caching and real 404s.
- **Checks:** formatting, lint, `validate:media`, the fixtures, TypeScript and the unit tests passed. An earlier production build with the first variant ladder showed every image loading, no `/_next/image` request and no CSP error on all page types. Compare's PNG export worked.
- **Bytes, first ladder (2026-12-16):** WebP quality 90 at 320/640/960/1,600 gave 524 → 523 KiB of images on a specimen page, 303 → 574 KiB on the Species catalog and 226 → 434 KiB on Home, against the redesign preview's AVIF. The finer ladder at quality 85 replaced it (SSIM 0.977 against AVIF's 0.974 at 640 px).
- **Re-measured on #62's preview (2026-12-17), against production at `04973ad` (Vercel's AVIF), in the browser pane:**

  | Page | Desktop 1440 × 900, DPR 2 | Mobile 375 × 812, DPR 2, above the fold |
  | --- | --- | --- |
  | Species catalog | 303 → 493 KiB | 11 → 34 KiB |
  | Home | 338 → 448 KiB | 47 → 59 KiB |
  | Specimen page (SPEC-0001) | 517 → 907 KiB, of which the fix below removes a 359 KiB duplicate (the lab check measured 501 → 524 KiB on mobile after it) | 359 KiB on both (the gallery's master) |
  | Compare | 461 → 473 KiB | — |

  - Both versions pick the same widths, so what remains is WebP against AVIF (a 1,024 px card is about 30 KiB against 18 KiB), the cost ADR 0021 accepted. The plan's mobile budget (above-the-fold images ≤ 250 KB) holds on Species and Home.
  - **Fixed:** the specimen page downloaded its lateral master twice (359 KiB each). The gallery loads it plainly, and the scale comparison loaded it with `crossOrigin="anonymous"`, which a browser cannot serve from the plain download. On production both were same-origin and shared one request. Nothing reads the scale comparison's pixels, so the attribute is gone, and the exhibit browser test now fails on any photo requested twice (it failed on the old build and passes on the new one).
- **Lab check under Lighthouse's mobile settings (2026-12-17):** PageSpeed Insights' shared quota was exhausted and Lighthouse itself would need a download, so Playwright's Chromium ran each page three times at 412 × 823, DPR 1.75, 150 ms latency, 1.6 Mbps and a 4× slower CPU, against production and a local `pnpm start` of this branch. Median LCP, production → branch: Home 2.06 → 1.20 s, Species 2.94 → 2.61 s, Compare 3.75 → 3.47 s, specimen page 5.42 → 5.90 s. The local server answers faster than Vercel, which flatters the branch on the first three. On the specimen page the LCP element is the 359 KiB master on both, downloading over 5.4–5.6 s in both, so the gap is the slightly larger thumbnails and run-to-run noise (production's runs ranged 5.16–5.86 s). CLS stays at or below 0.026. A `preconnect` to the photo host was tried and changed nothing, because the browser finds the photos in the HTML at once, so it was left out.
- **Already over budget before Gate 6:** the specimen gallery shows the full master (3,200 px, 359 KiB for SPEC-0001) so zoom stays sharp, which puts mobile LCP above 5 s on production too. The fixed variants now make it possible to show a variant first and fetch the master only on zoom; that is a separate change.
- **Browser tests:** two failed on #62's first CI run because they predated the host. The comparison fallback test blocked only `/media/`, and the exhibit test allowed only the site's own origin. They now block the photo host as well and allow it.
- **Completed 2026-12-17 (owner's request "Merge it"):**
  - #62 merged with a merge commit (`d7fd16f`) once all three checks passed, and Vercel deployed it to production. On production every page's HTML refers to the photo host and none to `/_next/image`; in the browser the SPEC-0001 page loaded 8 images (521 KiB) with none broken or requested twice, and the Species catalog loaded with none broken.
  - `pnpm submissions:sync-intake --target production` installed the new `ingest.yml` in `skull-collection-intake` and set `CLOUDFLARE_ACCOUNT_ID`.
  - The Cloudflare connectors could not create API tokens, so the agent created one in the dashboard in the browser pane (signed in through the owner's GitHub login): Workers Scripts: Edit on the owner's account only, no expiry. It is stored as `CLOUDFLARE_API_TOKEN` in `skull-collection-intake`, and reading the photo host Worker's settings with it succeeded.
  - The publisher GitHub App now has access to `skull-collection-media` as well as `skull_website` (the owner confirmed the passkey).
  - Not yet exercised: a real hosted publication through the new workflow. The owner's next production submission is the first; if it fails, it stops before anything is published and can be re-run.

## 0.73 Submission form feedback (2026-12-16)

The owner's review of the live form, fixed on `agent/map-redesign` and merged in #61:

- **Email.** The email counts as answered only once its code is confirmed (Q7), but the form said only `Answer "Email (private)"` with a "How to" link to the privacy notice. A required field can now carry its own missing-answer message (`missingMessage` in the field registry), and the email's reads "Confirm your email: press Send code, then type the 6-digit code from the email", without the link. A note above the button says what Send code does. This was also why the step showed 6 of 7 required: the seventh was the unconfirmed email.
- **Map precision.** The six chips became a slider with 14 stops from Exact to about 100 km (10 m, 25 m, 50 m, 100 m, 250 m, 500 m, 1 km, 2.5 km, 5 km, 10 km, 25 km, 50 km). The map draws the circle as it moves. The stops are the same `pointPrecisionChoices` vocabulary, so every earlier answer, draft and stored submission stays valid; the ingest fidelity test now reads its radii from that list.
- **Credit wording.** "Found by someone else?" became "Collected by someone else?" ("Public credit for whoever collected the animal or skull, if not you, such as a relative who gave you the body"), the owner's choice. The payload key stays `found_by`; it becomes `collector_credit` as before.
- **Verification:** the 288 submission unit tests, TypeScript and ESLint passed. In the browser on a local dev server with intake open, the slider stepped from 1 km to 10 km with the keyboard and the circle followed, and the email field showed the note and the new message after an address was typed and focus left it.

## 0.72 Map redesign (2026-12-16)

- Committed locally on `agent/map-redesign`, based on the owner-selected catalog and Compare checkpoint `95530e7`. Merged in #61.
- Places searches recorded countries and localities with live counts. Class silhouettes, segmented clusters and group zoom support geographic browsing. The optional In view list updates after movement. Record links and map focus are separate targets, with a swipeable strip on narrow screens. Selected pins share the catalog card with location, precision, Compare and eligible 3D links.
- Verification on Node 24.18.0 and pnpm 11.21.0 included nine passing focused unit tests, TypeScript, scoped ESLint and Prettier, and the frozen reference build (111 pages). All 26 Chromium Map journeys passed across the initial run and a ten-test rerun after fixing landscape height, heading order, accessible naming and provider readiness checks. This includes axe, cluster keyboard access and zoom, the swipe strip, place filtering, map movement, deep links, and fallback access without JavaScript, WebGL or tiles.
- The live build generated 112 pages with all 20 public points and the four existing optional frontal-view warnings.

## 0.71 Compare redesign (2026-12-15)

Committed locally as `3d5f6f7` on `agent/species-catalog-redesign`. Automatic spacing and overlay centres use visible subject bounds, preserving calibrated image dimensions. All seven workbench layout tests passed, including rotation and asymmetric padding.

The workbench redesign is committed locally on the same branch. The [updated contract](skull_comparison_page.md#current-redesign-contract) and [ADR 0020](decisions/0020-shareable-comparison-edits.md) cover the shared picker, compact selection, named views, per-view adjustments and saved layout, reversible difference pair and measurement bars.

Verification on Node 24.18.0 and pnpm 11.21.0 covered focused ESLint and Prettier, TypeScript, 22 comparison unit tests and the frozen `pnpm build:e2e`. All 25 Chromium checks passed together (22 comparison journeys plus three specimen journeys). The final laptop table width adjustment was verified on the live-collection build (`pnpm build`, 111 pages, four existing optional frontal warnings). At 1100 × 768 the five lateral cards and the full table each fit without internal scrolling, with five decoded header thumbnails. This checkpoint preceded the local bird integration.

### Compare controls and measurement previews

Committed locally after merging the reviewed bird methods into the catalog branch. The four toolbar actions are directly accessible. Each slider supports individual reset. The measurement table has two skull selectors, a swap action and previews shared with the submission form. Mixed rows default to mammal methods and can show bird landmarks where applicable.

The reference build passed 38 focused unit tests and 32 Chromium checks across Compare, Measurements and submission diagrams. TypeScript, focused lint and formatting passed. After those browser checks, the final adjustments addressed zoom-independent selection strokes, scrollbar clearance and preview anchoring during scrolling. The final live build generated 112 pages. Chromium confirmed a one-pixel selection stroke at 100%, 450% and 2,000% zoom and a visible bill length preview with 10 px of right clearance after scrolling at 390 px. Merged in #61.

## 0.70 Species catalog redesign (2026-12-13)

- Navigation committed locally as `41c5b38` on `agent/species-catalog-redesign` from `main` at `7ab44c5`. The owner chose a continuous common-name grid with optional Family groups. Rank choices filter the catalog, including family headings. Exhibit breadcrumbs link to that group in the catalog. Original rank addresses remain available for indexing, bookmarks and navigation without JavaScript.
- The compact drawer has separate expansion and selection, class illustrations, branch reset and a native modal on narrow screens. Verified Mustelidae selection, URL and Escape focus return in headed Chromium. TypeScript, focused ESLint and 47 unit tests passed after regenerating route types for this branch.
- The second local checkpoint commits the compact toolbar, three card sizes, synchronized photo selection and matching photo, link and Compare target. The owner’s Filter skulls panel is unchanged. The grid retains the current card during resize when scroll limits permit. The controls preserve the selected mode, size and photo angle when clearing filters.
- `pnpm check` passed (551 unit tests, five invalid fixtures, four existing optional frontal-view warnings). The first browser run found that rapid photo changes queued offscreen requests ahead of search. Alternate images now mount within 120 px of the viewport, and card links avoid speculative prefetch. Two geometry checks now measure the usable width excluding scrollbars. Focused lint, format and 41 catalog unit tests passed, followed by `pnpm build:e2e` and 26 passing headed Chromium checks (23 + 3). Coverage includes responsive layout, photo changes, keyboard, axe, no JavaScript, history, chooser, rank links, map isolation and 3D discovery through viewer activation.
- `pnpm build` passed for all 20 specimens. In the local production build all 37 rank URLs returned HTTP 200. Searching SPEC-0020 returned that individual’s exact link, lateral photograph and Compare action. At 1440 × 696, Medium showed four complete cards in either mode. At 1440 × 900 the species grid showed 12 complete cards in Small, eight in Medium and three in Large. Checked down to 320 px in Chromium. Merged in #61.

### Hare ventral framing

- Committed locally on the catalog branch. The owner selected one corrected frame across the catalog, gallery and comparison. The compiler ignores the faint patch at the bottom right on this view alone. The shared span is 1,800 px instead of 1,984 px. The WebP, 98 mm length and height-based calibration rule are unchanged.
- Inspected the alpha channel, verified the centered photo in Chromium, and checked the frame and calibration in the content compiler test. The full collection compiled with the four known optional frontal-view warnings.

### Shared catalog layout and site navigation

- Committed locally on `agent/species-catalog-redesign` after the hare correction (`f3b233e`). The 3D catalog shares the class shortcuts, taxonomy drawer, compact facts and three card sizes. Scan suggestions use actual posters and link to the matching viewer. Related cards use the same presentation, and transparent thumbnails in Species and Map inherit the suggestion background.
- Owner decision on 2026-12-13. The six top-level destinations have no visible breadcrumb. Deeper trails start with Home, align to the wordmark and share their spacing, separators and current-page treatment. Compare, Measurements and Preparation share a top inset. The preparation workflow uses the shell gutter once. Shared styling suppresses the obsolete Measurements trail on both versions of the board so the independent bird branch can retain its class-specific component.
- Changed-file lint and 56 focused unit tests passed. `pnpm build:e2e` and 17 headed Chromium checks passed, covering catalog sizing and scope, model suggestions, turntable interaction, search on Species and Map, gallery fit, navigation, comparison, measurement and preparation layouts and accessibility. Manual checks at 320, 390, 900, 1080 and 1440 px found no horizontal overflow in any 3D grid size.

## 0.69 Bird measurement diagrams (2026-12-13)

- Committed locally on `agent/bird-measurements`. `pnpm check` passed, including 549 unit tests and five invalid fixtures. Content validation reported the existing four optional frontal-view warnings.
- The Mammals and Birds links open static class views at `/methodology` and `/methodology/birds`. Both use the same keyboard, touch and table controls. Removed the small brass headings. Specimen guides, comparison links and submission field diagrams use the active profile.
- Three SPEC-0004 WebPs carry 12 SVG annotations for nine methods. The owner’s dorsal numbers 1–6 are the starting point. Bill height, cranium height and maximum mandible length are 7–9. The [data model](content_data_model.md#measurement-methodology-reference) records the source methods and the distinction between orbital and cranium widths.
- Checked all 22 bone contacts against the native WebP alpha boundaries, with the lateral diagram registered separately to account for its different framing. Headed Chromium review at 320–1440 px, `pnpm build:e2e` and 11 focused Chromium tests passed, including class switching without JavaScript, the bird submission journey and comparison links.
- Owner review follow-up committed locally. Standalone submission diagrams omit the bird label leaders, both classes use shafts that meet inside the arrowheads, and the two Measurements pages use a smaller gap below the breadcrumb. The build, six focused unit tests and 11 Chromium tests passed. Checked heading spacing at 390 and 1440 px and followed the Bill width link in the Compare table to the bird definition.

## 0.68 Unknown addresses answer 404 (2026-12-12)

- **Cause:** all six dynamic page types (species, specimen, specimen 3D, its embed, standalone 3D and taxonomy) rendered unknown addresses on request, and the page functions on Vercel do not contain `.generated`, so production answered 500. `next start` hides this, because the files are on disk.
- **Fix:** every dynamic page sets `dynamicParams = false` (architecture section 4). The build already pre-renders every published address, so anything else is a 404 without running a function. Specimen 3D pages now also pre-render the redirects from a taxon's previous slugs, as the species and specimen pages did; no taxon has a previous slug today. `src/app/dynamicPages.test.ts` holds every present and future dynamic page to the rule, and `tests/e2e/release.spec.ts` checks the 404 page.
- **Verification:** `pnpm check` (549 tests) and `pnpm build` pass. The build served from a folder without `.generated`, as on Vercel: the home, species, specimen, specimen 3D and taxonomy pages tried answer 200, and an unknown address of each of the six types answers 404 with the not-found page.

## 0.67 Gallery inspection follow-up (2026-12-12)

- Committed locally on `agent/specimen-page-redesign`. The record stays beside the gallery by default. Wide view restores the section links, moves the record below and gives the 3D settings drawer room. Native photo fullscreen is offered on supporting browsers. Compact settings have aligned labels, controls and smaller selects. Removed the Photographs action and corrected the preview hover background.
- TypeScript, focused ESLint and 39 gallery and viewer unit tests passed. In headed Chromium, SPEC-0015 kept the dorsal photograph at 150% across normal, wide and fullscreen widths of 702, 1120 and 1378 px. Checked layout from 320 to 1380 px, both compact settings groups, and the loaded model switching to the right accordion. Next is owner review of both layouts on the local branch.

## 0.66 Specimen display redesign (2026-12-12)

- Committed locally on `agent/specimen-page-redesign`, based on `main` at `3b4694c`. Both default taxon pages and exact specimen pages use the same compact layout. The selected ID stays linkable. Additional specimens are listed in a native thumbnail popover. On wide screens the record and measurements sit beside the gallery. On smaller screens the section links lead directly to the data.
- The comparison uses the same class-aware differences and relative scale in a side-by-side pair and a centred overlay with a blend slider. The centred picker supports name, alias and ID searches, both length orders and closest length. The single-point locator uses local Natural Earth borders, the public coordinates and a native link to the main map. Each preparation step links to its guide section. Missing durations are omitted and public cleaning notes have an explicit label.
- `pnpm format:check`, `pnpm lint`, `pnpm exec tsc --noEmit`, 47 focused Vitest tests and `pnpm build:e2e` passed. The first headless Chromium run identified a map link label mismatch and timed out during mobile 3D expansion. After separating the map scale from the link text, all 20 targeted checks passed in headed Chromium (exhibit suite, map links and isolation, lazy loading, first 3D click and the full gallery viewer journey). The small-screen check covers section navigation, Danish name search, size sorting and keyboard selection at 320 px.
- The full `pnpm build` passed. With `pnpm start` on loopback, all 20 published specimen pages returned successfully with the main record, measurements, comparison and their own map link.
- Next for the redesign is local owner review, especially the harbour seal, common guillemot and raccoon dog displays. No push, pull request or deployment for this branch.

## 0.65 Articulated cat and seal scans (2026-12-11)

- Committed on `agent/cat-seal-models`. The domestic cat (SPEC-0003, 1,273,628 triangles) and harbour seal (SPEC-0015, 1,747,015 triangles) use the existing red fox controls with individual condylar hinges. See [3D plan section 17.14](plans/3d-specimen-viewer.md#1714-domestic-cat-and-harbour-seal-2026-12-11).
- `pnpm models:prepare` preserved geometry and texture pixels. `pnpm models:turntable` rendered 36 frames per scan. `pnpm models:publish --confirm-free-account` uploaded both GLBs and verified all seven files on Cloudflare (inventory `ad56430c21f8d410858c274e42224aad6701d92875473cb698996f98ca975fe8`).
- `pnpm validate:models` and all 50 tests in `src/domain/models` and `src/features/model-viewer` passed. In headed Chromium both sliders moved from 0° to 1° to 45° and back to 0°, and hiding the mandible disabled the slider. Next for this change is the site deployment after CI and a production check of both viewers.

## 0.64 Gate 5 complete: the owner's production submission, and tests that survive publication (2026-12-10 to 2026-12-11)

- **The owner's submission:** `SUB-F1X82VM1RW`, a juvenile female raccoon dog from the collection, sent on production on 2026-12-10 with the real bot check and a Gmail code. In `skull-collection-intake`, Prepare a submission ran in about two minutes and opened review pull request #1; the owner approved it by merging; Review decisions and Publish an approved submission both passed; the publisher opened `skull_website` #56 (`content: add SPEC-0020 (Nyctereutes procyonoides, collection)`) with auto-merge on. Its content and media validation passed.
- **#56's CI failed** at the unit tests: 14 tests in 13 files compared the live collection with totals and results written down for 19 specimens (19 published specimens, 110 photos, 10 Carnivora, a raccoon dog with one specimen). Seven browser tests, which CI never reached, failed the same way locally: a second raccoon dog card image, the "Female, 1 skull" facet, 13 mammal specimens, 10 Carnivora and 1 raccoon dog on the map, and a map pin that is no longer alone. The preview test in section 0.63 could not show this, because the test repository never pushes, so no publication pull request ran CI. When the porpoise was added (section 0.53) the totals were edited by hand; with publications that merge themselves, that would fail every time.
- **The fix:** every test now runs on a frozen reference collection of the 16 taxa and 19 specimens (`scripts/lib/reference-collection.ts`; architecture section 17):
  - unit tests get it from every loader, because the compiled collection is now read in one place (`src/data/collectionSource.ts`) that `src/test/setup.ts` replaces; the compiler, photo-fingerprint and identification tests filter what they read themselves the same way;
  - browser tests run against `pnpm build:e2e`, an ordinary production build of the reference (`SKULL_TEST_COLLECTION=reference`), and their global setup refuses a build with later records;
  - CI builds the live collection first, which pre-renders every live page, then the reference for the browser tests. The expectations themselves are unchanged.
- **Daily maintenance on production** ran on schedule for the first time at 19:53 UTC on 2026-12-10, about 15 hours after its 04:23 slot (GitHub delays scheduled runs), and passed.
- **Home's field:** its three arrangements of ten show every published specimen only up to 30. That is a product question for later (next action), not a test failure, now that browser tests use the reference.
- **Published (2026-12-11, owner's request "finish it"):** #57 merged the fix (`19f0c85`) after CI passed, including the new reference build. #56 was updated with `main`, passed CI and merged itself (`02ac957`, 01:00 UTC); Vercel deployed it, and `/species/raccoon-dog/specimens/SPEC-0020` answered 200 at 01:02. The public `published.yml` waited for that deployment and told the website, which answered `{"published":[{"submission_id":"SUB-F1X82VM1RW","url":"…/species/raccoon-dog/specimens/SPEC-0020"}]}`; that call sends the "Your skull is in the collection" email and marks the status page Published. The intake logged no errors. **Gate 5 is complete:** the one production submission covered the real bot check, the Gmail code, the production review repository and a real publication (owner decision Q9).
- **Found while watching:** an address that is not pre-rendered, such as an unknown specimen or taxon, answers 500 instead of 404. Its server render reads `.generated/models-v2.json`, which is not traced into the page functions (`ENOENT` in the runtime logs). Pre-rendered pages and publication are unaffected. Fixed in section 0.68.

### Verification for 0.64

- With #56's files in the working tree (20 specimens, 116 photos): `pnpm test` passes 540 of 540 (before the fix, 14 failed); `pnpm build` of the live collection passes; `pnpm build:e2e` builds 19 specimens, 110 photos and 19 map records, and `pnpm test:e2e` passes 126 with 1 skipped (before the fix, 7 data failures). After a live `pnpm content:build`, `pnpm test:e2e` stops with "Browser tests run on the reference collection, but this build has records published after it".
- Without them (`main`'s collection): `pnpm check` passes (540 tests and every invalid fixture).
- On production after #56: `/species/raccoon-dog`, `/species/raccoon-dog/specimens/SPEC-0020`, `/species` and `/map` answer 200, and the specimen page shows SPEC-0020 with its six views, Female and Juvenile; `published.yml` run 48686584902 passed both steps. Production runtime errors in the window: only the `models-v2.json` ENOENT on addresses that were not pre-rendered (the agent's own requests).

## 0.63 Gate 5: security review, P7 generalization and the one-specimen check (2026-12-09)

- **Security review** of the whole intake against plan section 10 (plan section 10.5). Six findings, all fixed (`0c4faf4`, `18dec16`):
  - the browser's GBIF match and Red List category were trusted, and collection taxa were never checked; processing, publication and community package ingest now ask GBIF themselves (`src/server/submissions/gbifCheck.ts`) and store `review.iucn_category`;
  - a reusable upload link could replace a checked photo; processing now compares each photo's SHA-256 and size;
  - email addresses could carry display names or lists; `isEmailAddress` accepts one plain mailbox, and CONTACT-EMAIL is at revision 2;
  - Turnstile accepted an answer without an action, and production would have accepted Cloudflare's test keys;
  - email links took their origin from request headers; production uses the configured address;
  - the dispatch app's key was readable by every preview deployment, including Dependabot's; the Preview copy is now limited to `agent/specimen-submission-system` (setup record).
  
  Four risks are accepted for the beta and listed in plan section 10.5: code guessing within the rate limit, exhausting the free Blob quota (pauses, never charges), per-email limits not built, and contact data kept while changes are requested.
- **P7** (`18dec16`): ingest publishes a threatened species' community point at the centre of a grid cell about 11 km across (never more than 8 km from the real point), `approximate` with at least a 10 km radius and the new optional field `coordinate_generalization: threatened_species` (content data model sections 3, 14 and 20). The compiler checks the field, and the specimen page and map popups say "Generalized to about 10 km to protect the species". Ingest refuses a community location whose category the server has not checked. The owner's own specimens keep their points.
- **Owner decision Q9 amended:** one production submission instead of at most two. The owner's steps, and what the agent does first, are in the setup record, "Production check".
- **A test that broke with the calendar:** the in-memory test store dated uploads with the real clock, so a retention test failed once the real date passed the test's date; it now uses the test clock.
- **Dependabot alerts** (10 open on `main`: six vite advisories, two brace-expansion, one minimatch, one source-map-js; all transitive, none in code the website serves except source-map-js, used by the build). Fixed in `af57cd9` on `agent/dependabot-alerts` from `main` and merged in #52, without overrides (`pnpm check`, `pnpm build` and 114 of 114 browser tests pass there): vite is pinned as a direct dev dependency at 8.2.6 (vitest's peer); typescript-eslint moves to 8.75.0 within its range, which brings minimatch 11.0.12; brace-expansion moves to 1.1.22 and 5.1.4 and source-map-js to 1.3.0 by refreshing the lockfile.

### Verification for 0.63

- Unit tests: the grid (within 8 km everywhere, about 11 km cells at every latitude, one centre per cell), a threatened golden case that compiles, the server's category winning over the browser's, the GBIF check against a fake GBIF (kept match, replaced match, collection taxon, mismatch note, GBIF down), the report's Red List lines, an invalid fixture for the new field, the page label, Turnstile actions, test keys in production, email syntax and production email links. `pnpm check` passes (540 tests and every fixture), and `pnpm test:e2e` passes 126 of 126.
- The GBIF check against the real GBIF API: red fox LC with no note, the lynx fixture unchanged, and a forged "Lynx" match for European mink replaced by GBIF's own answer, CR.
- **On the preview** (the branch's deployment after the key was narrowed, so dispatch with the narrowed key works): a European mink (CR) with a 1 km pin, found through iNaturalist and GBIF in the real form, became `SUB-03PRQZQWDR`. Processing in the test repository checked GBIF itself (CR), labelled the review `threatened-species` and told the curator the location will be generalized; merging approved it; ingest wrote `SPEC-0020` with the point moved from 55.1301, 8.4865 to 55.15, 8.562, `approximate`, 10,000 m and `coordinate_generalization: threatened_species`; the status page shows Published with the specimen link. A second test submission (`SUB-CBM13V5S9V`) was withdrawn on its status page, which closed its review.
- **Merged (owner's request, 2026-12-09):** #52 put the Dependabot fixes into `main` (`3004fba`); `main` was merged into this branch with the lockfile regenerated rather than hand-merged (`98c1043`, `pnpm check` passes); #53 merges this branch into `main`. Production intake stays closed until the owner asks for owner-only access.
- **After the merge:** production deployed `3819a34`; `/api/submissions/intake` answers `closed` with the real Turnstile site key and Gmail configured, and the public pages answer 200. `pnpm submissions:sync-intake --target production` installed the workflows and variables in `skull-collection-intake`, and a maintenance run started by hand passed every step against production. The public `published.yml` ran for the merge and succeeded.
- **Dependabot after the merge:** the 10 original alerts are closed. The merge brought 20 alerts from Gate 5's own dependencies: 18 in the Python cut-out worker's pinned `torch` (2.2.2 on macOS, 2.7.1 on Linux) and `transformers` 4.49.0 (`scripts/submissions/cutout/requirements.txt`), and `cross-spawn` 7.0.6 and `zod` 4.1.11 in the JavaScript tooling. The worker only reads contributor photos and pinned models, so the deserialization advisories do not apply to its inputs, but upgrading it needs the cut-out benchmark re-run; this is a follow-up task.
- **Intake opened to the owner (owner's request, 2026-12-10):** `SUBMISSIONS_OPEN=owner` was added to Production and production was redeployed from `3819a34` (`dpl_JAhTkrJtrFSHL5vZnKH7GoLTZ5Mp`), because a Vercel variable takes effect only at the next deployment. `/api/submissions/intake` answers `access: owner` with the real Turnstile site key and `code_on_page: false`; `/`, `/species`, `/contribute/submit` and `/contribute/status` answer 200, and the form opens with no console errors. Opening to everyone was not chosen: it needs Gate 6 (media off the image-transformation cap) and Gate 7 (privacy notice, contributor terms, the `/contribute` page and its header link) first. The owner chose to leave the 20 new Dependabot alerts until Gate 5 is done. None blocks opening: the vulnerable `zod` 4.1.11 sits only inside `@vercel/blob`'s OIDC configuration reader, while the intake validates requests with the project's own `zod` 4.6.7, and the three `cross-spawn` advisories affect Windows only.

## 0.62 Gate 5: the review repository's workflows (2026-12-07)

- **Owner decision Q9.** The owner will submit at most two specimens on production and prefers the agent to test every path, because the agent can fix what it finds. Gate 5's acceptance now asks the agent to run each path on the preview against the test repository; the owner's production submissions check only Gmail, the real bot check, the production repository and a real publication.
- **Workflows** (`scripts/submissions/intake-repository/`, installed with `pnpm submissions:sync-intake`):
  - `prepare` verifies and cuts out the photos with the same code as package-mode ingest (now `scripts/lib/submission-processing.ts`), stores lossless WebP candidates and a manifest, deletes the originals, and opens or updates the review pull request with `proposal.json`, `report.md` and previews. A photo carried from an earlier revision reuses its candidates; a flagged cut-out keeps every variant, and the curator picks one with a `cutout:{view}:{choice}` label;
  - `review` turns a merge, a close or a "Request changes" review into approve, reject or changes requested, relaying only the text under "To contributor";
  - `ingest` runs `ingestProposal` on the public `main` and opens a pull request that auto-merges; the test repository runs it without pushing;
  - `maintenance` (daily in production) re-runs missed processing, publishes what is live, applies retention and checks capacity.
- **Report safety.** `src/domain/submissions/review.ts` escapes every contributor text in titles and reports: no mentions, issue links, links or HTML reach GitHub.
- **Publication without waiting in private Actions.** The public `published.yml` waits for Vercel's production deployment of a push that touches specimens and calls `/api/submissions/published`. The website publishes only submissions whose specimen its own deployment contains. Public Actions minutes are free; waiting in the private repository would have cost about 15 minutes a specimen.
- **Retention** is one website call (`applyRetention`) that the daily run makes, from one listing of the store, so it costs one Blob operation per thousand files. The withdrawal wording now promises what is deleted: full-size photos and contact details (review previews stay in the private review history). The rejection email no longer says the details go within seven days: the email address is kept 12 months after a rejection (P4).
- **Circuit breaker.** Budgets and the 70% threshold are in `content/submissions/capacity.json`. The daily run pauses intake through the pause switch and opens an issue, and resumes intake only if it paused it itself.
- **Trusted Sources.** A Vercel rule lets GitHub Actions from the test repository's `main` reach Preview deployments, and nothing else (setup record). The API refused the rule, so it was added in the dashboard.
- **Rate limit.** One Vercel WAF rule (Hobby's only one): 30 requests a minute per IP to the ten contributor-facing intake endpoints, then 429 (setup record). The workflow and publication endpoints are left out.
- **Auto-merge and the `main` ruleset** (setup record step 9): the public repository allows auto-merge, and the ruleset `main` requires a pull request (no approvals) with the check `Quality, build, and browser smoke` and blocks force pushes; repository admins bypass it, so the owner merges as before.
- **Limits checked:** Vercel Blob on Hobby includes 1 GB-month, 2,000 advanced operations (uploads, writes and listings) and 10,000 simple operations a month; WAF rate limiting is on every plan, one rule on Hobby.

### Verification for 0.62

- `pnpm submissions:intake prepare --local` on a local hosted submission: it moved the submission to processing, stored two lossless candidates and the manifest, deleted the originals and wrote the proposal, report and previews. `publish --local` in a scratch copy of the repository wrote `SPEC-0020`, its media declaration (with the `photo-nonstandard:dorsal` label applied) and both WebP masters, and passed the full content build.
- Unit tests: retention (unfinished uploads, media, note, contents, everything after a year, withdrawn after seven days), publish-on-deploy, one-workflow tokens, report escaping, "To contributor" extraction and label parsing. `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` (520 tests) pass.
- `pnpm test:e2e`: 123 of 126 passed, including every submission and release journey (package ingest runs on the refactored library). The three failures (two map popups, the articulated jaw) passed on a re-run; they are slow under the full run's load and untouched by this change.
- Committed locally and pushed to the branch, so the preview has the new workflow API; nothing is merged or deployed to production.

### Every path on the preview (2026-12-07, owner decision Q9)

The workflows ran in the private test repository against the branch's preview, signed in only with their GitHub OIDC tokens through the Trusted Sources rule:

| Path | Submission | Result |
| --- | --- | --- |
| Missed dispatch | `SUB-9TFXZKC05C`, `SUB-SA4VVZCJ2A` (earlier probe tests) | The maintenance sweep found both and started processing |
| Retry after a failure | both | Processing failed after deleting the originals (fixed); the retry reused the stored candidates and opened review pull requests #1 and #2 |
| Reject | #1 | Closing with a "To contributor" comment rejected it and relayed only that text |
| Approve and publish | #2 | Merging approved it; ingest wrote `SPEC-0020` with its media and masters (not pushed: test repository) and marked it published |
| Cut-out, changes requested, revision | `SUB-7XQK66P2MF`, #3 | A photo with a background was cut out; a "Request changes" review relayed its "To contributor" text; the contributor revised from a browser without the draft (photos re-added and recognised: no uploads); revision 2 reused the cut-out, updated #3, was merged and published; the status page showed Published with the specimen link |
| Withdrawal in review | `SUB-3JATV8PM3K`, #4 | Withdrawing on the status page closed #4 |
| Maintenance | — | Sweep, publish-deployed, retention (candidates of both published submissions deleted) and capacity (7.6 MB, 4 submissions) ran |

- **Measured on GitHub's free runner:** BiRefNet Dynamic 182 s for one 3,200 px photo and lite 19 s; setting up the website about 1 minute and Python with the cached models about 50 seconds. A submission with six photos that need cut-outs therefore costs about 22 Actions minutes to prepare, plus about 2 minutes each for the decision and the publication; one with the contributor's own cut-outs about 5 minutes in all. The test repository used 41 minutes for all of this.
- **Found and fixed on the preview:**
  - status changes failed with "kept changing" once a status grew: a compressed Blob response carries a weak ETag that never matches `ifMatch` (`a0561e0`);
  - a retry refused once processing had deleted the originals (`16e99c9`);
  - a review branch made from an older `main` counted as a workflow change that the Actions token may not push (`f1d69e4`);
  - the runs' timing API reports no billable minutes, so the capacity check now sums job times (`f4abce0`);
  - two `gh` calls lacked `--repo`, and a labels file without a trailing newline stopped a step.
- **Noted, not changed:** a revision from a browser without the draft asks for the photos again (by design, since the originals are deleted) and also for the lateral photo's snout direction again.
- **Still only on production:** Gmail sending, Cloudflare's real bot check, the production review repository and a real public pull request. These are what the owner's at most two production submissions check.

## 0.61 Gate 5: on a Vercel preview, revisions and withdrawal (2026-12-07)

- **Pushed and previewed.** At the owner's request the branch is pushed and builds a Vercel preview. `SUBMISSIONS_OPEN=open` is set for Preview on this branch only, and previews sit behind Vercel Authentication. Production is unchanged and closed.
- **Fixes the preview needed:**
  - The first preview build failed: `next build` type-checked unit tests whose fixtures `.vercelignore` leaves out. Builds now use `tsconfig.build.json` without tests; `pnpm check` still type-checks them (`f2854ea`).
  - Functions ran in Washington while both stores are in Frankfurt. `vercel.json` now runs them in `fra1` (`ea85294`).
  - `code_on_page` followed the stage rather than the mailer.
- **Revisions.** When the curator asks for changes, the status page offers "Revise the submission". The form opens the draft it was sent from, or rebuilds it from the server's answers (`revision` route) and asks for the photos again. Review sends revision 2 of the same ID. A photo with the same SHA-256, size and type as before keeps its earlier file, so it is neither uploaded nor processed again. Only the address that sent the submission can revise it.
- **Withdrawal.** "Withdraw this submission" on the status page asks first, then withdraws (`withdraw` route) and dispatches `submission-withdrawn`. It works while intake is paused. Once publishing starts it is refused, because the public pull request may already be merging; removal then goes through takedown.
- **Status writes are race-safe.** `updateStatus` writes only if the status has not changed since it was read (Blob `ifMatch`), and otherwise reads and tries again. The store also gained listing, byte reads and deletion for the workflows.
- **A dispatch probe** in the private test repository (`.github/workflows/probe.yml`) logs each dispatch until the processing workflows replace it.
- Committed locally and pushed to the branch; nothing is merged or deployed to production.

### Verification for 0.61

- **On the preview** (`skullwebsite-git-agent-specimen-submissi-5933eb-rasmus-allesoee.vercel.app`, `fra1`), the hosted journey ran in Playwright through a share link, with Cloudflare's real test widget:
  - code request, confirmation, `start`, two presigned uploads to `https://vercel.com/api/blob` (200), `finish` and the status page, all 200;
  - two submissions, `SUB-9TFXZKC05C` and `SUB-SA4VVZCJ2A`, took 8.1 s and 7.1 s from Send to "Sent";
  - the test repository's probe ran for `submission-received`, `SUB-SA4VVZCJ2A`, revision 1, proving the dispatch app's token exchange and dispatch;
  - the only console errors came from Vercel's preview toolbar script, which the CSP blocks, as on every preview.
- **Not verified on Vercel:** Gmail sending and real Turnstile siteverify. Their keys are Production-only by design, so they are verified in the owner's private beta.
- **Hosted journey** (`tests/e2e/submission-hosted.spec.ts`, 19 s), extended: after the status page, the curator's "changes requested" is written to the local store. The status page shows the message, Revise opens the same draft on Review with the banner and no token in the address bar, and "Send the changes" stores `r2` with the unchanged lateral photo still pointing at `r1` and the status at processing, revision 2. Withdrawing asks first, "Keep it" returns focus, and Withdraw leaves the status at withdrawn. axe is clean at each stage.
- **Unit tests:** 4 new intake tests:
  - withdrawal once, with its dispatch;
  - refusal while ingesting;
  - a full revision with a carried photo, a wrong address refused and a safe retry;
  - two concurrent status writers.

  The draft test keeps an open revision and drops a damaged one. `pnpm check` passes: 505 tests in 68 files.

## 0.60 Gate 5: the form sends submissions (2026-12-07)

- **Hosted mode.** The form asks `/api/submissions/intake` whether intake is open. If it is, the last step becomes "Review and send"; otherwise package mode stays as it was.
- **Step 7.** The email is confirmed with a six-digit code behind Turnstile. The confirmed address is remembered in this browser for every draft (Q7). A private note to the curator is optional.
- **Review.** "Send the submission" waits for a confirmed address and a passing check, shows upload progress, and lists server findings as links to their answers. A photo that did not arrive is re-sent once. Afterwards the draft shows "Sent" with the ID and its status link, so it is never sent twice. "Save a package file instead" stays available.
- **`/contribute/status`** is a static, `noindex` shell. It reads the token from the link's fragment and shows the status in plain words, with the curator's message and the published link when there are any.
- **CSP.** The submit route adds Turnstile (`script-src`, `frame-src`) and `https://vercel.com` (`connect-src`) for presigned uploads, on that route only.
- **Fixes found while testing:**
  - The same-site check now compares `Origin` with the request's host, because Next named the host `localhost` while the browser used `127.0.0.1`. Status links use that checked origin.
  - Email inputs had no styles, so the box was invisible.
- **Tests.** The package-mode journeys' shared steps moved to `tests/e2e/support/submission-form.ts`. Playwright starts a second server, with intake open, on `PLAYWRIGHT_PORT + 100`.
- Committed locally; nothing was pushed or deployed.

### Verification for 0.60

- **Hosted journey** (`tests/e2e/submission-hosted.spec.ts`, 16 s), with a Turnstile stand-in:
  - Review stays locked until the address is confirmed;
  - a wrong code is refused, the right one confirms the address;
  - the submission is sent and stored in `.staging/intake-local/` with its contact data, both photos at their declared sizes and `status.json` received/community;
  - the status link opens "SUB-…: Received", and a damaged link is refused;
  - axe is clean at step 7, after sending and on the status page.
- **Other journeys:** all 13 package-mode journeys and both release tests pass. The release test now expects Turnstile and `vercel.com` on the submit route only.
- **In the browser pane** against `next start` with `SUBMISSIONS_OPEN=open`:
  - Cloudflare's real test widget loaded under the new policy and passed;
  - the code was shown and confirmed;
  - the address showed as confirmed;
  - the only console errors came from deliberate bad requests made while probing the API.
- **Unit tests:** 14 server tests (12 intake plus 2 for request checks); `tsc`, ESLint and Prettier are clean.
- **Not yet verified:** a real upload to Vercel Blob, Gmail sending, real Turnstile siteverify and the GitHub dispatch. These need a preview or production deployment.

## 0.59 Gate 5: the hosted intake's server side (2026-12-07)

- **Routes** under `src/app/api/submissions/`, with framework-free logic in `src/server/submissions/intake.ts` (architecture section 4). In order:
  - `code` sends a six-digit code after Turnstile;
  - `verify` returns a signed verified-email token, kept 180 days (Q7);
  - `start` allocates the `SUB-` ID, re-checks with `evaluateSubmission` and returns the payload and an upload token;
  - `upload` gives presigned Blob links for exactly the declared photos;
  - `finish` checks that every photo arrived with its declared size and type and that the payload is unchanged (SHA-256), then stores it, writes `status.json` (received, with `record_source`), emails the receipt and dispatches `submission-received`;
  - `status` reads it.
- **No stored codes or keys to configure.** The code is derived from the signing key, the address and a nonce. The website creates its signing key in its store on first use.
- **Closed unless opened.** `SUBMISSIONS_OPEN` is `closed` by default, `owner` for the private beta (only `CURATOR_EMAIL`) or `open`. Production is closed whenever a required variable is missing.
- **Local testing.** Outside Vercel the store is ignored `.staging/intake-local/`, Turnstile uses Cloudflare's test keys, the code shows on the page, and `upload-local` takes the photos.
- **State machine (Q7).** `confirm_email`, `expire` and `expired` are gone; `start_processing` moves received to processing.
- **New dependencies:**
  - `@vercel/blob` 2.9.0 (Apache-2.0), Vercel's own SDK and the only way to presign uploads with OIDC;
  - `nodemailer` 10.6.4 (MIT-0) for Gmail SMTP, with `@types/nodemailer` for development.
- Committed locally; nothing was pushed or deployed.

### Verification for 0.59

- `src/server/submissions/intake.test.ts` (12 tests) runs the whole flow against an in-memory store:
  - a code, the wrong code, an expired code and a failed bot check;
  - the private beta and a closed intake;
  - start, then finish before every photo arrived, then a changed payload, then a successful finish, a retried finish (no second dispatch) and the status;
  - the curator's own submission becoming `collection`;
  - missing verification, an unacknowledged warning and a blocking problem;
  - production closing without a secret, and spaces removed from the app password;
  - the key created once and shared, and the GitHub App JWT verified against its public key.
- Token tests (8) and state tests (6) pass.

## 0.58 Gate 5: services, accounts and secrets set up (2026-12-07)

- **Owner authorization.** The owner hit problems with the setup guide's Blob step. They asked the agent to do the whole setup itself, as long as it stays safe and free, and lifted the rule that the agent never sees a key. The agent still may not type a secret into a form or sign up for Google. So the owner pasted three secrets into Vercel, stored the publisher key with `gh secret set` from its file, and created the project mailbox.
- **Created** (the [setup record](plans/specimen-submission-setup.md) lists IDs and settings):
  - two private Blob stores in Frankfurt: production, and preview with development;
  - two private repositories: `skull-collection-intake` and `skull-collection-intake-test`;
  - the dispatch app (App ID 6100762), with contents access to the two intake repositories only;
  - the publisher app (App ID 6100770), with contents and pull-request access to `skull_website` only;
  - the Turnstile widget "Skull Collection submissions";
  - the project mailbox `skull.submissions@gmail.com`.
- **Changed from the guide:**
  - Each store was connected with explicit environments, because Vercel's create dialog would have pointed Production and Preview at one store.
  - The website generates its own signing key and keeps it in each private store, so `SUBMISSION_SIGNING_KEY` is gone. This is built with the route handlers.
  - Auto-merge and the `main` ruleset wait for the publisher workflow.
- **Housekeeping:** the two downloaded `.pem` files went to the macOS Trash once both keys were stored. The browser pane's viewport is reset.
- **Documentation:**
  - the setup guide is now the setup record, with how to replace each key;
  - plan sections 1, 3.4, 9.3, 10.1 and 13 and the change log;
  - AGENTS.md's Gate 5 boundary;
  - the plans index;
  - the comment in `tokens.ts`.
- **No deployment needed:** no deployed code reads these variables yet.
- Committed locally; nothing was pushed.

### Verification for 0.58

- Vercel API (`filter_project_envs` on `skull_website`), every name with the intended environments:
  - `BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY`: the production store on Production; the preview store on Preview and Development;
  - `INTAKE_REPOSITORY`: the intake repository on Production; the test repository on Preview and Development;
  - `INTAKE_DISPATCH_APP_ID`: all three environments;
  - `INTAKE_DISPATCH_APP_KEY`: Production and Preview, Secret;
  - Production only: `CURATOR_EMAIL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` (Secret), `SMTP_USER` and `SMTP_PASSWORD` (Secret).
- `gh secret list` and `gh variable list` on `skull-collection-intake` show `PUBLISHER_APP_KEY` and `PUBLISHER_APP_ID` = 6100770.
- Each app's installation page showed only its intended repositories.
- The Vercel store API shows the production store connected to Production only and the preview store to Preview and Development. Private access and `fra1` were confirmed when the stores were created.
- The Cloudflare API shows the Turnstile widget in managed mode, without pre-clearance, for the one hostname.
- Not yet exercised: nothing signs in with these credentials until the route handlers and workflows exist. The mail code removes spaces from `SMTP_PASSWORD`, because Google shows the app password in groups of four.

## 0.57 Gate 5: every photo check before Submit (2026-12-06)

- **The form's photo worker runs the checking model** for a photo with a background ([ADR 0019](decisions/0019-checking-model-in-the-form-and-trimmed-cutouts.md), owner decision Q6). Its outline goes into the alpha channel, so sharpness, exposure, framing, subject size, colour cast, duplicates and MEAS-PHOTO now measure the skull (`quality.mask` `model`), and the photo's `outline` previews the trimmed cut-out: IMG-CUTOUT warns before Submit about a stand or reflection it would keep, with the specific tip.
- **The photo slot** says "Passed the checks" only when every check ran; otherwise a note says the photo is checked after Submit, and why. "Preview cut-out" (`aria-pressed`) shows the outline on the charcoal stage; the preview is stored with the draft and restored.
- **IMG-FRAMING (revision 2)** says "something touches the edge" for the checker's outline, which may include a stand, instead of claiming the skull is cut off.
- **Delivery:** `scripts/copy-submission-checker.mjs` (run before dev and build) copies the model into ignored `public/submission-checker/` with its licence notices; webpack emits the runtime's WebAssembly file with a content hash. `/contribute/submit` and `/submission-checker/*` allow `'wasm-unsafe-eval'`; the model is cached for a year under its versioned name and checked against its SHA-256 before use.
- Committed locally; nothing was pushed.

### Verification for 0.57

- In the in-app Chromium against `next dev`, with four of the owner's 6,000 × 4,000 px photos (staged in ignored `public/submission-checker/test/`, since removed): the hare lateral on glass warned about its reflection; the fox dorsal on its stand warned that something touches the frame; the cat oblique on a stand (removed by the trim) and a marten passed; 6–7 s per photo once loaded, no console errors. The duplicate rules now see the skull: the hare and cat matched the published SPEC-0007 and SPEC-0003, and a re-used photo was caught as a duplicate view. Cut-out previews survived a reload.
- `pnpm check` passed: 482 tests in 66 files (a new registry case for IMG-FRAMING on the checker's outline).
- `pnpm build`, then Playwright against `next start`: the release test (the form's CSP now includes `'wasm-unsafe-eval'`; the model is served with an immutable cache) and every submission journey passed, including the new "photos with a background are checked before Submit" (a synthetic oval on cloth passes and its cut-out preview opens; one touching the frame warns; axe clean). Its first run caught a real fault that `next dev` hides (dev allows eval everywhere): the photo worker's own script got the default policy, so WebAssembly was refused. The worker's chunk now gets its own policy, and the slot's fallback message no longer shows the technical error.
- The 3D viewer journeys (their routes' policies): 11 passed and 1 skipped; "activates explicitly…" ran past its 6-minute limit while the load average was 10–17, and passed alone in 5.1 minutes.
- Not measured yet: a real phone (plan limit 15 s per photo).

## 0.56 Gate 5: the checking model and trimmed cut-outs in processing (2026-12-06)

- **Checker** ([ADR 0019](decisions/0019-checking-model-in-the-form-and-trimmed-cutouts.md)): u2netp (4.6 MB) is committed at `content/submissions/checker/u2netp.onnx` with licence notices for U-2-Net (Apache-2.0), rembg's conversion (MIT) and ONNX Runtime (MIT) in `licenses/`; its SHA-256 and thresholds are `photos.checker` in `rules-config.json`. The pure `src/domain/submissions/checker.ts` finds the skull in two passes, builds the broad outline, trims cut-outs and previews them; `scripts/lib/checker.ts` runs it in Node through `onnxruntime-web` 1.31.1 (owner-approved; output within 0.0000008 of onnxruntime-node). ONNX Runtime's licence page could not be reached on 2026-12-06, so its notice uses the package's declared MIT licence.
- **Trim in package-mode ingest** (Q8): both BiRefNet planes are cut to the checker's skull before the checks; a refused trim (more than 30% removed) gives the new reason `subject`. Trimmed cut-outs record `birefnet-dynamic-u2netp@2803060.309c846` (and `-rough`, `-reflection-cut`). The review sheet's label shows what the trim removed.
- **Rules:** IMG-CUTOUT (revision 2) also runs in the browser from the photo's new `outline` (the form's preview); the quality rules and MEAS-PHOTO accept `quality.mask` `model`. The form does not produce outlines yet; that is the next commit.
- Committed locally; nothing was pushed.

### Verification for 0.56

- `pnpm check` passed: 481 tests in 66 files. New: `checker.test.ts` (input tensor, crop choice, two passes, a trimmed stand, dropped fragments and a kept detached tooth, a refused trim, the preview), `checker-runtime.test.ts` (the real model through onnxruntime-web on a synthetic photo), two pipeline cases (a stand trimmed away; a refused trim), and registry cases for IMG-CUTOUT before Submit, IMG-SHARP and MEAS-PHOTO on the checker's outline.
- `pnpm submissions:ingest .staging/cutout/e2e/SUB-7E570C0702.zip --dry-run` (the hare lateral on glass, BiRefNet planes cached): the checker ran in Node, the trim removed 13.5% (as on the benchmark sheet) and the cut-out is visibly clean apart from a hairline. The reflection check still asks the owner, because the best mirror band lies on that hairline (0.27% of the cut-out); the benchmark predicted the same, and a cutoff tuned on this one photo would make the form and processing disagree.

## 0.55 Before Gate 5: photo checks before Submit and email verification in the form (2026-12-06)

- **Owner feedback.** Photo problems on photos with a background (sharpness, exposure, framing, stands, reflections) surfaced only in processing, days later, when a contributor may no longer act on them. Contributors should be able to fix everything while filling in the form, submit, and have nothing more to do.
- **Options evaluated** (plan section 17): running BiRefNet Dynamic when a photo is added would take about 3–5 minutes a photo on GitHub's free 2-vCPU runners for private repositories, store photos before the person decides to submit, and spend the Actions budget on abandoned drafts. Vercel Hobby functions (1 vCPU, 4 CPU-hours a month) and a paid GPU service were also weighed.
- **Q6 decided: a checking model in the browser.** With the owner's approval, u2netp (4.6 MB, Apache-2.0) was downloaded to ignored `.staging/browser-model/` and benchmarked. Its outline matches the owner's cut-outs closely enough for every photo rule (median IoU 0.984; no quality warning changed) and runs in about 0.6 s per 320 px pass on one CPU thread. Building it into the form is Gate 5 work.
- **Q8 decided: trim the cut-out to the skull.** u2netp leaves out the stands and reflections Dynamic keeps. Trimming Dynamic to within 16 px of u2netp's outline, then dropping detached pieces, lost no bone on the 28 benchmark pairs and cut the photos that need a new photo from 12 to 5. The owner saw the sample sheets, left the choice to the agent and asked for as much automation as possible, so it is adopted. The owner also approved adding `onnxruntime-web` (MIT) for the browser model.
- **Q7 decided: email verification by code in the form.** The link after submitting is gone, so no submission waits on a click or expires unconfirmed. ADR 0016 is amended; the state machine changes in Gate 5.
- **Capacity flag.** The circuit breaker's estimate of five Actions minutes a submission predates Dynamic; at 110–310 s a photo on the owner's Mac a six-photo submission may need 15–30 minutes on a 2-vCPU runner. Gate 5 measures it (plan section 9.2).
- **Owner setup guide** for Gate 5: [plans/specimen-submission-setup.md](plans/specimen-submission-setup.md). Two GitHub Apps instead of one, so the website's key can only start processing and the review repository's key can only open pull requests on the public repository. The processing workflows will authenticate to the website with GitHub's short-lived OIDC tokens, so no Blob key leaves Vercel.
- Documentation only (plan sections 3.2, 4.3, 4.7, 5.4, 6.1, 6.2, 8.1, 8.5, 9.2, 10.1, 13, 16, 17; ADR 0016; the setup guide). Committed locally; nothing was pushed.

### Verification for 0.55

- Harness scripts in ignored `.staging/cutout/` ran on the owner's 76 unedited photos, the 28 benchmark pairs and the owner's cut-outs on nine synthetic backgrounds; their outputs are in `.staging/cutout/out/` (`lowres.txt`, `small-u2netp.txt`, `combine.txt`, `combine3.txt`, `browser-check.txt`, `trim-sheet-1.jpg` to `-3.jpg`).
- The downloaded model's SHA-256 is recorded in plan section 17. No code changed, so `pnpm check` was not needed.

## 0.54 Gate 4 complete: owner decisions, BiRefNet Dynamic, cut-outs in ingest and MEAS-PHOTO (2026-12-05 to 2026-12-06)

- **Owner decisions** (plan section 16, Q3–Q5): the BiRefNet general sample sheets look good enough apart from reflections and stands; flagged cut-outs follow the per-case policy as recommended; BiRefNet Dynamic was to be downloaded and scored here.
- **BiRefNet Dynamic** (owner-approved download): the pinned revision `2803060` (444 MB, MIT) and a Python 3.11 environment with PyTorch 2.2.2, the last release with Intel Mac wheels, in ignored `.staging/cutout/`. Its model code was read before it ran. On the 18 aligned benchmark photos it keeps 96% of thin bone (worst 89%) against BiRefNet general's 88% (70%), with an equal outline (0.955 against 0.961) and lower edge error (0.043 against 0.058). It makes the cut-outs now; BiRefNet lite is the second opinion ([ADR 0018](decisions/0018-automatic-cutouts-python-worker.md), plan section 17).
- **Cut-out checks and policy** in the pure `src/domain/submissions/cutout.ts`, thresholds in `rules-config.json` (`photos.cutout`): the mask touching the frame's edge, a mirror image under lateral and oblique views, the two models disagreeing, and how dark the background is just outside the mask. Clean → as is; only disagreement on a dark background → the rough edge (both masks combined, widened 4 px); edge, reflection or a light background → a new photo with a specific tip. With Dynamic first they flagged all 12 benchmark photos with more than 5% extra background, plus one well-cut frontal view that gets the rough edge. A reflection no longer has to be dimmer than the skull: that condition missed two glass-plate photos.
- **IMG-CUTOUT** (processing, warn) reports a rough edge or a needed retake with the tips, and replaces the planned IMG-BACKGROUND. Processing re-measures each photo from its cut-out, so the photo-quality rules apply to photos with a background too.
- **Package-mode ingest.** `pnpm submissions:ingest` cuts out every photo with a background through a pinned Python worker (`scripts/submissions/cutout/worker.py`, inference only), caches the planes per photo, writes `.staging/submissions/<ID>/review.jpg` (original, as is, rough edge, reflection cut), and stops before writing anything when a cut-out needs a new photo, until the owner replaces it or passes `--cutout <view>=as-is|rough-edge|reflection-cut`. `pnpm submissions:cutout-setup [--download]` creates the environment and verifies the models by SHA-256 (`scripts/submissions/cutout/models.json`, `requirements.txt`).
- **Gate 4 accepted** by the owner on 2026-12-06.
- **Commit messages.** The owner asked for bullet points instead of a block of prose. The three affected commits on this unpushed branch were reworded (code unchanged), and AGENTS.md section 8 now requires bullets under `What changed:` and `Why:`.
- **Photo consistency (MEAS-PHOTO, warn).** Skull width ÷ length is compared with the dorsal outline's shape and skull height ÷ length with the lateral outline's, on exact outlines only (a transparent cut-out, or a photo re-measured from its automatic cut-out). On the 13 published mammals the two agree within 0.84–1.03 (dorsal) and 0.64–0.95 (lateral); the bands 0.75–1.25 and 0.5–1.25 warn on every simulated swap of length and width or length and height and on width errors of 50%, and on no published specimen (plan sections 5.3 and 17). It is the last Gate 4 work item.
- **Dynamic sample sheets stopped.** The owner asked whether finishing all 76 photos was needed. It was not: the benchmark had decided, and every real cut-out reaches the owner on a review sheet, so the run was stopped after 36 photos.
- **Navigation.** The form stays unlinked and `noindex` until hosted intake opens; the header's Contribute item arrives with the `/contribute` landing page in Gate 7 (plan section 4.1).
- Committed locally; nothing was pushed.

### Verification for 0.54

- `pnpm check` passed: 457 tests in 64 files. New: the checks and policy on synthetic masks (`cutout.test.ts`: clean, rough edge, light background, edge, a mirror image found at its contact line, nothing found), the package-mode pipeline from cached planes without Python (`cutout-pipeline.test.ts`: as is, rough edge, retake then the owner's choice, no mirror line), and IMG-CUTOUT firing cases in the registry.
- `pnpm build` passed. Playwright, Chromium, `--retries=0`, the submission journeys against the build: 9 passed; "rules block impossible answers" ran past its 30 s limit while another project's processes kept the load average near 40, and passed alone with a 120 s limit in 50 s.
- `pnpm submissions:cutout-setup` with `SKULL_CUTOUT_PYTHON` and `SKULL_CUTOUT_MODELS` pointing at the environment and models downloaded here: requirements satisfied, every model checksum verified.
- End-to-end dry run (`--dry-run`) of a test package with two photos of the unpublished raccoon dog 3 on velvet: Dynamic took 519 s and 234 s, lite 48 s and 36 s (CPU limited to 63%, 13.5 GB of swap in use); both cut-outs clean; the media declaration records `birefnet-dynamic@2803060`; the rules re-ran on the cut-outs' exact outlines without new findings; the review sheet shows the original, as is and rough edge.
- A hare lateral on glass, with its planes seeded from the benchmark's maps: ingest stopped before writing anything, with the reflection tip and the review sheet; with `--cutout lateral=reflection-cut` it went on, IMG-CUTOUT warned, and the sheet shows the reflection removed at the contact line.
- Not verified yet: the Linux and Windows pins in `requirements.txt` and processing time on GitHub's runners (Gate 5).
- MEAS-PHOTO: firing and passing cases in the registry tests (a swapped length and width, a height far from the lateral shape, an automatic cut-out re-measured by processing, a matching dorsal photo, an estimated outline), and the round trip over the 19 published specimens now also requires no MEAS-PHOTO finding.

## 0.53 Gate 4: the porpoise ingested, diagram fixes and the cut-out spike (2026-12-04)

- **First real ingest.** The owner re-saved `SUB-0B4EFACJX6` with the Neonate age class, and `pnpm submissions:ingest agent_context/specimen_upload_system/SUB-0B4EFACJX6.zip` wrote `TAX-0016` *Phocoena phocoena* (Harbour porpoise, Marsvin; Cetacea, Phocoenidae; GBIF 2440669, `EXACT` at 100), `SPEC-0019` and its six WebP masters. The two acknowledged MEAS-RANGE warnings (interorbital and postorbital widths of 98 mm against 8–33 mm for the collection's mammals) are expected for a cetacean. The collection now has 16 taxa, 19 specimens and 110 photographs, and the Home field's three arrangements include the porpoise without any curation.
- **Tests that pinned the collection.** Ten test files asserted the published counts; they now state the new ones. The golden ingest cases instead run against a fixed baseline (`goldenBaseline` in `tests/fixtures/submissions/repository.ts`: the 15 taxa and 18 specimens they were written against), so a newly ingested specimen no longer shifts the IDs their files are named by. The round trip over the published collection now covers the porpoise too: its record is reproduced from form answers like the other 18.
- **Owner feedback on the measurement diagrams.**
  - *Arrows hard to see on bone* (cranium, rostrum, postorbital and interorbital widths, mandible body height): every measurement drawing now carries `--measurement-outline`, a dark drop-shadow outline of about 1.5 CSS pixels, so brass (the form) and pale lines (the Measurements page) read on bone and stay unchanged on the dark stage. A CSS filter on an inner SVG element is not supported everywhere, so the form's figure became two stacked SVGs with one viewBox: the photograph and the drawing. The large figure's dashes are longer and 2 px wide so they keep a brass core inside the outline. Forced-colors mode drops the outline.
  - *Condylobasal length missing its anterior dashed line:* the line was removed on purpose in the owner's Measurements-page review of 2026-08-31, because measurements 1 and 2 share that landmark and the page draws one shared line. The registered geometry stays as reviewed; a figure that shows one measurement alone now borrows the shared line from its own end to the landmark (`standaloneExtensions`). The same applies to the lower cheek tooth row (11), which ends on the lower tooth row's (10) posterior line; the form does not show 11, but the Measurements page's detail would.
- **Cut-out spike (plan section 6.2).**
  - *Benchmark:* 28 owner photos paired with the owner's own cut-outs, scored at 2,048 px, with the outline and removed bone weighted most, as the owner asked. It lives in ignored `.staging/cutout/`.
  - *Downloads (approved):* BiRefNet lite, lite-2K and general, BEN2 Base and `onnxruntime-node` (1.23.2, the last release with an Intel Mac binary), 1.7 GB of models in ignored `.staging/cutout/models/`.
  - *Leader:* BiRefNet general on the full frame. On the 18 aligned pairs: IoU 0.992, bone kept 0.999, outline F 0.961 (colour key 0.563, lite 0.835, BEN2 0.746), about 21 s per photo. Crop-then-refine did not help; lite-2K took 755 s per photo; BEN2 drops most thin bone.
  - *Failures* are glass reflections and stands kept as foreground, not lost bone. Edge contact, model disagreement and a mirror check flagged all 12 photos that kept more than 5% background. A safe fallback (two models combined, widened 4 px) kept 100% of bone in the median photo.
  - The owner's BiRefNet Dynamic is not yet scored (PyTorch weights only). A sample sheet of all 76 original photos cut out by BiRefNet general is in ignored `.staging/cutout/samples/` for the owner's sign-off.
- Committed locally; nothing was pushed.

### Verification for 0.53

- `pnpm submissions:ingest … --dry-run`, then the real ingest; the ingest's own content build passed with 19 specimens. The new specimen page renders in the dev server with Neonate, 180 days, Fanø and Marsvin.
- `pnpm check` passed: 441 tests in 62 files. New unit tests: the borrowed landmark lines for measurements 2 and 11, and that no other measurement changes.
- Playwright, Chromium, `--retries=0`, against `pnpm build`: the full suite ran with 114 passed, 1 skipped and 10 failed, all ten pinned to the 18-specimen collection (catalog, Home and map counts, and the 200 mm length filter, which now also finds the 218 mm porpoise). After updating them, the catalog, Home and map files passed (54 tests). The submission and methodology journeys passed unchanged with the restructured diagram figure.
- In the browser pane, at 1× and with the page zoomed 2×: cranium width and postorbital constriction outlined on bone in the form's large figure and thumbnail; condylobasal length with both dashed lines; the Measurements page's dorsal widths 13–15 readable; no console errors.

## 0.52 Gate 3 complete: owner feedback, country borders and acceptance (2026-12-04)

- **Acceptance.** The owner entered one real specimen at `/contribute/submit`, a harbour porpoise (`SUB-0B4EFACJX6`: six cut-outs, fourteen measurements, maceration over a winter), and accepted the gate on its evaluation instead of three specimens. Its dry-run ingest (`--source collection`) passes: a new taxon `TAX-0016` *Phocoena phocoena* from the GBIF match, `SPEC-0019` with six WebP masters and default calibrations, and two acknowledged MEAS-RANGE warnings (interorbital and postorbital widths of 98 mm against the class's 8–33 mm; a porpoise skull is broad, and no cetacean is published yet). As the owner asked, the package is ingested for real at the start of Gate 4. A new Playwright journey covers the bird and family-level cases (below).
- **Found by the dry run and fixed** (`307e4bb`): iNaturalist writes common names in title case, so the porpoise would have become "Harbour Porpoise", with alt texts reading "harbour Porpoise skull". `collectionCommonName()` converts title-case names to the collection's sentence case (keeping possessives, abbreviations and place adjectives); the picker and ingest both use it, and a reviewer's spelling still wins.
- **Owner feedback on the form, implemented:**
  - *Question titles* use the display serif at 1.3rem, and a hairline closes each question; dependent follow-ups (a description after "Yes", a time after a method, the age evidence) stay attached behind an indented rule. The line is a bottom border because a fieldset draws its top border through its legend.
  - *Step 1:* Change sits at the top right of the chosen-animal card, and "Not sure of the species?" with its broaden buttons sits on one row under a hairline. Collection taxa show the default specimen's lateral photo, cropped to the skull's bounding box, in the results and on the card.
  - *Step 2:* photo slots side by side share a CSS subgrid, so they start level whatever their instructions' length; tall photos are letterboxed in a fixed 3:2 well instead of stretching the slot over its details; the several-photos tray shows a thumbnail of each file, decoded one at a time at thumbnail size.
  - *Step 3:* each mammal measurement shows a "Where to measure" thumbnail of its `/methodology` diagram with only that measurement drawn in brass; pressing it opens the diagram large with the definition (`3e5a30a`). Always visible and opened on press, because phones have no hover.
  - *Step 4:* a Neonate age class (newborn, hatchling or unborn young) before Juvenile, in the shared criteria, the schema-8 enums, the specimen guides and the catalog's age order.
  - *Step 5:* the map picker uses the detailed Standard style; "About 100 km" joins the precision options; choosing a precision zooms out until its circle fits. Found while testing: the precision circle was never drawn with the Standard style, because `isStyleLoaded()` reads false again while a detailed style loads tiles; the circle is now applied when its source exists.
  - *Step 6:* cleaning times take a unit (days, weeks or months; hours or days for whitening). Ingest converts to the record's days or hours; months use the average month, round to whole days and are always approximate. Drafts and packages saved with the old day/hour answers still read (`646cdbf`).
- **Point outside the country** (`af71c55`). With the owner's approval, Natural Earth's public-domain 1:50m admin-0 countries (version 5.1.1, 0.8 MB) were downloaded to ignored `.staging/borders/`. `pnpm submissions:borders` simplifies them into the reviewed `content/submissions/country-borders.json` (237 countries, 39k of 100k vertices, 0.5 MB); the content build writes one file per code for the form, which fetches only the chosen country. The new warning LOC-OUTSIDE fires for a pin more than 25 km (or its precision radius) outside the chosen country, and offers swapped coordinates or a lost minus sign as a one-click fix when either lands inside. Found while testing: edges on the far side of the globe folded into a line through the pin (western China came out 396 km from the United States); they are now skipped. Licence notice in `licenses/Natural-Earth-public-domain.txt`.
- **Answer labels.** The owner accepts the draft labels in `src/domain/vocabulary/` for now and will adjust them as weak points or missing categories show.
- The registry has 50 rules: 29 blocking, 16 warnings, 5 tips (ruleset `rules-67f14409`).
- Committed locally in `307e4bb`, `646cdbf`, `95044e4`, `3e5a30a`, `af71c55` and the closing test-and-documentation commit; nothing was pushed.

### Verification for 0.52

- Dry-run ingest of the owner's porpoise package before and after every change, including after the duration rename (its `defleshing_days` still reads as 180 days).
- `pnpm check` passed: formatting, lint, media and content validation, typecheck, 439 tests in 62 files and the invalid fixtures. New unit tests: common-name casing; cleaning-time conversion; legacy duration answers in drafts; border geometry (holes, buffers, the antimeridian, corrections); the shapefile and dBASE readers on generated files; simplification; the preferred diagram for every linked measurement; LOC-OUTSIDE firing and passing cases, its swap and minus-sign fixes; and no LOC-OUTSIDE finding for any of the 18 published specimens.
- Playwright, Chromium, `--retries=0`, against `pnpm build` (`/contribute/submit` still prerendered as static): the full suite passed, 124 passed and 1 skipped as before. New journeys: a razorbill broadened to the family Alcidae through a stubbed GBIF match, with the Neonate class, swapped coordinates caught by LOC-OUTSIDE and fixed in one click, cleaning times in months and weeks, a saved package and a dry-run ingest that writes `alcidae-indet`, `age_class` neonate, 152 approximate defleshing days and a 100 km radius; and a measurement diagram that opens and closes with axe checks. The first run caught the diagram button changing its name when opened; it now keeps "Where to measure" and states its state with `aria-expanded`.
- In the browser pane against the dev server: skull thumbnails, the chosen-animal card, separators, aligned photo slots measured level (701/701, 1121/1121, 1571/1571 px), a 2,133 × 3,200 px photo letterboxed, tray thumbnails, the duration unit saved as `{ value: 5, unit: "months" }`, Neonate, the Standard map with 25 km and 100 km circles, the diagram panel, a 375 px phone without horizontal overflow, LOC-OUTSIDE for Sweden and its swap fix.

## 0.51 Gate 3: the submission form in package mode (2026-12-02)

- **`/contribute/submit`** is built: one client island (`src/features/submission/`) with the seven question steps and Review from the plan's section 4.3. It is a preview: unlinked from navigation, `noindex`, absent from the sitemap, and it saves a `.zip` for `pnpm submissions:ingest` instead of sending anything.
  - **Drafts.** Answers are saved in `localStorage` after a 400 ms pause and at once when the page is hidden or closed; photos and previews go to IndexedDB. Several drafts can coexist, resume from a list, and "Start the next specimen from this one" copies the animal, place, date, preparation and credit, but not photos, measurements, biology or consents.
  - **Taxon picker.** Collection taxa match instantly and offline. iNaturalist names follow after a pause (Danish names included, Creative Commons thumbnails only), and every chosen name is confirmed with GBIF v2, with synonyms re-matched under the accepted name. "Use the genus …" and "Use the family …" broaden a choice in one click; "I can't find it" records a name for the curator.
  - **Photos.** A Web Worker reads the header first (real format, animation, a 60-megapixel decompression guard, HEIC message), then decodes once, normalizes, fingerprints, measures quality and encodes the package copy. A main-thread fallback serves browsers without `OffscreenCanvas`. Findings, including the calibrated quality rules and duplicate checks, appear in each slot.
  - **Measurements** follow the class profile with the reviewed `/methodology` definitions in ⓘ and one-click unit conversions. The **map picker** loads MapLibre only on request; typed or pasted coordinates are the keyboard path, and the note states that the pin is public where placed (Q2).
  - **Review** shows the completeness meter, an error summary that receives focus and links to each answer, warning acknowledgements with notes, and per-step summaries. Saving stays locked while anything blocks.
- **CSP.** `/contribute/submit` gets its own policy: iNaturalist, GBIF and OpenFreeMap for `connect-src`, iNaturalist's photo hosts for `img-src`, and `worker-src 'self' blob:`. No other route changes.
- **Found and fixed while building.** Pruning empty answers stripped the GBIF match's required `null` fields, which would have made a new-species package fail to save. A reload within 400 ms of a change could lose the newest answer; the draft now also saves when the page is hidden or closed.
- **Spikes recorded** in plan section 17: iNaturalist's API practices and the upload codec (cut-outs as lossless PNG, median 2.6 MB at 3,200 px; other photos as JPEG at 0.92, median 1.2 MB at 4,096 px).
- Committed locally; nothing was pushed.
- **Still open for Gate 3.** The point-outside-country warning needs public-domain Natural Earth border data, which needs the owner's approval to download. The owner's acceptance is to enter at least three real specimens (one mammal, one bird, one genus- or family-level) and ingest them locally.
- The local preview launcher cannot run the dev server from the Documents folder (it hangs on file access); a dev server started from a terminal works, and the browser pane attaches to it.

### Verification for 0.51

- Playwright, Chromium, `--retries=0`, against `pnpm build`: eight submission journeys passed: keyboard-only completion with axe on every step and a package that `pnpm submissions:ingest --dry-run` accepts; draft restore with photos; the focused error summary and its links; nine blocking rules reached through the form; a warning acknowledgement that travels in the package; GBIF confirmation of a new species with stubbed name services; a 375 px phone without horizontal overflow; the no-JavaScript message. The release test checks the new CSP and that no other route gains its origins.
- Unit tests for drafts (pruning, batch copy, parsing, step lookup), decimal input, collection search and Danish-letter folding, and GBIF resolution of synonyms.
- `pnpm check` passed: formatting, lint, media and content validation, typecheck, 409 tests in 58 files, and the invalid fixtures. `pnpm build` prerendered `/contribute/submit` as static. The full Playwright suite passed against the build (122 passed, 1 skipped as before), and the submission and release journeys passed again on the final build.
- In the browser pane: Danish search ("ræv"), GBIF confirmation of *Vulpes pallida*, the worker loading as its own chunk, IMG-DUP-PUBLISHED on a published photo, IMG-FRAMING on a cropped synthetic photo, the unit conversion, and a degrees-minutes pin on the map.

## 0.50 Gate 3: photo-quality calibration and form building blocks (2026-12-02)

- **Calibration.** The owner's 116 cut-outs and 76 unedited photos, each also degraded 13 ways (blur, exposure, colour casts, cropping, shrinking, composite backgrounds), calibrated four new photo rules. The pure `src/domain/submissions/photo-metrics.ts` measures them; the thresholds are in `content/submissions/rules-config.json`:
  - IMG-SHARP (warn): blur inside the subject above 0.58;
  - IMG-EXPOSURE (warn): more than 5% of the subject clipped, or its brightest 2% darker than luma 150;
  - IMG-FRAMING (warn): the subject touches more than 0.5% of the border;
  - IMG-CAST (tip): the subject's colour more than 12 CIELAB units from the bone tone.
- Every owner cut-out and every published photograph passes; the degraded copies warn as plan section 17 records. The rules apply to cut-outs only for now: on photos with a background, the outline estimated from the border colour took in stands, plates, paper and velvet, so the statistics mostly measured the background. They will apply to those photos once Gate 4's automatic cut-out gives an exact outline. IMG-BACKGROUND moves to Gate 4 for the same reason.
- **Ingest** recomputes the subject size and quality statistics with Sharp (`analysePhotoBytes`), so a package's values are never trusted. New command `pnpm submissions:photo-report [--dir <folder>]` reports how many photos each rule would flag, for recalibration.
- **Form building blocks**, pure and tested: a header reader (real format, size, alpha, animation, HEIC; EXIF orientation and capture date, never GPS), a pasted-coordinate parser (decimal, hemisphere letters, degrees–minutes–seconds), the iNaturalist autocomplete adapter, and collection-taxon summaries built from the compiled collection, tested equal to ingest's. The `/methodology` link map moved from the comparison workbench into `src/domain/methodology/links.ts` for reuse.
- iNaturalist's API practices, read 2026-12-02: about one request a second and 10,000 a day, a custom User-Agent recommended where the environment allows it (browsers do not), HTTP 429 when exceeded; CORS allows any origin. Photo licences vary per photo, so the picker shows only Creative Commons photos, with attribution.
- The registry now has 49 rules: 29 blocking, 15 warnings, 5 tips.

### Verification for 0.50

- `pnpm submissions:photo-report`: 104 published photos, 0 flags from the four rules (blur 0.19–0.55; clipped at most 3.3%; highlight level at least 174). The owner's 116 cut-outs: 0 flags (blur at most 0.53). The 76 unedited photos: reported as waiting for Gate 4.
- Unit tests: rule firing and boundary cases (including a published-maximum boundary for each threshold and an estimated-outline photo that must not warn), metrics on synthetic images and on three published photographs, a published photograph blurred at σ = 3 that must warn, header reading on generated JPEG, PNG and WebP files and handcrafted animated and HEIC headers, 25 coordinate formats, iNaturalist responses recorded on 2026-12-02. The header reader also agreed with Sharp on all 192 owner photos, including EXIF rotation.

## 0.49 Gate 3 started: owner decisions Q1 and Q2 (2026-12-02)

- **Q1, incomplete skulls.** The owner chose to record the greatest length of what remains as skull length. Every published lateral photo therefore keeps its calibration, and comparison shows a fragment at its true size. The form's "can't be measured" escape and its blocking rule MEAS-ESCAPE are removed, along with ingest's refusal. Reference ranges now leave out Poor and Fragmentary skulls (none are published yet, so the ranges are unchanged). MEAS-RANGE warns them only above the range, and the new tip MEAS-REMAINING asks for a condition description that says what is missing. The registry has 45 rules: 29 blocking, 12 warnings, 4 tips.
- **Q2, map pins.** No snapping: the pin is published where the person placed it, as on iNaturalist, and the precision chip remains its uncertainty radius. Ingest already did this; the data model's location policy and the plan now say so, and the form will state it beside the map. Threatened-species generalization (P7) is unchanged.
- **Calibration photos.** The owner supplied 116 background-free PNG cut-outs and 76 original JPEGs with backgrounds in ignored `agent_context/photo_quality_checks/`, for calibrating the photo-quality rules.
- **Documentation cleanup queued.** The owner asked for a restructure of the outdated root `docs/` files and the agent workflow after all submission gates. It is recorded in the [plans index](plans/README.md).

### Verification for 0.49

- `vitest run src/domain/submissions`: 146 tests passed, including new cases for MEAS-REMAINING, a fragment below the range (no warning), the same value on a complete skull (warning), a fragment above the range (warning), and a fragmentary skull without a length (still required).

## 0.48 Gate 2: the submission domain (2026-12-01)

- Gate 2 of the submission plan is complete. The contract is in [content data model](content_data_model.md) section 20; the plan's sections 5, 12, 13, 16 and 17 record the choices and evidence.
  - **Domain.** `src/domain/submissions/` is pure, with no I/O, so the browser, the intake server and the scripts can share it. It holds:
    - the versioned payload schema and the reviewable proposal (no personal data);
    - the field registry with tiers, profiles, guidance keys and the completeness meter;
    - 45 rules (30 blocking, 12 warnings, 3 tips) with stable IDs and an evaluator that matches acknowledgements;
    - the state machine with idempotent repeats and retry-from-origin;
    - submission IDs, stable-ID allocation and slugs, and HMAC-signed status tokens with key rotation;
    - package reading and writing, and the pure ingest function.
  - **Thresholds.** They live in `content/submissions/rules-config.json`. Its schema lets only definitional part–whole relations block (today only prepared skull mass ≤ body mass). The ruleset identifier is a hash, so any edit changes it.
  - **Vocabulary.** `src/domain/vocabulary/` holds the age and condition criteria, moved unchanged out of `RecordGuides`, which now renders from it with byte-identical HTML. It adds draft form labels and a fixed list of 249 ISO country codes plus `XK`.
  - **Generated inputs.** The content build writes reference ranges and fingerprints of all 104 published photographs to `.generated/`, caching fingerprints by file hash.
  - **Package mode.** `pnpm submissions:ingest <package.zip>` re-reads each photo with Sharp, re-runs every rule, writes records and WebP masters through the shared `writeSpecimenMaster` (now also used by `pnpm media:process`), validates with the full content build, and removes what it wrote on failure. New dependency: fflate 0.8.3 (MIT, already in the lockfile through another package), for ZIP files in browser and Node.
- **Moved out of Gate 2.** The pixel-statistics photo rules and the country-border check go to Gate 3. Threatened-species coordinate generalization (P7) goes to Gate 5; until then, ingest refuses a fine community location for a threatened species.
- **Found while implementing; owner decisions needed before Gate 3:**
  - **Q1.** A skull marked "can't be measured" cannot publish, because every published lateral photo needs a calibration against skull length. Ingest refuses such records for now.
  - **Q2.** Whether to snap a contributor's map pin to the chosen precision.
  - Both are in plan section 16 with recommendations.
- Also corrected: the architecture technology table still described "two CSVs" after Gate 1; it now names the per-record JSON files.

### Verification for 0.48

- **Unit tests.** 147 new tests across 10 files:
  - every rule has at least one firing case, plus boundary cases (92 cases);
  - golden files in `tests/fixtures/submissions/ingest/` for four ingest cases (owner's mammal on an existing taxon; new community species entered under a synonym; new genus-level bird; family-level bird with curator edits), each compiled together with the real collection;
  - ID allocation after reserved IDs, linking a GBIF match to an existing taxon, the curator's taxon override, and eight refusals;
  - a round trip that turns each of the 18 published specimens back into form answers: none meets a blocking rule, and ingest reproduces each canonical file except the fields the form cannot express;
  - fingerprint separation on the real photos;
  - the state machine, tokens (tampering, expiry, purpose, rotation), packages (refusals and byte-identical output), and vocabulary consistency with the canonical enums.
- **Fingerprint evidence.** Distinct published photos are at least 25 of 256 bits apart. Re-encoded, resized, mirrored and padded copies stay within 19 bits, which sets the block distance at 10 and the warning distance at 20.
- **Package smoke test.** A package with a synthetic transparent photo ingested end to end as a new *Corvus* sp. taxon and specimen, and the content build passed with 19 specimens; those files were then deleted. A package whose photo had opaque corners failed media validation, and the command removed all five files it had written and the new media folder.
- **Checks.** `pnpm check` passed: formatting, lint, media and content validation, typecheck, 344 tests in 51 files, and four invalid fixtures. `pnpm build` prerendered 88 routes. Chromium with `--retries=0` passed the exhibit guide journey and the no-JavaScript exhibit journey.
- Committed locally; nothing was pushed.

## 0.47 Gate 0 complete: image-transformation reading (2026-12-01)

- The owner read the Vercel Usage dashboard: **396 of 5,000 image transformations** in the current period (the last 30 days), with a daily peak of about 100. That is about 8% of the Hobby cap.
- There is headroom for now. The last production warm-up created about 16 variants per photograph (1,639 for 104), so the remaining ~4,600 transformations would cover roughly 290 new photographs, or about 48 six-view specimens, in one month. This is an estimate from that warm-up, not a measured limit. The plan's decision stands: Gate 6 removes runtime transformations before public launch.
- This was the last open Gate 0 item, so Gate 0 is complete. The plan's sections 2.2, 13, 15 and 17 and the plans index record the reading.
- Documentation only. Committed locally; nothing was pushed.

## 0.46 GBIF v2 taxonomy adapter; Gate 1 complete (2026-12-01)

- `pnpm taxonomy:refresh` now uses GBIF's `/v2/species/match`, because GBIF documents the v1 endpoint as deprecated. It goes through a pure adapter, `src/domain/taxonomy/gbif.ts`, which Gate 3's taxon picker can reuse. The query sends the local rank, `kingdom=Animalia` and the class as hints.
- **Snapshot version 2.** New snapshots are `schema_version` 2. They keep the v1 `match` fields the compiler compares and add a synonym's accepted usage and the IUCN Red List category, which the submission review needs for threatened-species flags. The 15 existing version-1 snapshots stay valid evidence and were not re-queried.
- **Live check.** A dry run for TAX-0006 matched *Larus* `EXACT` at confidence 100 with the hints. Without them, v2 returns `HIGHERRANK` at 92. Nothing was written.
- With this, Gate 1 of the submission plan is complete: schema 8, family-level taxa and the v2 adapter.

### Verification for 0.46

- Six adapter tests use trimmed responses recorded from the live API on 2026-12-01: an exact species, a synonym, a family, no match, the query URL and snapshot validation.
- Formatting, ESLint (excluding `.claude/**`), `pnpm validate:content`, `pnpm typecheck`, `pnpm test` (197 tests in 41 files) and `pnpm test:fixtures` passed. No route or rendering changed, so no browser journeys were run.
- Committed locally; nothing was pushed.

## 0.45 Family-level taxa (2026-12-01)

- Gate 1, second part (plan section 7.3, owner decision OD3). A taxon identified only to family uses rank `family` and qualifier `indet`. It has no genus, its scientific name is the family name, and it uses the reserved slug `{family}-indet`. The compiler enforces all four rules and the `Laridae indet.` crosswalk spelling. `indet` is rejected on any other rank.
- **Display.** One shared formatter (`scientificIdentificationParts` and `formatScientificIdentification` in `src/domain/content/display.ts`) replaced four copies of the `sp.` logic: exhibit, cards, breadcrumbs, the 3D exhibit, the tree drawer, search documents and map records. A family-level name reads "Laridae, genus undetermined" in roman type. The drawer's secondary line now uses the formatter too, so it reads "Gavia sp." instead of "Gavia". The compact surfaces that italicize the whole formatted name are recorded as a Gate 7 item.
- **Tree and counts.** A family-level lineage ends at the family. The drawer, the no-JavaScript list and the family rank page list the taxon directly under its family, and no genus node includes it. The catalog counts report `familyLevelRecords` separately, so the Home "Published species" figure counts only species and subspecies; it is unchanged at 13.
- No current record is family-level. The equivalence check against v1.2.0 still passes unchanged.

### Verification for 0.45

- Formatting and ESLint (excluding `.claude/**`, section 0.44), `pnpm validate:media`, `pnpm validate:content`, `pnpm typecheck`, `pnpm test` (191 tests in 40 files) and `pnpm test:fixtures` (four fixtures, 16 expected diagnostics) passed. The new tests cover:
  - the compiler rules for family-level taxa;
  - a catalog parity test, in which a family-level gull identification sits beside *Larus* sp. in the tree, list, family page, search and map;
  - the roman rendering.
- `pnpm build` prerendered 88 routes.
- Chromium against that build, with `--retries=0`: the catalog, exhibit, Home and 3D viewer journeys passed (55 passed, 1 skipped by design, 11.0 minutes). The drawer's new `sp.` text and the exhibit identification badge rendered without regressions.
- Committed locally; nothing was pushed.

## 0.44 Schema 8: per-record canonical sources (2026-12-01)

- Gate 1, first part, of the submission plan. [ADR 0017](decisions/0017-per-record-canonical-sources.md) records the format decision, and the [content data model](content_data_model.md) sections 3, 5, 6 and 13 hold the contract.
  - **Record files.** The two CSVs are now one JSON file per record: `content/taxa/TAX-####.json` and `content/specimens/SPEC-####.json`. A file states only what is recorded, and the schema rejects explicit defaults. Recorded measurements sit in a `measurements` object as `{ value, status }`; the taxon's class profile decides whether an omitted measurement compiles to `not_recorded` or `not_applicable`. Dates state their precision by their format, and preparation methods decide when a duration is not applicable.
  - **Loader.** `scripts/lib/records.ts` converts each file to the flat field map the compiler already validated. The build, media validation, fixtures, taxonomy refresh and Phase 6 audit all read through it.
  - **New fields.** Specimens gain `record_source`, `submission_id`, `contributor_credit`, `identification_confidence` and `identified_by`; the confidence moved from the taxon, so it has one source of truth, and the exhibit badge reads the specimen. Also new: the rights value `contributor_licence_v1`, the acquisition source `purchase`, and media declaration schema version 4 with `cutout_source`, `cutout_method` and `quality`. All 104 assets are `curator` cut-outs.
  - **Community rules.** The compiler blocks a community record without a valid unique submission ID, contributor credit and contributor licence. It also blocks a collection record with a contributor credit or a non-reserved rights value.
  - **Spreadsheet views.** `pnpm content:table` writes read-only views to `.generated/tables/`. The one-off `migration:prepare` tool is retired, because it produced a proposed CSV that no longer has a target.
- **Migration.** `scripts/migrations/schema-8-records.ts --from cd05c9f` reads both v7 CSVs from Git and fails if any value lacks a source form. Each existing specimen became a `collection` record identified by the curator, with its former taxon's confidence: `high`, or `unassessed` for *Gavia* sp. and *Larus* sp.
- **Equivalence.** A comparison script, kept in the session scratchpad, compared a content build from the new files with the v1.2.0 build. The compiled collection, media manifest, search documents, public search index and map records were identical, apart from the schema version (7 → 8) and the new fields. The models, Home media, measurement reference, comparison reference and preparation guide artifacts were byte-for-byte identical. The search index now carries three short image provenance fields per document, about 5 KB before compression.

### Verification for 0.44

- Formatting of every tracked and new file passed. ESLint passed with `--max-warnings=0`, excluding `.claude/**`: plain `pnpm format:check` and `pnpm lint` also scan a stray local Git worktree at `.claude/worktrees/happy-tu-20097a` (branch `agent/dependabot-batch-2`, already merged), whose generated files fail both. It is not part of the repository. The owner removed that worktree later on 2026-12-01 (the branch itself is kept); plain `pnpm format:check` and `pnpm lint` then passed.
- `pnpm validate:media`, `pnpm validate:content` (15 taxa, 18 specimens, 4 expected missing-frontal warnings), `pnpm typecheck`, `pnpm test` (188 tests in 39 files, including every committed record matching the canonical serializer, the Prettier-stable serializer, the omission defaults and the table export) and `pnpm test:fixtures` (three fixtures, 12 expected diagnostics) passed.
- `pnpm build` prerendered 88 routes, as before.
- Chromium against that production build, with `--retries=0`: all 72 exhibit, catalog, map and comparison journeys passed in 3.5 minutes, including their axe checks. The Home, methodology, 3D viewer, preparation and release specs were not run for this data-layer change.
- Committed locally; nothing was pushed.

## 0.43 Specimen submission plan approved (2026-12-01)

- The owner approved [the specimen submission plan](plans/specimen-submission-system.md) as written, which confirms the recommendation for every proposal P1–P12. The confirmed proposals include:
  - one JSON file per taxon and specimen;
  - the zero-cost constraint;
  - a free project mailbox for email;
  - email confirmation with 12-month contact retention;
  - contributor terms that leave copyright with the contributor;
  - off-Git media with pre-generated variants before launch;
  - 10 km coordinates for threatened species;
  - `purchase` as an acquisition source;
  - "Community specimen" wording;
  - specimen-level identification;
  - "Laridae, genus undetermined" with `laridae-indet`;
  - warning-only plausibility.
- [ADR 0016](decisions/0016-reviewed-community-specimen-submissions.md) is Accepted. The plan, plans index, ADR index, backlog entry and `AGENTS.md` now say the feature is approved and in implementation. The approval still does not authorize external accounts, storage, secrets, opening the form, pushing, merging or deploying.
- **Gate 0 open item (resolved in section 0.47):** the monthly image-transformation count was not read yet, because the Vercel connector returned 403 for the `rasmus-allesoee` scope. The owner read it later the same day: 396 of 5,000.
- Documentation only. Committed locally; nothing was pushed.

## 0.42 Specimen submission system planned (2026-11-30)

- The owner asked for one submission system, used identically by the owner and external contributors, to replace the hand-edited taxa and specimen CSVs (121 columns, about 65 of them derivable) and to add a public contribution page. The brief is in ignored `agent_context/specimen_upload_system/new_user_specimen_upload_page.md`.
- The owner decided four questions: one-click review of every submission (OD1); hybrid photo rules, where technical rules block and quality rules warn and go to review (OD2); a balanced required set with family as the minimum identification (OD3); and any mammal or bird (OD4).
- `docs/plans/specimen-submission-system.md` (Proposed) covers the form, the shared rule registry, measurement plausibility from the collection's own ranges, automatic background removal, a hosted intake on the existing Vercel project with a private Blob store and a private GitHub review repository, automatic public pull requests after approval, schema version 8 (per-record files, community provenance, specimen-level identification, family-level taxa), privacy and retention, and gates 0–9. A local package mode (Gate 3) removes CSV editing before any backend exists. Proposed [ADR 0016](decisions/0016-reviewed-community-specimen-submissions.md) records the backend boundary change.
- Found while planning, independent of this feature: Vercel Hobby allows 5,000 image transformations a month and blocks image optimization for 30 days beyond that. The last production warm-up created 1,639 variants for 104 photographs, so collection growth could stop thumbnails. Gate 0 reads the current usage; Gate 6 removes the dependency. GBIF's documentation also labels the v1 Species API, used by `taxonomy:refresh`, as deprecated; Gate 1 moves the adapter to `/v2/species/match`.
- The root `.gitignore` now ignores the whole `agent_context/` folder, so new local context stays untracked; already-tracked context files are unaffected.
- Documentation only; no code changed. Committed locally on `agent/specimen-submission-system`; nothing was pushed.

## 0.41 Second Dependabot batch (2026-11-30)

- `agent/dependabot-batch-2` combines Dependabot #39 (sharp 0.35.5), #40 (jsdom 31.0.1, major), #41 (MapLibre 6.20.0), #42 (`@testing-library/jest-dom` 8.0.0, major) and #45 (the development-tooling group: Playwright 1.65.1, axe-core 4.14.1, Prettier 3.10.1, Tailwind 4.3.5, Vitest 5.1.2, Wrangler 4.168.0, `@types/node` 24.19.4 and others). Each branch is merged with `--no-ff`, so GitHub closes the pull requests that are still open as merged. The lockfile is regenerated once. #38 was superseded by #45 before this review. Dependabot then closed #45 unmerged when #46 replaced its group with the monthly "minor-and-patch" group; its commit is still included. If Dependabot opens a grouped pull request in place of #39 and #41, this branch covers it.
- jest-dom 8 only drops Vitest below 5. jsdom 31 changes the optional canvas backend to `@napi-rs/canvas`, the CSS engine and blocking-script parsing. The unit tests use neither a canvas backend nor the `JSDOM` constructor, and pass unchanged. MapLibre 6.19 removed its internal `Transform` classes, which the map code never touched.
- `allowBuilds` now lists only the three packages that run install scripts: esbuild 0.28.2, unrs-resolver 1.12.2 and workerd 1.20261123.1. Wrangler 4.168 brings that workerd, and a frozen install otherwise fails with `ERR_PNPM_IGNORED_BUILDS`. sharp 0.35.5 and Tailwind oxide 4.3.5 ship no install script and need no entry. The entries for versions no longer in the lockfile were removed.

### Verification for 0.41

- `pnpm install --frozen-lockfile` passes and runs only the workerd postinstall.
- `pnpm check` passed: formatting, lint, media and content validation, typecheck, 178 unit tests in 37 files and the six expected invalid-fixture failures. The production build prerendered 88 routes.
- Chromium against that production build, after warming it (80 sitemap pages, 1,639 image variants, no failures), with `--retries=0`: 114 of 115 journeys passed in 14.4 minutes, including all 24 map journeys on MapLibre 6.20 and every axe check on axe-core 4.14.1. The preview-only selected-point journey is skipped by design. Playwright 1.65.1 needs Chromium build 1255, so run `pnpm exec playwright install chromium` locally first.

## 0.40 v1.2.0 release (2026-11-30)

- #43 merged `agent/specimen-3d-viewer` into `main` with a merge commit, `6d986d5b1003c78fc112afb39c9bd6c5f7165eed`, after its CI passed: quality, build and browser smoke in 13m13s, including full-model loads from the Cloudflare host, plus the Vercel preview. The first preview had failed on the `docs/licenses` path (section 0.39). The [v1.2.0 release](https://github.com/Rasmus-allesoee/skull_website/releases/tag/v1.2.0) targets that commit.
- Production verification on `https://skullwebsite-xi.vercel.app` after Vercel reported success:
  - Home, `/3d`, `/3d/MODEL-0001`, the red fox specimen page, its viewer and embed, and `/species?models=1` returned 200. `/3d` lists five model cards, Home links to `/3d`, and the sitemap has six 3D URLs.
  - The embed's CSP `connect-src` allows only `'self' blob: https://skull-collection-models.skull-collection.workers.dev`.
  - The red fox GLB downloaded in full (16,802,512 bytes) with `Access-Control-Allow-Origin: *` for the production origin.
  - In the in-app browser, **Load 3D model** on the live red fox viewer reached `ready` from the Cloudflare host in about 1.8 s, with no console errors, and rendered the skull.
- Dependabot opened #38–#42 after #37 changed its configuration; they are left for separate review.

## 0.39 Dependency updates and label-in-name accessibility (2026-11-30)

- #37 combines Dependabot #30 (Zod 4.6.5), #31 (MapLibre 6.11.2), #32 (Next.js 16.3.6) and #36 (the development-tooling group: Playwright 1.65, axe-core 4.14, Vitest 5.1 and others). Dependabot's own commits are kept, so GitHub closed those pull requests as merged. #29 (`@types/node` 26) was closed without merging. The site runs on Node 24, and Dependabot now skips major `@types/node` updates.
- #36 failed CI because axe-core 4.14 enforces WCAG 2.5.3 Label in Name. These controls now have names that contain their visible text:
  - On `main`: catalog compare links, Home destination cards, the specimen-count button ("Choose from 3 skulls"), Home's arrangement button, measurement table buttons ("Show measurement 01: …"), and map result buttons. Map buttons are named from their content because narrow cards truncate it.
  - On the 3D branch: `/3d` cards, the Home 3D card and the Filters button ("Filters, 1 active").
- #37 CI passed (quality, build and browser smoke in 6m18s, plus the Vercel preview) and was merged with a merge commit as `4457c4a`. `main` was then merged into this branch. `package.json` keeps the 3D dependencies with main's bumps, and the lockfile is regenerated.

- The first Vercel preview of the 3D pull request (#43) failed while GitHub CI passed. `.vercelignore` leaves `docs/` out of deployments, but the build's decoder step copied the Draco, Meshoptimizer and three-mesh-bvh licence notices from `docs/licenses/`. The notices now live in a top-level `licenses/` folder. A copy of the repository with the `.vercelignore` exclusions applied builds with `VERCEL=1`, and the old script fails in it with `ENOENT`.

### Verification for 0.38–0.39

- `pnpm check` passed: formatting, lint, content and media validation, typecheck, 178 unit tests in 37 files and the six expected invalid-fixture failures. The production build prerendered 88 routes, including `/3d/MODEL-0001`, `/3d/MODEL-0002` and the three specimen viewers and embeds. `.generated/models-v2.json` lists all five models with Cloudflare asset URLs and `preview: false`.
- Chromium against that production build, after warming its image cache (82 pages, 1,639 image variants): 114 of 115 journeys passed, including every full-model load from the Cloudflare host. One preview-only camera-diagnostics journey is skipped by design. Two journeys first failed on test assumptions and passed after the fixes: one looked up a `/3d` card by its old label, and one read canvas diagnostics that only the local preview emits; it now compares rendered pixels.
- On the dependency branch, a first local run timed out on page loads while the cold server encoded AVIF thumbnails under heavy machine load. On a warm server all 125 journeys passed, and #37's CI passed as well.

## 0.38 Models published and the 3D foundation reviewed (2026-11-30)

- The owner asked what "draft" meant. It only meant that a model's file was not on the public host yet, so production builds left it out; the scans themselves were final. The owner then created a free Cloudflare account and authorized Wrangler.
- The prepared release `7fd1aabb37fea0c44eb75fbd85f9b2583fc18f84eed4466b5d00dbf90c084d71` (five GLBs, 74,140,356 bytes) was uploaded as static assets only to `https://skull-collection-models.skull-collection.workers.dev`. `models:assets:verify` confirmed every file's size, SHA-256, MIME type, CORS, immutable caching and the host's real 404. All five declarations were promoted to `published`, and `content/model-assets.json` retains their paths. Production builds now include the models, and the viewer CSP allows only that host.
- `pnpm models:publish --confirm-free-account` replaces the four per-model publication commands with one step: rebuild the upload folder, upload, verify (retrying while a new address resolves), and promote every draft. It refuses drafts without a poster and turntable. The README's 3D section now explains `draft` and `published` and lists the steps for adding a model.
- The review of Codex's foundation (`c610a2a`–`44fd5f6`) found the core decisions sound: off-Git immutable hosting with byte verification, drafts compiled out of production, a CSP relaxed only for viewer documents, a message-checked same-origin viewer frame, preserved geometry and textures, and the evidence-based KTX2 rejection. Plan section 17.13 records the noted risks, chiefly about 341 MiB of GPU memory per 8K texture on older phones. ADR 0011 has an amendment.
- This checkpoint is committed locally.

## 0.37 3D catalog controls match the Species catalog (2026-11-30)

- `/3d` now uses the Species control region on one row: the same search field with its ⌕ icon, the shared filter panel, and the Sort select with its direction toggle. The result count, removable chips and Clear all sit below. On phones, the search field is on its own row, with Filters, Sort and direction below it.
- Search matches every word against common, scientific and Danish names, aliases, class, order, family, and model and specimen IDs. Sort offers common name, scientific name, skull length and skull mass. Measurement sorts keep scans without a value last.
- Model cards now carry the linked specimen's defleshing methods. A scan whose specimen record is pending has no recorded facts, so it is hidden while any filter is active, and the panel's ⓘ says so.
- `/3d` reads and writes the Species URL parameters. The diagnostic "Specimen record" select and its `record` parameter were removed; cards keep the "Specimen record pending" note. ADR 0013 has an amendment, and plan section 17.12 has the details.
- This checkpoint is committed locally; nothing was pushed.

### Verification for 0.36–0.37

- `pnpm check` passed: formatting, lint, media and content validation, typecheck, 178 unit tests in 37 files, and six expected invalid-fixture failures. New tests cover filter matching, live counts, value order, range placeholders and chips (4), and the 3D catalog URL, search, pending-scan filtering and sorting (3). The production build prerendered 80 routes, and the preview model list was then restored.
- Chromium on the draft preview passed 18 of 18 selected journeys: the catalog suite, the 3D catalog journey and the two 3D-viewer journeys that open ⓘ hints. They cover the panel's position under its button, the ⓘ note, live counts and URL, the row reset, the length range, Escape with focus return, the phone bottom sheet with axe, and a pending scan hidden by a filter.
- All 24 map journeys ran on the dev preview; 23 passed. The bundle-isolation test compares requests against production chunk names, so it cannot pass on a dev server; it passed against a production server on port 3100.
- Checked by hand in the in-app browser at 1440 × 900 and 375 × 812 on `/species`, `/3d` and `/map`, including one Back undoing a whole filter session.

## 0.36 Compact live filter panel (2026-11-30)

- The owner found the "Filter physical skulls" dialog wasteful: a 58rem centred modal with an explanatory paragraph, full-row checkbox lists and an Apply footer (`agent_context/species_catalog_page/filter_pop_up_poor_design.png`). The shared `CatalogFilters` panel now drops from the Filters button, 34rem wide, over a light backdrop. At 48rem and below it is a bottom sheet with a "Show 12 taxa" button.
- Each filter is one row, aligned like the 3D settings panel: a brass line icon and name, pill checkboxes, and a reset that appears while the row is active. Values follow life stage and preservation order, with Unknown and Not recorded last. Length and mass are paired number inputs whose placeholders show the recorded range.
- The matching rules and the missing-value note moved into one ⓘ popover. The popover logic moved from the 3D settings panel into the shared `InfoHint` component, so both use the same code.
- Choices apply immediately. The header shows the live result count, and each value counts the skulls that also match every other choice. A value that would empty the results is dashed but still selectable. The first change in a session adds one history entry and later changes replace it, so one Back undoes the session. The Filters button shows a count badge and the name "Filters (n active)". The map uses the same panel.
- The catalog search field no longer has a brass border at rest, which made it look focused. It has a neutral border, a lighter one on hover, and the brass outline only while focused. The ⌕ icon turns brass on focus.
- This checkpoint is committed locally; nothing was pushed.

## 0.35 Gallery heading 3D link (2026-11-28)

- The owner found the boxed `3D ↗` button above the rail awkwardly sized and placed. It is now a brass uppercase "Explore in 3D ↗" text link with a cube icon. It shares the heading's baseline and metadata line with the view count. On phones the link sits left of the count, below the title. Its accessible name is still "Explore in 3D", and the arrow and icon are hidden from assistive technology.
- Verified in the in-app browser at 1440 × 900 and 375 × 812, with no overflow. This checkpoint is committed locally; nothing was pushed.

### Verification for 0.33–0.35

- `pnpm check` passed: formatting, lint, media and content validation, typecheck, 171 unit tests in 35 files, and six expected invalid-fixture failures. The ordinary production build prerendered 80 routes, and the preview model list was then restored.
- The combined exhibit and 3D viewer Chromium suites ran on the draft preview: 23 of 26 journeys passed. The machine was about twice as slow as earlier runs; the marten journey took 44 s against 23 s. The preparation-guide link waited on a 5.8 s cold compile of `/guides/skull-preparation`. The full hare pilot ran into its six-minute budget at the expanded-view step. The carousel journey's post-settings camera-fit poll exceeded 5 s. All three passed unchanged on rerun, with the pilot at 5.4 min, close to its limit.

## 0.34 Gallery 3D entry: second place, turntable before loading (2026-11-28)

- The owner found the 3D model too hidden as the last gallery thumbnail. Selecting it showed a Load button that the embedded viewer then bypassed by loading at once. The 3D entry now directly follows the lateral photograph in the rail, the `n / N` count and keyboard order.
- The 3D thumbnail and the stage reuse the catalog's `ModelTurntablePreview`, so hovering or a horizontal swipe turns the scan. Its root is now a `span`, valid inside the stage's load button. A caption ("3D model · Move across to turn" or "Swipe to turn") and a brass "▶ Load 3D model · 16.8 MB" pill sit clear of the skull. Clicking the turntable or the pill mounts the frame, which starts loading at once. A touch scrub never loads. Once loaded, returning to the 3D view shows it directly.
- Selecting the entry, including a preserved `#specimen-3d` fragment, downloads only the turntable sheet the catalog already uses. ADR 0012 records the amended entry, and plan section 17.11 notes that the 600 px sheet frames are softer than the poster on a large stage.

### Verification

- A new jsdom test checks the rail order (Lateral, 3D model, Oblique), that selection mounts no frame, that Load mounts `/3d/embed`, the return without another load, and Photographs. All 15 exhibit unit tests passed.
- Chromium on the draft preview passed four 3D journeys. One delays page scripts and confirms the native fragment shows the preview with "2 / N · 3D model" and no frame until Load. Another confirms the 3D thumbnail is second, hover reaches a turned frame with no model or decoder request, a click loads the full hare, and the phone frame later mounts directly. The model-card turntable and photographic-browsing journeys also passed after the root-element change.
- In the in-app browser at 1440 × 900 and 375 × 812, the fox's preview turned on hover from one shared sheet request and loaded on click. On the phone, the caption moved above the skull, clear of the pill. Matching the viewer background removed the poster's visible box in the stage and thumbnail. There was no horizontal overflow. This checkpoint is committed locally; nothing was pushed.

## 0.33 In-place photograph zoom (2026-11-28)

- The owner found double-click-then-dialog inspection inefficient and asked to zoom and drag directly on the displayed photograph, with a reset and, if useful, a fallback control. The inspection dialog is removed.
- `GalleryPhotoStage` zooms the SVG `viewBox` of the full-resolution 3200 px master that the stage already draws, up to 600%. The SVG draws beyond its frame, so an enlarged photograph fills the stage. Pure `stageZoom` geometry keeps the point under the cursor or pinch fixed and keeps pans within the subject. It has five unit tests.
- **Accidental zoom while scrolling.** Plain wheel at 100% scrolls the page and briefly shows "Hold ⌘ and scroll to zoom" (Ctrl elsewhere). Pinch reaches the page as ctrl-wheel, so it needs no key. Safari trackpad `gesture*` events map to the same zoom. Once enlarged, plain scrolling pans until an edge, then returns to the page. The owner had offered the modifier as an option; it is applied to wheel zoom only, not to drag.
- **Touch.** `touch-action: pan-y` at 100% keeps vertical page scrolling native while pinch and horizontal swipes reach the gallery. Enlarged, it is `none`, and one finger pans. Double-tap toggles 250%. A visitor who has already zoomed the page keeps native panning.
- **Controls.** − / percentage / + / Reset replace Inspect image between Previous and Next. A slider was not added: buttons, keys and gestures cover every input. The `+`/`-`/`0`/Escape keys zoom and reset, and arrow keys pan while enlarged.

### Verification

- `pnpm format:check`, `pnpm lint`, typecheck and all 170 unit tests in 35 files passed, including the new geometry tests and a jsdom gallery zoom test.
- All 13 exhibit Chromium journeys passed. The rewritten desktop journey checks that plain wheel scrolls the page with the hint shown, ctrl-wheel zooms without scrolling, synthetic pinch-wheel is cancelled, and drag and wheel pan. It also checks arrows pan while enlarged, `0`, Escape, double-click toggle, buttons, and zero axe violations. The phone journeys check double-tap toggle, a CDP two-finger pinch that leaves page scale at 1, one-finger pan while enlarged, and native vertical scrolling at 100%. The preparation-link journey first failed on a cold dev compile and passed unchanged on rerun.
- In the in-app browser, ctrl-wheel enlarged the raccoon dog to 127% across the whole stage, mouse drag panned and stopped at the subject's edge, Reset restored the original `viewBox`, and plain scrolling moved the page and showed the hint. This checkpoint is committed locally; nothing was pushed.

## 0.32 Owner feedback 5: compact settings, taller stage, Original texture (2026-11-28)

- The owner found the settings panel space-inefficient, especially on phones, and its group titles hard to tell from settings. The desktop stage was too wide, and Texture off showed only an over-exposed matte surface. Plan section 17.10 records the evaluation; the evidence screenshots stay in ignored `agent_context/3d_model/`.
- **Wide panels** use an accordion. Group headings are elevated bands with brass icons and small uppercase brass titles. Each reset stays visible while closed and turns brass when the group differs from its defaults. Settings sit in single rows with a fixed 7.25rem label column, the control and a fixed value column with units. Rows are about 30 px instead of 76 px. Skull parts opens by default for articulated models, and anatomical views moved into Camera.
- **Narrow panels** (≤ 48rem, including the gallery frame below that width) use a fixed 12.5rem panel. It has one row of group icon tabs with arrow, Home and End keys, a caption naming the selected group beside its reset, and two or three columns of controls. Only the controls scroll. A brass dot marks changed groups.
- **Explanations** moved into ⓘ popovers using the native Popover API. They open on mouse hover, pin on click, and also open by tap or keyboard. Escape closes one before the panel or expanded view. They close when their button scrolls away. The effects note moved to the Viewer help dialog. A short italic line remains only where lighting or effects are bypassed by Original texture or the UV checker.
- **Original texture.** The toolbar button replaced Texture on/off. It is a constant-name `aria-pressed` toggle between the default lit Photographic display and the unlit original texture.
- **Stage.** On desktop the stage is the viewport height minus 8.5rem, kept between 24rem and 65rem, so the stage and toolbar fill the screen below the subtitle line. At 1440 × 800 it grew from 528 to 664 px. Phone stage heights are unchanged.
- `settings.ts` now names each group's keys once. `resetGroup` and `isGroupModified` drive the resets and changed markers.

### Verification

- Two new unit tests cover the group key map, resets and changed markers. `pnpm check` passed: formatting, lint, media and content validation, typecheck, 164 unit tests in 34 files, and six expected invalid-fixture failures. The ordinary production build prerendered 80 routes. The preview model list was then restored for the running local preview.
- The full viewer Chromium suite ran against the draft preview: 12 of 13 journeys passed. The marten roughness journey timed out because the page reloaded to its idle state mid-test while documentation files were being edited. Rerun alone, it passed in 28 s. The fox journey now also checks the stage height (764 px at 1280 × 900, with the toolbar on screen), the Original texture toggle and its brass reset marker. It checks hover preview, click pinning and Escape order for explanations, and the changed marker on Skull parts. The gallery journey checks one row of phone tabs and a scrollable Display tab. The reduced-motion journey opens its explanation. Axe found no violations in the controls or the workspace.
- A Playwright probe found that a scroll event queued before an explanation opened could close it at once. Explanations now close only when their button actually moves.
- In the in-app browser at 1440 × 800, 1024 × 768 and 375 × 812, the accordion, tabs, caption row, popover placement above or below its button, and arrow and End keys on tabs worked. The gallery frame at 737 px wide used the three-column tabbed panel. There was no horizontal overflow. This is emulation, not real-device acceptance. This checkpoint is committed locally; nothing was pushed.

## 0.31 Red fox and articulated mandible (2026-11-27)

- Added SPEC-0018 (red fox, TAX-0015) from `ræv_5_full_set_color_match_8K_draco.glb`. The source SHA-256 is `f2c24908…5a28f`, and it is allowlisted in `scripts/models/sources.json`. The prepared package keeps all 1,506,432 triangles and both 8192 × 8192 JPEG textures, and the metadata is stripped. It is 16,802,512 bytes, revision `f2c24908091f-web1`.
- The GLB keeps the cranium (node 0) and the paired mandibles (node 1) as separate meshes, articulated in occlusion. The owner chose part toggles plus a jaw slider with a maximum of about 45°. [ADR 0015](decisions/0015-articulated-mandible.md) adds the `articulation` declaration, the jaw rig, the **Skull parts** settings group, and visibility-aware picking.
- Orientation, calibration landmarks and hinge were derived from the geometry, recorded with their method, and marked for owner review:
  - **Orientation:** −90° Y plus a 2.6° principal-axis correction.
  - **Scale:** 66.4 mm per unit from the 164 mm skull length. The mandible's extent independently gives 66.0 against its recorded 120.77 mm.
  - **Hinge:** condylar heads at the glenoid contacts, about 49 mm apart and symmetric.
- `pnpm models:turntable` rendered the shared-view poster (24,052 B) and turntable (266,450 B). The local asset release now has five files, 74,140,356 B, fingerprint `7fd1aabb…084d71`. No upload was performed.
- With the owner's permission, the agent stopped their `pnpm models:preview` and restarted the local preview as `pnpm models:calibrate --all`. The fox had no poster yet, and that mode serves all drafts. It is still running.

### Verification

- Four new unit tests cover the hinge direction (independent of condyle order), seated condyles, restoration at 0°, part visibility, unrigging, and schema rejection of identical nodes or coincident condyles. They passed with 7 turntable tests, typecheck and lint.
- Headed Chromium on the draft preview loaded all 1,506,432 triangles, showed the 164 mm reference, and opened the Skull parts group. End set the jaw to 45°, and mandible-only display worked. The new journey "an articulated skull hides parts and opens the jaw about its hinge" passed. It checks visibility states, the jaw angle, a changed render, the disabled slider while the mandible is hidden, the group reset, and zero accessibility violations in the controls. "Model cards turn their poster" passed with five cards.
- "Lists eligible scans" first timed out waiting for the Model Info button while the restarted dev server compiled `/3d/[modelId]` for the first time. It passed unchanged on rerun, in 8.2 s.
- `pnpm check` passed: formatting, lint, media and content validation, typecheck, 162 unit tests in 34 files, and six expected invalid-fixture failures. The ordinary production build generated 80 static routes, and the fox draft is excluded. This checkpoint is committed locally; nothing was pushed.

## 0.30 Turntable card previews (2026-11-26)

- Inspected Sketchfab's preview on the owner's profile through its production bundle and the `/i/models/{uid}/fallback` API. It uses 15 frames at 24° in a horizontal JPEG strip (e.g. 9600 × 360, 249 KB), a 500 ms debounce, an extra API call, staged progress at 10%, 50%, and 100%, and framing that differs from the thumbnail. [ADR 0014](decisions/0014-turntable-model-card-previews.md) records these findings and the rejected WebGL and video alternatives.
- Owner choices: re-render posters as frame 0 with one shared view for every model, because the hare's dorsal-oblique poster was a flaw. Use 36 frames at 10°, relative cursor mapping, and horizontal turning only.
- `pnpm models:turntable` replaces `models:poster`. It captures from the viewer scene in the running local preview, fits one camera distance over every angle, and writes the frame 0 poster and a 6 × 6 WebP sheet. Sheets are 203,712 B for MODEL-0002, 280,434 B for SPEC-0008, 281,120 B for MODEL-0001, and 316,836 B for SPEC-0007. The SHA-256 is recorded in each declaration and checked by content builds. The GLB packages are unchanged.
- The `ModelTurntablePreview` island on `/3d` and Species 3D cards supports hover intent, real progress, horizontal touch swipes that preserve vertical scrolling, and arrow keys and Escape on the focused card. It respects Save-Data, caches sheets as blobs, and releases decoded bitmaps when idle.
- Added `CLAUDE.md`, which imports `AGENTS.md` (the same form `next dev` scaffolds), so Claude Code and Codex read one rule set.

### Verification

- `pnpm check`: formatting, lint, media validation, content validation (including the new sheet checks), typecheck, and invalid fixtures passed. The first combined unit run reported three timeouts in unchanged Exhibit gallery component tests while the dev server was loaded. A rerun passed all 158 tests in 33 files, including 7 new turntable geometry and mapping tests.
- The first batch capture exposed two failures. A model's declaration write restarted the watching dev server, and concurrent code edits produced black silhouette frames in two sheets. Declarations are now written after all captures, and a lit-frame guard rejects collapsed frames. It flags exactly the two broken sheets, and healthy frames stay at 57% or more of their median. Two clean runs produced byte-identical sheets.
- Chromium on the draft preview passed the new journey "model cards turn their poster by hover, keyboard and horizontal touch". It confirms no sheet request before interaction, exactly one hash-versioned request on hover, a lit turned frame, poster restoration, keyboard turning and Escape, a swipe that does not navigate, and no model or decoder requests. The existing 3D discovery journeys and all 30 Catalog and Home journeys passed.
- In the in-app browser, a quarter-card scrub showed frame 8 of the marten. A 200 KB/s throttled hover showed the brass bar at 41% real progress. With Pixel 7 emulation, CDP touch input turned the card with a horizontal swipe without scrolling or navigating, and a vertical swipe scrolled 185 px with no horizontal overflow. This is emulation, not real-device acceptance.
- The ordinary production build passed with 80 static routes and no eligible public model. The draft-viewer Chromium journeys beyond 3D discovery and the ordinary-build full Chromium suite were not rerun for this checkpoint. This checkpoint is committed locally; nothing was pushed.

## 0.29 Home preview, gallery activation, and camera navigation (2026-11-21)

- The Home card matches the comparison card’s background, thumbnail geometry, brass overline, and arrow. A 1200 × 720 WebP illustrates orbit and zoom using two views captured from the same hare mesh. The hare catalog poster uses a distinct dorsal-oblique render. The model poster URLs return the prepared WebP directly with revalidation.
- A delayed-script check reproduced an ignored first thumbnail click, leaving the gallery on Lateral. The native `#specimen-3d` link retains selection through hydration and reload. The private frame then initiates the model load when mounted. Selecting a photograph removes the frame. The dedicated viewer keeps its explicit load action.
- The default orbit stays upright around the skull’s centre, including after panning. Auto Depth preserves the detailed surface pivot and cursor zoom. Switching modes preserves the pose. The toolbar has seven controls and the Camera group holds the two single-tap zoom buttons.
- The marten export disables specular highlights, which removed the visual response to roughness. The lit viewer restores the standard dielectric highlight on its material clone. The four prepared packages still match their recorded SHA-256 hashes.

### Verification

- `pnpm check` passed 151 tests in 32 files and detected all six expected invalid-fixture failures. The ordinary build generated 80 static routes and passed six focused Chromium journeys covering Home, photographic inspection, and draft eligibility. The production-style draft build generated 86 routes. All 11 headed Chromium viewer journeys passed, including the delayed-script thumbnail click, exact surface pivot, zoom, fullscreen, reduced motion, and no-JavaScript fallback. Touch and trackpad events used Chromium emulation.
- Headed Chrome measured matching preview dimensions at 1440, 390, and 320 CSS px with no horizontal overflow. Both surfaces use the same card and preview background colours. Browsing Home and the catalog started no model or decoder requests. Local captures are retained under ignored `output/playwright/3d-feedback4/`.
- At a fixed pose the prior marten screenshots at roughness 1 and 0.1 were pixel-identical. With the fix, 31,124 of 940,487 canvas pixels differed by more than six red-channel levels between those endpoints. The default lit appearance also changes slightly. Original Texture still presents the source image under unlit display.

## 0.28 Model catalog and expanded draft inventory (2026-11-21)

- [ADR 0013](decisions/0013-model-catalog-and-independent-scans.md) adds `/3d`, navigation and Home discovery, and reusable model cards with URL-backed search, filters and sort shared with the Species catalog (the record-availability filter was removed on 2026-11-30). The Species 3D mode uses rendered cards with native links for matching specimen-linked models. Standalone cards and viewers display their own taxon and model ID with the specimen record pending. A future confirmed specimen link preserves the asset path and redirects the original model URL to the nested viewer.
- Added the beech marten to SPEC-0008, rotated its inspection frame 180° around Y, and calibrated from its recorded 82 mm length. Added the European badger and raccoon dog as MODEL-0001 and MODEL-0002 with orientation checked in lateral, dorsal and frontal views. Both remain unscaled pending their own measurements. Headed Chrome rendered all four scans and supplied their metadata-stripped 1000 × 580 WebP previews (20–36 KB). All four Draco packages preserve geometry and 8192 × 8192 JPEG pixels.
- Prepared the 57,337,844-byte four-file static release. The review inventory is `.staging/models/release.json`, SHA-256 fingerprint `6cb94334b44f47bfc6cead700c6bd6f66481a966971dca133db3de46fedd701e`. Wrangler 4.155.0 dry-run passed with no bindings. Local workerd verified each file's hash, size, MIME, wildcard CORS, immutable caching, and a missing asset's 404. The release awaits publication approval and live delivery verification.

### Verification

- `pnpm check` passed 149 tests in 32 files and detected the six expected invalid-fixture failures. The ordinary production build generated 80 static routes and the draft-preview build generated 86. The ordinary Chromium gate passed 34 journeys and skipped seven that require the draft viewer.
- Headed Chrome compiled and rendered all four full-quality meshes under the production viewer CSP. Each activation fetched exactly one GLB. Neither Home nor the two catalogs started model or decoder requests. The viewer showed the 98 mm and 82 mm references and the two unverified scales. The catalog fit 320, 390 and 769 px viewports without horizontal overflow and exposed the mobile navigation entry.
- All nine preview Chromium journeys passed across the suite and focused rerun, including catalog search and history, accessible labels, native entry, inline controls, and no-JavaScript fallbacks. The Home entry initially inherited the previous page's scroll position. The final native link opened at scroll position 0. The full controls test now waits for the reset camera pose to render before testing the subsequent keyboard zoom. The catalog passed its automated accessibility scan. A separate Chrome check found the marten through `Husmår` in Species 3D mode and rendered all 1,500,000 triangles from its specimen gallery. Desktop and 390 px captures are retained under ignored `output/playwright/3d-catalog/`.

## 0.27 Specimen 3D owner feedback 3 (2026-11-19)

- Added shared surface-centred camera navigation. Drag onset preserves the exact camera pose, then orbits around the nearest visible hit. An empty-space drag keeps the last surface pivot or specimen depth. Wheel, trackpad and touch zoom preserve the screen anchor. Two-finger motion combines pinch/pan; keyboard commands, projection, reset and presets remain available.
- Headed Chrome on this Intel Iris Plus Mac measured approximately 350 ms per stock triangle pick on the full-quality hare. The final production-mode sample measured 1.3 ms for a drag-start pick and 0.2 ms for a wheel pick. Download/decode took 4.62 seconds on loopback; the worker built the indirect index in 1.92 seconds after display. The exact fallback remains available while the worker builds or if it fails.
- The gallery heading’s **3D** link opens the dedicated page as a native navigation with its own CSP and load action. The final thumbnail starts inline inspection. Removed the duplicate inline link. At 390 px the eight icons occupied a single 47.4 px toolbar and the 334.6 px drawing area preserved the photo stage’s 334 px interior with settings open or closed. Narrow settings are below the toolbar and scroll independently. Wide right-side settings are unchanged.
- The prepared mosaic retains all 2,999,496 triangles and its approved SHA-256 `f8fb66982ec2377df4afc3c1bcb5ee4089b4f1b63bf4aa149fee3178c81fd904`. Free-host authorization, live verification, and real-device acceptance remain open.

### Verification

- `pnpm check` passed 148 tests in 32 files and six expected invalid-fixture failures. The draft production-mode build generated 81 routes. The new worker uses the existing viewer CSP; both model routes returned 200 and the generated support assets include the pinned BVH library’s MIT notice.
- All eight headed Chromium viewer journeys passed across the suite and focused rerun. Coverage includes the exact no-jump pose at pointer-down, off-centre pick projection after panning, background fallback, cursor-anchored scroll, emulated trackpad pinch-wheel and touch rotation/pinch-pan, all inspection controls, gallery sizing and direct navigation, fullscreen, and photographic fallbacks. The initial comprehensive test expected Escape to close the viewer while settings were still open. Its corrected regression checks the expected Model Info → settings → fullscreen dismissal order and focus return.
- Headed Chrome confirmed the 390 px two-column layout with the model fully visible while settings were open. At simulated 320 and 640 px widths, the panel fit without horizontal overflow. The final screenshot is ignored local evidence at `output/playwright/hare-mobile-bottom-settings.png`. Touch and trackpad event verification used Chromium emulation.

## 0.26 Local draft review and gallery control parity (2026-11-19)

- Reproduced the owner's startup sequence against the running ordinary dev instance. The compiled model manifest was empty, catalog and photographs returned 200, and the dedicated hare route returned 404. The draft declaration and prepared full-quality asset were present on disk.
- `pnpm models:preview` checks the prepared asset's byte count and SHA-256, then runs the local site and asset server together on loopback. It defaults to SPEC-0007 and stops both processes on Ctrl+C. Ordinary page data reads also exclude draft preview records if generated output came from a prior preview.
- The gallery and dedicated viewer now share the full toolbar, help, Model Info, and all five settings groups. The scrollable right-side drawer starts closed, overlays the canvas, and returns focus to Settings when closed with its button or Escape. Fullscreen starts with the drawer closed. The gallery retains View in detail and lazy activation from the final thumbnail.

### Verification

- `pnpm check` passed 143 tests across 31 files and six expected invalid fixtures. The production preview build passed with 81 routes. Chromium confirmed lazy photographic browsing, catalog discovery, gallery controls and orthographic inspection, keyboard drawer closure, and phone fullscreen framing.
- The dedicated mobile test caught focus moving to the drawer when leaving fullscreen. Focus now moves into the drawer only when deliberately opened. Focused lint and the dedicated mobile test pass on the running `pnpm models:preview` server, including reduced-motion behavior and returning focus to Fullscreen. The local launcher compiled the hare as a preview record, serves the 19,715,188-byte GLB on loopback, and rejects Vercel execution.
- Headed Chrome confirmed one filtered catalog card, 2,999,496 rendered triangles, all eight toolbar buttons, and all five settings groups in the gallery. Opening the drawer leaves canvas dimensions stable. Draft preview disables the Next.js dev badge because it covered the texture control in the iframe.

## 0.25 Specimen 3D owner feedback 2 (2026-11-13)

- Implemented the owner's second feedback and two screenshots: a reviewed anatomical midline plane, Camera group with true orthographic/perspective and 1–179° FOV, catalog card 3D actions and `models=1`, interactive final gallery entry, and 30% smaller exhibit titles with reduced breadcrumb spacing.
- Catalog model availability is a server-derived projection of the existing eligible manifest. Filtering/search/model availability intersect on the same specimen. Model links identify their exact specimen; filtered taxon cards cannot borrow a model from an excluded skull. Ordinary catalog/photo browsing starts no model download.
- [ADR 0012](decisions/0012-inline-specimen-3d-and-model-discovery.md) records the shared renderer in an on-selection same-origin embedded document. The parent only gains self-frame permission; model decoder/worker/asset permissions stay in the child. The host validates expansion-message origin/source, expands across the parent viewport when native fullscreen is unavailable, and restores background inertness/scroll. Frame documents are noindex, absent from the sitemap, and excluded from page-view analytics. A native detailed-view link retains explicit activation; selecting photographs removes the frame.
- The midline quaternion and three picked source points replace the earlier visual roll correction. They validate as a non-collinear constant-Z plane; frontal targeting uses that plane. Scale endpoints and the recorded 98 mm length are unchanged. All 2,999,496 triangles, 2,137,192 vertices, original 8K texture pixels, 214-photo metadata, and the publication-safe GLB/inventory hashes are retained.
- Camera fitting includes both viewport dimensions and all bounds corners, with depth-aware clipping for narrow lenses and responsive framing through expansion. No geometry or texture reduction, paid service, external upload, merge, or production deployment occurred.

### Verification

- Final `pnpm check` passes formatting, lint, media/content/model validation, strict TypeScript, **143 unit/component tests in 31 files**, and six expected actionable invalid-fixture failures. Camera tests project every bound corner through perspective/orthographic cameras at narrow/wide aspect ratios and FOV extremes, retain telephoto depth precision, and cover the exact fit ratio when a landscape gallery expands into a phone viewport. The four existing optional-frontal-view warnings are unchanged.
- The normal production build passed with **79 static routes**, no eligible public model, and **103 ordinary Chromium journeys passed / six draft-only journeys skipped** in 3.4 minutes. The final production-preview build, including the responsive camera correction, passed with **81 static routes**. No model was promoted to obtain this evidence.
- All **seven full-model Chromium journeys are verified**. The final broad preview run passed six, including the comprehensive controls/materials/camera/accessibility journey in 4.0 minutes; the inline journey passed its focused rerun in 1.2 minutes. Its original five-second fullscreen-collapse assertion timed out while the retained screenshot already showed the collapsed gallery: full-resolution software WebGL delayed the host-message/resize round trip. The test now permits 15 seconds for that transition while requiring the same collapsed state. No functional assertion was removed. The inline journey checks model-only URL reload, exact card links, no downloads before selection, all source triangles, parent-screen fullscreen fallback/inertness, removal on photographs, phone no-overflow and complete bounds fit before/after fullscreen, and native detailed entry. Unsupported graphics, context loss/retry, reduced motion, no-JavaScript HTML, and zero automated workspace/Model Info accessibility violations remain covered.
- Headed Chrome confirmed model-only discovery, inline rendering, orthographic controls/zoom, FOV endpoints/reset, the corrected frontal midline, and compact desktop/390 px layouts. The package SHA-256 remains `f8fb66982ec2377df4afc3c1bcb5ee4089b4f1b63bf4aa149fee3178c81fd904`; no geometry/texture payload changed. Functional software-rendering duration is not a hardware performance claim. Real iOS/Android GPU acceptance remains unavailable here.
- This verified checkpoint is committed locally. No push/PR, account change, external upload, asset promotion, paid service, merge, or production deployment occurred. Unrelated owner context and the pre-existing `next-env.d.ts` change remain outside the commit. Review the local gallery/viewer next; the existing free-account/publication and live-delivery gates still precede draft promotion.

## 0.24 Specimen 3D owner feedback 1 (2026-11-13)

- Implemented the owner's `feedback_1_3d_specimen_page.md` and four visual references. The owner explicitly chose the **right-side fullscreen drawer** and confirmed **214 source photographs** for this mosaic model.
- Fixed missing separators in conditional workspace classes, which prevented expanded/hidden-settings styling from applying. The stage is taller, fullscreen settings start hidden on every entry, and the right-side drawer scrolls within the available height. The same layout supports native fullscreen and the fixed fallback.
- Replaced Settings/fullscreen labels with named icons, added icons beside settings group names, moved each reset beside its heading, and isolated group reset scopes. Double-clicking a range restores that range's default; Delete provides a keyboard equivalent. Help moved into an on-demand native dialog.
- Added **Original texture (unlit)** / **None (original texture)** and **UV checker**. Direct inspection bypasses added lighting/tone mapping/effects without discarding stored settings. The checker uses a fresh texture Source and the original UV mapping/transform; switching back restores the source image. Geometry, the 8192-square JPEG pixels, package hash/size, and the prepared external release inventory remain unchanged.
- Replaced permanent captions with **Model Info**: exact triangles/vertices, source-photo count, format, transfer size, compression, mesh/material/texture/UV counts, texture dimensions, vertex colours/animations, reference scale, and credit/rights. Maintenance extracts GLB facts into an optional validated declaration section; opening information needs no model download. The photo count is owner-confirmed, not inferred. Applied a small +2° anterior/world-X roll through source-linked calibration, retaining the existing landmarks and 98 mm reference.
- Updated the living plan, canonical architecture/data/design/product documentation, README, and repository index with these final semantics. Asset publication/account actions and production release remain outside this local refinement.

### Verification

- `pnpm check` passed formatting, lint, media/content/model validation, strict TypeScript, **135 unit/component tests in 30 files**, and six expected actionable invalid-fixture failures. The production-preview build passed with **80 static routes**. The final dialog keyboard-focus fix also passed focused lint and a fresh production-preview build, including TypeScript. The existing four optional-frontal-view warnings are unchanged.
- Headed Chrome visual/interaction checks confirm native fullscreen at 1440 × 900, independently scrollable settings, modal information/focus without exiting fullscreen, complete UV rendering and photographic restoration, unlit controls, double-click/Delete slider reset, and the frontal correction. A 390 × 844 fixed fullscreen fallback reaches the final settings controls, honours reduced motion, and has no horizontal overflow. Emulation is not real-phone GPU acceptance.
- All **six viewer Chromium journeys passed together (5.3 minutes)**. The comprehensive full-model inspection journey took 4.1 minutes in software WebGL; this is functional test duration, not a GPU performance claim. Coverage includes expanded CSS/hidden settings, drawer scrolling, metadata/help before activation without model requests, unlit/UV modes, individual reset, recovery, mobile/reduced motion, unsupported graphics, and no-JavaScript fallback. Automated accessibility reports zero violations for both the workspace and open Model Info. The added dialog check initially identified a missing keyboard scroll target; the content region is now explicitly focusable/named, and the unchanged assertion passes. No test was removed or loosened to hide that issue.
- Final focused lint and formatting pass. This verified refinement is committed locally; no push, external asset publication, model promotion, merge, paid service, or production deployment occurred. Unrelated owner files and the pre-existing `next-env.d.ts` edit remain outside the commit.

## 0.23 Specimen 3D local implementation (2026-11-13)

- Added the dedicated static child route, model eligibility/discovery beside specimen photographs, and an explicitly activated Three.js/R3F viewer. It includes photographic/matte/matcap/normal-direction displays, texture restoration, lighting presets and direct controls, optional AO/contrast/saturation/sharpening/bloom/vignette, background/wireframe/grid/axes, anatomical views, auto-rotation, drawing resolution, keyboard/touch/orbit controls, and expanded-view fallback. Camera, lighting, effects, and appearance resets have distinct semantics.
- Added separate typed model declarations/compiled records without changing specimen identity, CSV measurements, photographic arrays, or comparison media. The local calibration inspector exports a source-hash-linked quaternion/landmark record; the compiler derives uniform scale from the existing 98 mm skull-length measurement. Shared header/footer/breadcrumb navigation uses native document links on the 3D route so entry and exit apply the correct CSP.
- Selected the full mosaic Draco/JPEG primary: all **2,999,496 triangles**, original **8192 × 8192** texture pixels, and no geometry reduction. The untouched source is 19,715,204 bytes; publication-safe `87e91f734e73-web1` is **19,715,188 bytes** after lossless JPEG metadata removal. Preparation verifies unchanged decoded pixels and non-image buffer hashes. Raw models/experiments stay ignored; only the manifest, source allowlist/recipes, licences, and lightweight photograph poster enter application Git.
- The clean headed-Chrome desktop sample on this Intel Mac rendered **288 frames / 5006 ms ≈ 57.5 fps**, and settled idle frames stayed at **9 → 9** over one second. Transfer/decode/preparation was **4001 ms**, including **199 ms** loopback model transfer. Conditions: ANGLE Metal/Intel Iris Plus, 1440 × 1000 viewport, DPR 1, 920 × 640 canvas, effects off. These results support retaining geometry on this desktop; they do not claim public-network latency, exact GPU memory, Retina, or real-phone performance.
- KTX2 was investigated rather than silently promoted. The same-resolution UASTC texture exceeded the host's 25 MiB file limit; the comparison 4K package increased transfer and reduced texture resolution. The actual browser experiment also reproduced the bundled Basis transcoder's JavaScript-evaluation CSP failure. Removed that unused runtime path and blocked KTX2 publication until a pinned CSP-compatible upstream build is tested. Source Draco/JPEG remains fully supported; production CSP was not weakened with `unsafe-eval`.
- Prepared one exact asset-only release with fingerprint `5ce8da2acc9abff1a09bd2b0130d247c2b82e7c624ed798da542482ebb830e16`. `.staging/models/release.json`, `wrangler.json`, and `asset-host/` are reviewable; the upload includes only the approved GLB and static headers. Pinned Wrangler dry-run passes without bindings/upload. Local workerd returned correct MIME, wildcard CORS, immutable caching/ETag, and real missing-file 404s. The account, included hostname, and live delivery have not been provisioned/verified.

### Verification and remaining boundary

- `pnpm check` passed on Node 24.18.0 / pnpm 11.21.0: formatting, ESLint, media/content/model validation, strict TypeScript, **134 tests / 30 files**, and **six actionable invalid-fixture checks**. The existing four optional-frontal-view warnings are unchanged. Subsequent control refinements passed focused lint/TypeScript and **22 tests in four files**.
- The normal production build passed with **79 routes** and no eligible public model. The clean full Chromium regression run passed **103 tests**, with **five draft-only pilot journeys deliberately skipped**. An initial five-second map-popup timeout did not recur in the unchanged clean rerun; the failure screenshot had already shown the popup appearing. No map implementation or assertion was changed. The explicit-preview production build passed with **80 routes**.
- All **six full-model viewer journeys are verified**: five activation-boundary/recovery/mobile/no-JavaScript tests passed together; the comprehensive inspection journey passed its focused rerun in **3.3 minutes** after assigning a six-minute software-rendering budget. The prior four-minute run completed every functional assertion but timed out during cleanup. No assertion was removed and no geometry was reduced. The complete inspection journey covers fresh native entry and CSP, explicit activation, decoded triangle count, wheel/button/keyboard zoom, all material modes, lighting/effects resets, backgrounds, wireframe/grid/axes, rotation pause, anatomical views, native fullscreen/focus, zero automated workspace accessibility violations, and native return to the ordinary CSP. Recovery checks cover retry, context loss, unsupported WebGL, reduced motion/mobile layout, fullscreen fallback, and no-JavaScript HTML. Hardware performance remains the separately measured result above.
- Fresh native-entry testing caught a first-click hydration race. Load/expand/settings buttons now use the existing repository hydration-readiness pattern and remain disabled until their React handlers are usable. The latest fix passed focused lint/TypeScript and the preview production build.
- This verified local checkpoint is committed on the feature branch. No Cloudflare login/account change, external upload, live URL verification, model publication promotion, push/PR, merge, or production deployment has occurred. Real iOS/Android hardware remains unavailable in this session; emulation is not device acceptance. See [the maintained plan](plans/3d-specimen-viewer.md) and [README local review/maintenance instructions](../README.md#specimen-3d-maintenance-and-local-review).

## 0.22 Specimen 3D implementation admitted (2026-11-13)

- The owner approved the maintained [3D implementation plan](plans/3d-specimen-viewer.md), requested a new branch, and explicitly requested committing the earlier documentation. Created `agent/specimen-3d-viewer` from current integrated `main` (`ddbdc65`), preserving unrelated `next-env.d.ts` changes and owner context files.
- Reconciled the planning draft with current main rather than carrying stale release documentation forward. Comparison already owns ADR 0010, so the accepted 3D decision is [ADR 0011](decisions/0011-specimen-3d-viewer-and-free-delivery.md). New feature plans live under `docs/plans/`; ADRs remain under `docs/decisions/`.
- The full mosaic pilot is 19,715,204 bytes (18.80 MiB), 2,999,496 triangles, and an 8192 × 8192 JPEG. Source hashes and all quality/free-hosting constraints remain recorded in the plan. Source GLBs/context are ignored; no public model publication or conversion has occurred at this admission checkpoint.
- Planning verification: targeted Markdown formatting and link/scope checks; implementation checks will be recorded with the corresponding code checkpoints. No renderer performance gate is claimed yet.

## 0.21 v1.1.0 release (2026-09-24)

- Published GitHub release [v1.1.0](https://github.com/Rasmus-allesoee/skull_website/releases/tag/v1.1.0), tagged at `33f907416658bcaccf2b9b1b543dcd3f95f3b9a7`. The release covers the standalone comparison workbench, preparation-guide refinement, and approved dependency maintenance since v1.0.1.
- Integrated preparation PR #24 at `2e92d0a`, comparison PR #25 at `ce1b48b`, Vitest PR #19 at `9cbad36`, Zod PR #20 at `d6822a7`, and replacement development-tooling PR #26 at `33f9074`. Normal merge commits preserve each branch's coherent commits.
- PR #23 was superseded by Dependabot's replacement PR #26. PR #21 (Node 26 type declarations) and #22 (mismatched React/React DOM versions) were closed after compatibility checks.

### Verification

- The combined comparison branch passed the full GitHub Actions quality, build, and Chromium browser workflow before PR #25 merged. The approved dependency PRs passed their required checks.
- GitHub reports Vercel success for release target `33f9074`. Production smoke checks returned HTTP 200 for `/`, `/compare`, `/guides/skull-preparation`, and `/sitemap.xml`.
- Desktop and narrow-mobile Chromium smoke checks confirmed the comparison page loads its field and semantic measurement table, no page-level horizontal overflow occurs at 390 px, and no browser errors were observed.
- The complete repository check was not rerun locally because the available shell is Node 25.8.2 without pnpm; the pinned Node 24/pnpm 11 CI workflow is the validation authority for this release.

## 0.20 v1.1.0 integration after preparation-guide merge (2026-09-24)

- PR #24 (`preparation_guide_refinement`) merged normally at `2e92d0a40fe7b2026889c7c8359a4c2cb0819d80`, preserving its individual refinement and documentation commits.
- PR #25 (`skull_comparison_page`) now incorporates the updated `main` through a normal merge in the dedicated comparison worktree. The latest pre-merge-base head passed the full quality/build/browser workflow after the 1100 px selected-rail height regression was fixed; the combined head must pass CI before it is considered ready.
- The five newly discovered dependency PRs have been reviewed: #19 (Vitest 5), #20 (Zod 4.6.2), and #23 (development tooling) have green checks and remain pending individual landing confirmations; #21 and #22 were closed with evidence-backed compatibility/CI reasons. Do not delete their branches or silently include their dependency changes in feature commits.
- The stable feature branches remain preserved. No release tag has been created yet; `v1.1.0` is reserved for the integrated comparison workbench, the preparation refinement, and any individually approved dependency updates.

## 0.19 Comparison field toolbar at narrow widths (2026-09-24)

- At 64.01–75rem, the field title now sits above the control row. The Arrange
  label and select remain fully visible while the selected-subject rail stays
  beside the field.
- On phones, moved More out of the title corner and after Fit all on the same
  row as Arrange and 100%. The scale/label menu opens below that button over
  the field; zoom controls remain on their own row.

### Verification

- Visual inspection at 1025, 1177, 1201, 390, and 320 CSS pixels confirmed the
  full Arrange control is visible at intermediate widths; the phone controls
  stay in the requested order and the More menu opens beneath its button.
  The 320-pixel page has no horizontal overflow. No automated tests were run
  for this CSS-only adjustment.
- Changes are committed locally on `skull_comparison_page`; no remote or
  publication action was performed.

## 0.18 Comparison mobile measurement table and final local gate (2026-09-24)

- Replaced the narrow-phone measurement cards with one horizontally scrollable
  semantic table. Measurement remains sticky; each compact subject header
  stacks `Skull X` above its English name. The Difference column remains at
  the end, and the named scroll region is keyboard focusable. Wider headers
  retain their inline names, scientific names, and record IDs.
- Reconciled the responsive comparison contract and design-system guidance.
  The mobile owner-feedback refinements are complete locally and await owner
  review; the preparation-guide worktree was not touched.

### Verification

- Responsive browser inspection at 320, 390, 900, and 1440 CSS pixels found no
  document-level horizontal overflow. The 390-pixel table shows compact
  two-line headers; a five-subject table scrolls to Difference while keeping
  Measurement fixed. Keyboard Right Arrow scrolls the focused table region;
  the wider table presentation remains unchanged.
- The complete comparison Chromium suite passes **20/20** journeys after a
  touch-test assertion was changed to verify actual layer displacement rather
  than a transient status message. It covers mobile/desktop/tablet controls,
  touch navigation, menus, cross-class measurements, reordering, missing
  images, no-JavaScript output, and the field guide.
- `CI=true pnpm check` passes formatting, ESLint, media/content validation,
  strict TypeScript, **111/111 unit/component tests**, and six expected
  invalid-fixture checks. `CI=true pnpm build` succeeds with **79/79** static
  routes. A live grid-background PNG download with the 100 mm scale bar was
  inspected: the bar is a bare line and label, with no box or caption.
- All work remains on the local `skull_comparison_page` branch in the isolated
  comparison worktree. No push, pull request, merge, deployment, or publication
  was performed.

## 0.17 Comparison field guidance and scale-bar checkpoint (2026-09-24)

- Replaced the always-visible, desktop-truncated field instructions with a
  collapsed-by-default guide on both desktop and mobile. Expanded guidance
  wraps fully, stays open while using other field controls, and explains the
  relative (not monitor-calibrated) 100 mm scale.
- Removed the scale bar's box, background, and inline calibration caption from
  both the interactive field and exported PNG; the movable line and `100 mm`
  label remain. Preserved the keyboard focus indicator.
- Made the existing silhouette-bound browser assertion read both rectangles
  in one layout frame, avoiding false failures while field positions settle.

### Verification

- Live Chromium checks at 1440 × 900 and 390 × 844 confirmed the guide starts
  closed, stays open while other controls are used, wraps without clipping,
  and causes no document-level horizontal overflow. The scale bar has no box
  or background and remains draggable.
- Focused Chromium journeys pass **2/2**; strict TypeScript passes. The compact
  mobile measurement table and final cross-feature gate remain. No remote or
  publication action was performed.

## 0.16 Comparison mobile rail and popup checkpoint (2026-09-24)

- Kept the horizontal selected-skull strip, narrowed phone cards so two fit at
  390 CSS pixels, and stacked their compact Add view, Opacity, and Remove
  controls. The field toolbar keeps `100%` and `Fit all` visible above a longer
  zoom slider on phones.
- Isolated horizontal scrolling to the card strip at tablet/narrow-laptop
  widths. The surrounding rail no longer scrolls vertically; Add view for all
  five slots, Opacity, and Quick comparisons open below their triggers over the
  field. Their panels are horizontally clamped and scroll internally when
  needed.
- A touch beginning on a skull now moves it vertically, horizontally, or
  diagonally without scrolling the page. One-finger scrolling from empty field
  space and two-finger field navigation remain available.

### Verification

- Focused Chromium comparison journeys pass **5/5** for phone card/toolbar
  access, all medium-width menus, skull dragging, empty-field page scrolling,
  and two-finger camera navigation. Strict TypeScript and focused ESLint pass.
- Live browser inspection at 900 × 720 confirmed all five Add view menus,
  Opacity, and Quick comparisons are visible above the field with no vertical
  rail scrollbar. At 390 CSS pixels, two complete cards fit; 320 and 1440 px
  checks found no document-level horizontal overflow. The wide desktop rail
  and field remain side by side.
- The shared field-guide disclosure, scale-bar simplification, compact mobile
  measurement table, and complete cross-feature browser gate remain for the
  next checkpoints. No push, pull request, merge, deployment, or publication
  was performed.

## 0.15 Adult-human reference silhouette hitbox (2026-09-23)

- Enabled alpha-hit-path generation for curated comparison-reference WebPs in
  the existing media validation/compiler pipeline. The compiled reference
  manifest now carries the normalized silhouette path, and the comparison
  query attaches it to both the reference's view and image models. The shared
  field renderer therefore uses the same alpha path as specimen skulls rather
  than its rectangular fallback.

### Verification

- Content compilation passes and the generated adult-human reference has an
  alpha path with **69** subpaths; its field model reports no rectangular
  fallback.
- TypeScript (`tsc --noEmit --incremental false`) and targeted Prettier checks
  pass. No automated tests were run for this correction.
- The existing local port-3000 process had already cached the old generated
  collection in memory, so its rendered DOM still showed the prior rectangle.
  A server restart is needed for that already-running preview to load the new
  compiled reference record. No server process was stopped.
- Fix is committed locally on `skull_comparison_page`; no remote operation was
  performed.

## 0.14 Visible-field PNG export (2026-09-22)

- Added a low-priority `More` menu with pure-black and UI-grid PNG choices.
  The export snapshots the current visible field, then draws the public
  full-resolution derivatives at up to three times CSS resolution (bounded to
  6,000 pixels per side and 24 million pixels total). It preserves camera
  zoom/pan, calibrated image sizes, manual positions, stacking, flips,
  per-subject opacity, and optional labels/100 mm scale bar. Editing outlines,
  toolbars, and menus are omitted from the image. Errors are announced without
  downloading a partial composition.
- Reconciled the comparison contract, implementation plan, data model,
  architecture, design system, overview, and repository index with the new
  owner-approved export behavior. The Print button remains removed; the old
  browser-native print stylesheet still exists as a fallback.

### Verification

- `CI=true corepack pnpm check` passes formatting, ESLint, media/content
  validation, strict TypeScript, **111/111 unit/component tests**, and six
  expected invalid-fixture failures. The four previously known optional
  frontal-view warnings are unchanged.
- `CI=true corepack pnpm build` passes with **79/79 prerendered routes**, including
  `/compare`. `CI=true PLAYWRIGHT_PORT=3102 corepack pnpm test:e2e` passes
  **97/97 Chromium journeys** in 4.7 minutes.
- Live Chromium downloads produced a **2,567 × 1,440** PNG from the desktop
  field for both backgrounds. The pure-black corner is RGB 0/0/0, while the
  grid version preserves the UI background. Visual checks confirmed skull
  placement, orientation, and proportions; a second export after keyboard
  movement, hidden labels, and a visible scale bar reflected all three changes.
  Long and wide CSV downloads contained source measurement columns and
  approximate reference status. At 390 px, the export controls fit with zero
  document overflow. Browser console errors/warnings: zero.
- Work remains local on `skull_comparison_page` in the isolated comparison
  worktree. The preparation worktree was untouched; no push, pull request,
  merge, deployment, or publication was performed.

## 0.13 Comparison source-measurement CSV exports (2026-09-22)

- Replaced the ineffective Print action with a compact CSV download menu.
  Long/tidy export writes one row per selected subject and recorded numeric
  measurement; wide export writes one row per selected subject with the union
  of original measurement columns and companion status columns. Both preserve
  selected order, stable identities, units, and measured/approximate status.
  Cross-class display labels, computed Difference text, ratios, and unavailable
  values are excluded; spreadsheet formula text is escaped.
- The PNG field export requested in the same owner review is the next local
  checkpoint. No remote publication action was taken.

### Verification

- Focused CSV tests pass **3/3**; focused ESLint and strict TypeScript pass.

## 0.12 Selected-card alignment and positional difference-pair correction (2026-09-14)

- Moved each selected card's specimen/reference ID and skull-length metadata
  into the same identity stack as Skull N, the common name, and scientific name;
  the metadata now aligns with that content without a brittle compensating
  offset.
- Reworked the shared card/table reorder transition so it preserves the
  Difference pair's numbered Skull slots while remapping the underlying record
  IDs to the subjects now occupying those slots. The Difference selector stays
  on S1–S2 or another chosen slot pair while its values follow the reorder.
  Subject removal retains the existing valid-ID fallback behavior.
- Added unit and browser coverage for default and non-default pair slots,
  changed Difference output, card/table reorder behavior, and metadata geometry.

### Verification

- Focused comparison state tests pass: **8/8**.
- Focused Chromium comparison journeys pass: **2/2**.
- `CI=true corepack pnpm check` passes formatting, ESLint, media/content
  validation, strict TypeScript, **108/108 unit/component tests**, and the six
  expected invalid-fixture failures. The four existing optional-frontal-view
  content warnings remain unchanged.
- `CI=true corepack pnpm build` passes and prerenders **79/79 static routes**,
  including `/compare`.
- `CI=true PLAYWRIGHT_PORT=3102 corepack pnpm test:e2e` passes **97/97
  Chromium journeys** against a fresh production server in 4.3 minutes. A
  visual 1,440 px browser check confirmed aligned metadata and zero console
  errors. Work remains local on `skull_comparison_page`; no push, merge,
  deployment, publication, or change to the original/preparation worktrees was
  made.

## 0.11 Selected-skull card drag preview correction (2026-09-14)

- Replaced the browser's implicit draggable-subtree snapshot for selected-skull
  cards with a temporary, exact-size clone of only the active card. The clone
  is positioned outside the visible document, passed to
  `DataTransfer.setDragImage`, and removed on drag end or component unmount.
  This prevents neighboring cards, the subject rail, or the comparison field
  from appearing as part of the drag ghost while leaving the stable-ID reorder
  operation unchanged.
- Added a Chromium regression that dispatches the card drag lifecycle and
  asserts one card-sized, aria-hidden preview is outside the rail and is
  removed after `dragend`.

### Verification

- The focused Chromium regression passes: **1/1**.
- A live browser diagnostic measured the preview at **291 × 155 px**, matching
  the rendered card within subpixel rounding, and confirmed cleanup to zero
  preview nodes after `dragend`.
- `CI=true corepack pnpm check` passes formatting, ESLint, media/content
  validation, strict TypeScript, **108/108 unit/component tests**, and the six
  expected invalid-fixture failures. The four existing optional-frontal-view
  content warnings remain unchanged.
- `CI=true corepack pnpm build` passes and prerenders **79/79 static routes**,
  including `/compare`.
- `CI=true PLAYWRIGHT_PORT=3102 corepack pnpm test:e2e` passes **96/96
  Chromium journeys** against a fresh production server in 4.0 minutes,
  including the selected-card preview regression. Work remains local on
  `skull_comparison_page`; no push, merge, deployment, publication, or change
  to the original/preparation worktrees was made.

## 0.10 Follow-up comparison interaction corrections (2026-09-13)

- Investigated the remaining invisible hitbox defect with browser
  `elementFromPoint` probes. The alpha SVG had the correct bounds, but the
  full transparent `.comparison-layer-image` and figure wrappers still
  intercepted pointer events. Those wrappers are now pointer-transparent;
  only the alpha path and explicit toolbar controls can claim a pointer.
- Replaced delegated modified-wheel handling with a non-passive native field
  listener. Cmd/Control-modified wheel or two-finger trackpad scrolling now
  consumes the gesture for field zoom and suppresses document scrolling and
  browser page zoom; ordinary wheel/trackpad scrolling remains page scrolling.
- Made empty-field camera panning an explicit Cmd/Control-modified pointer
  drag. Ordinary empty clicks still clear selection, while skull dragging,
  mobile two-finger navigation, and scale-bar movement remain available.
- Corrected the field guide and canonical architecture/design documentation to
  describe these distinct input contracts. Added regression checks for
  transparent-region event interception, modifier-wheel scroll suppression,
  and modifier-only empty-field pan.

### Verification

- `CI=true corepack pnpm check` passes formatting, ESLint, media/content
  validation, strict TypeScript, **108/108 unit/component tests**, and the six
  expected invalid-fixture failures. The four existing optional-frontal-view
  content warnings remain unchanged.
- `CI=true corepack pnpm build` passes and prerenders **79/79 static routes**,
  including `/compare`.
- `CI=true PLAYWRIGHT_PORT=3102 corepack pnpm test:e2e` passes **95/95
  Chromium journeys** against a fresh production server in 3.8 minutes; the
  dedicated comparison suite passes **14/14**.
- Manual browser probes confirmed zero sampled transparent canvas points resolve
  to their owning layer, Cmd/Ctrl wheel zoom with `window.scrollY` unchanged,
  and modifier-only empty-field panning. Work remains local on
  `skull_comparison_page`; no push, merge, deployment, publication, or change
  to the original/preparation worktrees was made.

## 0.9 Owner-directed comparison review v2 corrections (2026-09-13)

- Corrected field pointer geometry so each view's selectable surface follows its
  compiled alpha silhouette inside the visible subject bounds. Transparent
  canvas margins no longer intercept clicks or touches intended for a smaller
  neighboring skull; keyboard focus and the full accessible layer target remain
  available independently of the precise pointer path.
- Separated document navigation from camera manipulation. Ordinary desktop
  mouse-wheel and touchpad scrolling over the field now remains page scrolling
  and does not pan the field. Only Cmd/Control-modified wheel input is consumed
  for pointer-centered field zoom; explicit empty-space drag and the existing
  two-finger touch gesture retain camera navigation.
- Tightened `Fit all` around visible skull pixels rather than transparent source
  canvases, and reduced the selected-layer popup to a compact inverse-scaled
  `S{n} · View` toolbar anchored above the subject where possible.
- Reworked the More control so its native dropdown is positioned below the full
  field toolbar and sits outside the horizontal control scroller. Opening it no
  longer turns the top bar into a vertical scroll rail or clips its options.
- Added the URL-shareable `Custom` arrangement. Selecting it centers current
  layers once; later additions start at the world center while existing manual
  positions and camera state are preserved. Reset layout still deliberately
  recenters and refits every active layer.
- Expanded unit and Chromium coverage for visible-bound hitboxes, compact
  controls, native wheel scrolling versus modified zoom, More-menu geometry,
  Custom add-view preservation, and the existing cross-feature comparison
  journeys.

### Verification

- `CI=true corepack pnpm check` passes formatting, ESLint, media/content
  validation, strict TypeScript, **108/108 unit/component tests**, and the six
  expected invalid-fixture failures. The four existing optional-frontal-view
  content warnings remain unchanged.
- `CI=true corepack pnpm build` passes and prerenders **79/79 static routes**,
  including `/compare`.
- `CI=true PLAYWRIGHT_PORT=3102 corepack pnpm test:e2e` passes **95/95
  Chromium journeys** against a fresh production server in 4.0 minutes; the
  dedicated comparison suite passes **14/14**.
- Manual browser review covered a 1,200 px desktop viewport, a four-view
  two-specimen field, precise outline/hit-path alignment, a 107 × 24 px
  selected-layer toolbar, tight Fit all margins, the More dropdown, and a
  390 × 844 phone layout. No console errors or document horizontal overflow
  were observed in the relevant checks.
- Work remains local on `skull_comparison_page` in
  `/Users/rasmusallesoeenielsen/Documents/skull_website_comparison`; the
  original `skull_website` and separate `preparation_guide_refinement`
  worktree were not modified, and nothing was pushed, merged, deployed, or
  published.

## 0.8 Owner-directed comparison review refinement (2026-09-13)

- Repaired the comparison field interaction model: desktop mouse-wheel and touchpad input pans the field, modified wheel input zooms around the pointer, mobile one-finger vertical gestures remain page scrolling, and two-finger gestures pan/pinch the field. Direct validated WebP sources are used in the field so high zoom does not introduce an additional optimizer blur; the zoom ceiling is now 2,000% so the smallest calibrated lateral views can be inspected at useful size.
- Made the 100 mm scale bar a viewport overlay that opens at the current field's lower-left view position, remains visible while the camera moves, and can be dragged or keyboard-nudged. Re-selecting the active arrangement now reapplies its deterministic layout and resets the camera/opacity state just like Reset layout.
- Reworked automatic placement and overlay behavior: adding or removing any skull/view rebuilds deterministic non-overlapping placements and fits all active views; overlay-pair groups every active matching view across every selected subject rather than only a two-skull lateral pair; layer selection clears from transparent field clicks or Escape; hover no longer paints a frame-sized rectangle; compact labels can be toggled from More and remain screen-sized while zooming.
- Rebuilt the selected-skull rail for dense use: cards are compact, vertically scrollable on desktop at the field-panel height, horizontally scrollable on narrow screens, and support common-name record links, per-card view/opacity controls, card reordering, safe last-card menus, and automatic outside dismissal for open details/dropdowns. Measurement-table headers are human-readable and draggable, with the same order controlling the difference pair.
- Expanded the class-aware table to all recorded measurements. Mixed mammal/bird primary rows consistently use the shared skull-width/skull-height mappings, additional rows expose the selected-profile union, the direction text follows the conditional divider color, and measurement names retain stable methodology links with the calculation explanation in a tooltip.
- Added regression coverage for desktop wheel/pan/selection/scale-bar/arrangement behavior, 1100 px toolbar alignment, 5-subject card/table reorder, all-view overlay, mixed-class rows, full measurement expansion, touch gestures, failed images, print output, no-JavaScript output, site entry points, and accessible/reduced-motion/forced-color states.
- Updated the canonical comparison, design-system, architecture, project-overview, implementation-plan, and status documentation. The original `skull_website` worktree and the separate `preparation_guide_refinement` worktree were not modified; no remote operation was performed.

### Verification

- `CI=true corepack pnpm check` passes formatting, ESLint, media/content validation, strict TypeScript, **105/105 unit/component tests**, and the six expected invalid-fixture failures. The existing four missing-optional-frontal-view warnings remain unchanged.
- `CI=true corepack pnpm build` passes and prerenders **79/79 static routes**, including `/compare`.
- `CI=true PLAYWRIGHT_PORT=3000 corepack pnpm test:e2e` passes **94/94 Chromium journeys** against a clean production server, including all **13 comparison journeys**, in 3.7 minutes. A preliminary non-CI run reused a dev server whose asset graph had been overwritten by the production build; after the exact server was restarted, the affected catalog/Home checks passed and the canonical production run passed in full.
- Manual visual/responsive review covered the comparison page at 1440, 1280, 1100, 1024, 390, and iPhone 11 emulation. The 1100 px desktop rail/panel heights differ only by subpixel rounding, the 1024 px breakpoint switches to the horizontal subject strip, document overflow remains zero, and the desktop/mobile screenshots show the compact workbench and field controls. The field's direct specimen image probe reported the original 3200 px source width.
- Work remains local on `skull_comparison_page` in `/Users/rasmusallesoeenielsen/Documents/skull_website_comparison`; owner review is required before push, pull request, merge, deployment, or publication.

## 0.7 Standalone Skull Comparison authorization and branch boundary (2026-09-11)

- The owner confirmed all eight decisions in `docs/skull_comparison_page.md`, including `/compare`, five subjects, ten active layers, per-subject opacity, explicit alternate-view calibration, a directed difference pair, analytical URL state, unobtrusive print support, and the default SPEC-0001/adult-human comparison.
- Created `skull_comparison_page` from released `main` in a separate worktree. The local `preparation_guide_refinement` branch and its uncommitted guide content were neither merged nor copied.
- The first checkpoint owns the approved plan and ADR. Feature implementation, verification evidence, and later checkpoints will be recorded below as they become true.

### Calibration/data-contract implementation in progress

- Advanced specimen-media and reference declarations to schema version 3 and the compiled collection to schema version 7.
- Added explicit reviewed calibration for 86 eligible specimen views plus the adult-human lateral reference: bounds-based spans for lateral, frontal, dorsal and ventral views, and normalized diagonal landmark spans along one hemimandible for all 18 mandible-dorsal views. Oblique remains uncalibrated and unavailable.
- Added blocking compiler checks for published lateral calibration, view/profile measurement basis, positive source measurements, and the mandible landmark-span requirement. Added a reusable calibration calculation module, focused tests, and `pnpm comparison:audit`.
- `pnpm comparison:audit` reports **87 calibrated and eligible views** (86 specimen views plus the adult-human lateral reference) and **8 explicit media-missing states** (four specimen frontal views and four unsupported alternate reference views), with no calibration-missing or measurement-invalid states.
- `CI=true pnpm check` passes formatting, lint, media/content validation, strict TypeScript, **89/89 unit/component tests**, and the six expected invalid-fixture failures.

### Shared comparison-domain checkpoint

- Generalized each eligible comparison record from one lateral image to an ordered set of calibrated lateral/frontal/dorsal/ventral/mandible views while preserving the existing lateral-image property consumed by specimen pages.
- Kept all 18 published physical specimens eligible rather than restricting selection to taxon defaults. Added taxon/genus identity for deterministic suggestions and profile-aware row-to-measurement mappings for future one-to-five-subject tables.
- Focused comparison/calibration/data tests pass **9/9**, the existing specimen-page component regression passes **8/8**, strict TypeScript passes, and `CI=true pnpm build` prerenders the unchanged **78/78 routes** successfully.

### Static comparison-route checkpoint

- Added the static `/compare` route with the approved SPEC-0001/adult-human default, a compact selected-subject rail, calibrated shared-scale field, semantic class-aware measurement table, directed-difference explanation, comparable-only filter, copy-link action, and low-prominence print action.
- Added resilient versioned URL state for subjects, active views, difference pair, arrangement, and comparable-only filtering. Duplicate, unavailable, malformed, and over-limit values recover to valid state with an explicit notice rather than breaking the route.
- Preserved a useful server-rendered/no-JavaScript default and added stable methodology anchors for measurement-definition links.
- Focused URL-state tests pass **3/3**, strict TypeScript passes, and `CI=true pnpm build` prerenders **79/79 routes**, including static `/compare`. Chromium desktop and 390 px mobile checks show the default subjects and table, no development overlay or console errors, no document overflow, and intentional internal horizontal scrolling for the subject rail and measurement table.

### Interactive workbench checkpoint

- Replaced the static field layout with one calibrated world-coordinate system. Layers retain shared physical scale while visitors freely translate and stack them; the shared camera provides 25–300% field zoom, pointer-centred modified-wheel zoom, background pan, `100%`, `Fit all`, five deterministic arrangements, a 100 mm relative scale bar, reset, and clear recovery.
- Added alpha-path pointer targets, pointer capture and animation-frame transform updates, deterministic keyboard layer order, Arrow/Shift+Arrow movement, explicit forward/back/remove controls, selected outlines, image-failure placeholders, reduced-motion/forced-color support, and transient per-subject opacity that applies to every view of that subject while preserving controls at 0%.
- Added the searchable one-to-five-subject picker, lateral-on-add behavior, compact per-subject view/opacity menus, all five calibrated view types when available, explicit five-subject/ten-layer boundaries, atomic final-view subject removal, difference-pair ID preservation/fallback, and deterministic quick comparisons/contextual additions derived from canonical taxonomy and recorded lengths.
- The semantic table now supports all selected subjects plus any directed difference pair, cross-class limitation copy, comparable-only filtering, stable methodology links, red/green-plus-text direction, ratio output, and a narrow-screen card presentation without changing table semantics.
- Pure URL/transition/layout/suggestion tests pass **11/11**, the existing specimen-page comparison component regression passes **8/8**, strict TypeScript passes, and the production build prerenders **79/79 routes** with static `/compare`. Real Chromium checks exercised alternate-view addition, three-subject selection, URL updates, mammal-to-bird pair switching, 0% multi-layer opacity, keyboard movement, pointer dragging, and the 390 × 844 card table; the document retained zero horizontal overflow and the development overlay/console reported no errors.

### Site-entry and acceptance integration checkpoint

- Added Compare to the global header/footer and sitemap; converted the existing Home Comparison preview into a real whole-card route link; added a preselected `Open full comparison` action to the specimen-page scale card; and added exact-ID Compare actions to taxon/specimen cards and multi-specimen quick views. These remain explicit links rather than a persistent global basket.
- Added focused URL-link, Home, catalog, and specimen-comparison regressions plus a dedicated Chromium workbench suite covering axe, ten mixed-view layers, free pointer movement, directed cross-class semantics, opacity, invalid URL/history recovery, mobile cards, site entry points, two-finger camera gestures, print output/credits, 320 px forced-color/reduced-motion/failed-image recovery, and no-JavaScript output.
- `CI=true pnpm check` passes formatting, lint, media/content validation, strict TypeScript, **102/102 unit/component tests**, and the six expected invalid-fixture failures. `CI=true pnpm build` prerenders **79/79 routes**, including static `/compare`; `pnpm test:e2e` passes **90/90 Chromium journeys** in one clean full rerun. The first full browser attempt exposed one stale three-link specimen-chooser assertion after each row gained its Compare action; the corrected test now asserts three record links and three comparison links and passes in isolation and in the complete suite.
- Work remains local. Nothing was pushed, merged, deployed, or published, and the separate `preparation_guide_refinement` worktree was not modified.

## Preparation refinement checkpoint — troubleshooting layout (2026-09-10)

### Implementation

- Kept the `1.1. Troubleshooting maceration` hierarchy and moved the dark-bone and adipocere thumbnails into a compact left gutter outside each case's divider lines. The thumbnails now stay aligned with the summary row while the native summary remains the only disclosure control.
- Restored one shared minimum summary height for all four troubleshooting cases so image-bearing rows no longer collapse or let their thumbnails overlap the body text. The responsive size is smaller on phones and the layout remains free of horizontal overflow.
- Reworked the adipocere subheadings to use the same IBM Plex Sans family as the case and method titles, with a smaller muted treatment below the body/title hierarchy. Added browser assertions for the left-gutter geometry, equal desktop summary heights and heading typography.

### Local verification

- `CI=true pnpm check` passed formatting, lint, media/content validation, strict TypeScript, **86/86 unit/component tests** and six expected invalid-fixture failures. `CI=true pnpm build` passed with **78/78 static routes**.
- The focused Chromium preparation suite passed **7/7 without retries** against the rebuilt artifact, including the new left-gutter geometry and heading-style assertions, lightbox focus restoration, mobile reflow, axe, no-JavaScript links, deep links, reduced motion, forced colors, failed images and overflow.
- Playwright CLI screenshots at 1280 × 720 and 390 × 844 confirmed compact thumbnails outside the case divider lines, equal desktop summary spacing, centered mobile thumbnails and the smaller muted sans-serif adipocere subheadings.

### Boundary

This layout correction remained local on `preparation_guide_refinement` at this checkpoint. No push, pull request, merge, deployment, analytics configuration or later editorial phase had been started. Owner desktop/mobile review was required before publication.

## Preparation refinement checkpoint — feedback and adipocere guidance (2026-09-10)

### Implementation and content

- Continued the local `preparation_guide_refinement` branch without changing collection CSVs, stable IDs, specimen URLs or routes. This batch responds to the follow-up troubleshooting feedback rather than opening a new editorial page.
- Numbered the five defleshing methods in the workflow, comparison table and disclosure titles. Troubleshooting is now `1.1. Troubleshooting maceration`, a smaller level-4 disclosure indented beneath `1. Water maceration`; its four case details remain collapsed until selected.
- Added square owner-photo thumbnails beside the dark-bone and adipocere case titles. The dark-bone paragraph links “almost black” to the same lightbox, and the above-ground comparison table links “mummification” to the new mummified-badger photograph. Thumbnail controls sit beside their native summaries rather than nesting an interactive link inside a summary.
- Reorganized adipocere into direct “What it is”, “Why it forms”, “How I try to prevent it” and “How to remove it” subheadings. The removal sequence starts with scraping fresh wax, then warm soapy scrubbing, detergent degreasing, a second scrub, a specified 2.5% clear aqueous ammonia solution for stubborn patches, and optional experienced-only nylon brushing. The mummified-tissue troubleshooting case was removed because mummification is a starting condition or above-ground outcome, not a maceration outcome.
- Promoted the two new ignored owner sources `prep_black_discolored_skull.jpg` and `prep_mummified_badger.jpg` as metadata-stripped public derivatives. The preparation manifest contains **18 assets**: 11 owner photographs, one generated degreasing illustration and six generated condition cues. The processor uses deterministic size/quality fallback for large photographs while preserving the existing 750 kB contract.

### Local verification

- `pnpm media:process:preparation` passed with **18 validated preparation WebPs** and metadata stripping; all four owner preparation-photo masters remained ignored staging input.
- `pnpm content:build` passed with 15 published taxa, 18 specimens, 104 specimen assets, 67 search documents, 18 map records, 21 measurement definitions, five preparation stages and 22 guide references. The focused guide unit file passed **11/11**.
- `CI=true pnpm build` passed and prerendered **78/78 routes**. The focused Chromium preparation suite passed **7/7 without retries**, covering the case thumbnails, all four image/lightbox paths, mobile reflow, axe, no-JavaScript direct links, deep links, reduced motion, forced colors, failed images and overflow.
- Playwright CLI visual checks at 1280 × 720 and 390 × 844 confirmed the smaller indented `1.1` treatment, visible square thumbnails while cases are collapsed, and the body-level adipocere lightbox. The complete `CI=true pnpm check` passed formatting, lint, media/content validation, strict TypeScript, **86/86 unit/component tests** and six expected invalid-fixture failures.

### Boundary

This second feedback batch was local only at this checkpoint. No push, pull request, merge, deployment, analytics configuration or later editorial phase had been started. Owner desktop/mobile review was required before publication.

## Preparation refinement checkpoint — reviewed media and disclosures (2026-09-10)

### Implementation and content

- Created the local branch `preparation_guide_refinement` from `main`. The existing static-first guide remained the only route in scope; no collection CSV, stable ID, specimen URL or route was changed.
- Added descriptive `[label](asset:asset-id)` media links to the restricted guide dialect. The brain-material phrase in Water maceration and the adipocere photograph link progressively enhance to native body-level lightboxes with captions, credits, backdrop/Close controls and focus restoration; direct WebP links remain the no-JavaScript fallback.
- Added the owner sources `prep_skull_brain_gunk.png` and `prep_skull_adipocere.jpg` to the maintenance-only source map and promoted only their metadata-stripped `brain-gunk.webp` and `adipocere.webp` derivatives. The preparation manifest contains 16 validated assets: nine owner photographs, one generated degreasing illustration and six generated condition cues.
- Rebuilt Troubleshooting maceration as an outer native disclosure with five collapsed case details. The existing dark-bone, persistent-tendon, lower-jaw and mummified-tissue guidance remains available; the new adipocere case explains what it is, why it forms, practical prevention and a cautious removal sequence. Reviewed practitioner context comes from the [OddArticulations maceration page](https://oddarticulations.com/maceration101/) and [adipocere page](https://oddarticulations.com/adipocere101/), alongside the existing guide sources.

### Local verification

- `pnpm media:process:preparation` passed with **16 validated preparation WebPs** and metadata stripping; the two ignored owner masters remained outside the public checkpoint.
- `pnpm content:build` passed with 15 published taxa, 18 specimens, 104 specimen assets, 67 search documents, 18 map records, 21 measurement definitions, five preparation stages and 22 guide references.
- `vitest run src/domain/guides/guide.test.ts` passed **10/10**. `CI=true pnpm build` passed and prerendered **78/78 routes**.
- The focused Chromium preparation suite passed **7/7 without retries**, covering the two new lightboxes, nested troubleshooting details, desktop/mobile reflow, axe, no-JavaScript direct links, deep links, reduced motion, forced colors, failed images and overflow. The complete `CI=true pnpm check` passed formatting, lint, media/content validation, strict TypeScript, **85/85 unit/component tests** and six expected invalid-fixture failures. The complete Chromium regression passed **82/82 without retries** in 3.7 minutes.

### Boundary

This refinement was local only at this checkpoint. No push, pull request, merge, deployment, analytics configuration or later editorial phase had been started. Owner desktop/mobile review was required before publication.

## 0.6 Google Search Console verification (2026-09-09)

- Added the owner-provided Google Search Console HTML-tag verification token to the root metadata and regression coverage. It is ready to deploy through the normal branch/PR workflow.
- PR #17 merged normally at `611ed3a`; the production HTML now contains the verification tag. The owner should click **Verify** in the URL-prefix property for `https://skullwebsite-xi.vercel.app/`, then submit `sitemap.xml` in Search Console. Indexing is controlled by Google after the sitemap is accepted; no additional application code is required for routine sitemap updates.

## 0.5 MapLibre first-entry reliability correction (2026-09-09)

- Root cause of the production `main` first-entry failure: a client-side App Router transition retained the previous document's default CSP, so the map's route-only worker/tile allowance was never applied. The map client could also be constructed while its grid container measured `0 × 0`.
- Root cause of the v6 branch's solid-color map: the generated same-origin module worker was served under the default CSP with `connect-src 'self'`, blocking its OpenFreeMap vector-tile fetches. The style background rendered, but vector details never became available.
- Fixed the boundary by applying the map CSP to `/maplibre/*` worker assets and entering `/map` from shared header/Home/specimen links through native document navigation. MapLibre now waits for a non-zero `ResizeObserver` measurement, retains a late-loading instance behind a retryable fallback, and adds local marker fallbacks without awaiting optional image decoding.
- Focused browser verification on the rebuilt branch: direct `/map` entry and Home → Map entry both reached `data-map-ready="true"`, displayed the basemap/vector details and collection markers, and showed no `Basemap unavailable` surface. The worker response returned JavaScript with the map CSP. The production build prerendered 78/78 routes.
- PR #16 merged normally at `7abfc642` after all three required checks passed. Production first-entry navigation from Home to `/map` reached `data-map-ready="true"` in a real browser, showed the vector basemap, attribution, and collection markers, and displayed no `Basemap unavailable` surface. Direct production `/map` and the generated worker both returned 200; the worker response was JavaScript and carried the route-scoped OpenFreeMap/worker CSP.
- The connected Vercel production deployment served the merged map build at `https://skullwebsite-xi.vercel.app`; the Vercel Web Analytics dashboard showed **1 visitor, 5 page views, and 0% bounce rate** in the Production / Last 7 Days view after the production verification visits.
- The annotated `v1.0.1` tag is the verified release checkpoint for this follow-up. The map's external OpenFreeMap provider remains an operational dependency, while the semantic specimen list remains the outage fallback.

## 0.4 v1.0.1 production-only Web Analytics follow-up (2026-09-09)

- Created `agent/vercel-analytics` from the released `main` baseline and added the exact `@vercel/analytics@2.0.1` dependency.
- Added a small client-only Analytics island. The root layout renders it only when Vercel build/runtime variables identify the Production environment (`VERCEL=1`, `VERCEL_ENV=production`); local and Preview builds render no component and send no analytics requests.
- Limited the integration to automatic page views in production mode. A `beforeSend` boundary removes query parameters and fragments from tracked URLs so free-form catalog searches and URL-backed map/measurement state are not sent.
- Added the public `/privacy` notice, global-footer link, sitemap route, focused analytics boundary tests, and ADR 0007. The existing same-origin CSP remains the applicable analytics boundary; no wildcard provider or custom event was added.
- Local verification now passes: `CI=true pnpm check` completed formatting, lint, media/content validation, strict TypeScript, 85/85 unit/component tests, and six expected invalid-fixture failures; the default production build prerendered 78/78 routes. A real-browser check rendered `/privacy` at 200 with the expected title/footer link, same-origin CSP, no `Set-Cookie` response, and no analytics request in the normal local build. A separate `VERCEL=1 VERCEL_ENV=production` build injected the expected same-origin `/_vercel/insights/script.js` request; its local 404 is expected because Vercel serves that route only after the project is enabled/deployed.
- The production dependency findings are now remediated in the same focused follow-up: `maplibre-gl` is pinned to patched `6.4.1`, the v6 ESM worker/shared-module pair is generated before `dev`/`build`, and the gray-matter-compatible `js-yaml` resolution is overridden to patched `3.15.2`. `CI=true pnpm audit --prod --json` now reports zero vulnerabilities; ADR 0008 records the compatibility decision.
- Web Analytics is enabled in the connected Vercel project (the Analytics actions menu now offers `Disable Web Analytics`). The Preview deployment `skullwebsite-rmosnjxmf-rasmus-allesoee.vercel.app` for `77cd41f` rendered `/privacy` correctly; it remains protected by Vercel Authentication and is not used as a public-browser map signal. The merged production deployment and dashboard data were verified in the release checkpoint above.

## 0.3 v1.0.0 deployment and release verification (2026-09-09)

- PR #14 (`feat: prepare first public release`) merged normally into `main` at `61964d1` after GitHub CI passed on head `5bf8490c98a467646754eb9dbcccb37a36013644`. The release tag `v1.0.0` was created on that merge commit and pushed; GitHub release notes are published at the repository's v1.0.0 release page.
- Git-connected Vercel project `skull_website` now builds Preview deployments for branches/PRs and Production deployments from `main`. The successful production deployment is `dpl_4CmLmwUjt3XQsy5Nd3vCR1Nh8T8H`, with stable aliases `https://skullwebsite-xi.vercel.app`, `https://skullwebsite-rasmus-allesoee.vercel.app`, and the `main` branch alias. Its Vercel build used Node `24.x`, compiled the content pipeline, and prerendered 77/77 routes.
- Production HTTP checks returned 200 for `/`, `/species`, `/map`, `/methodology`, `/guides/skull-preparation`, `/robots.txt`, and `/sitemap.xml`. Headers include the expected HSTS, CSP (with MapLibre's route-scoped OpenFreeMap exception only on `/map`), `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY`. Canonical URLs, sitemap, robots, and WebSite JSON-LD resolve to the assigned production domain.
- Real-browser production smoke passed for Home and Map: the Home field exposes ten specimen links and the full collection hub; Map reports 18 mapped records, 18 accessible specimen links, two visible clusters, attribution, and `Map and specimen list are ready.` The browser console had zero errors; one non-fatal CSS preload warning remains.
- Rollback control was exercised with a second successful production deployment of the same commit (`dpl_Zd23tbZVP8SHsGTBRA5ADmLL5YPx`): production was rolled back to the first successful deployment, returned 200 with the expected security headers, and was restored by promoting the second verified deployment. The failed initial Node-engine deployment remains in Vercel history but was never used as a rollback target.
- No Vercel Web Analytics package, tracking script, custom events, or cookies are part of v1.0.0. This preserves the documented v1 no-analytics boundary while the owner learns the platform and decides whether the optional analytics feature belongs in a later release.

## 0. Phase 6 complete audited migration (2026-09-08)

- Added an executable source audit with exact SHA-256 fingerprints and explicit dispositions for every updated raw taxon/specimen row and every reviewed source image.
- Applied the owner-approved canonical proposal. Schema version 5 adds a validated `species_name + specimen_id_raw` curator crosswalk, exact non-negative `missing_teeth_count`, mammal postorbital/interorbital widths, and the owner-preferred skull-measurement column order.
- Retained all owner amendments: added bird skull masses and stone-marten measurements, corrected age/location and whitening records, measured body masses of 8,050 g and 8,600 g, and the owner-classified `SPEC-0014` trauma observation.
- Permanent IDs are assigned sequentially from the next unused collection-wide `SPEC-####` only when a new physical specimen passes review. They are not based on acquisition date, species name, weight, measurements, or raw row position. The per-taxon raw label remains a review crosswalk and never owns a URL.
- `pnpm migration:audit` passes with 15/6/1 taxon and 18/31/3 specimen published/deferred/rejected dispositions. `pnpm migration:prepare` reproduces canonical content with zero differences. The complete `pnpm check` passes formatting, lint, media/content validation, strict TypeScript, 78/78 unit/component tests, and six expected invalid-fixture failures; the production build prerenders 77/77 routes.
- The full Chromium regression passed 75/77 journeys on its first run; both failures were stale migration-dependent expectations/timing, not product regressions. After correction, the two focused journeys pass. The Phase 7 browser/security/accessibility matrix remains the active release gate.

## 0.1 Phase 7 local release hardening (2026-09-08)

- Finalized the owner-selected v1 identity and boundary: `Skull Collection`, public contact `rasmus.allesoee@gmail.com`, the existing repository favicon, and the assigned Vercel domain until a custom domain is chosen. The first technical release explicitly deferred the separate Guides hub, Contribution, About, Rights, Privacy, Accessibility, broader-methodology, comprehensive-tree, and standalone-Comparison routes without weakening their underlying code/data requirements; v1.0.1 now adds only the concise Privacy and analytics notice required by the approved telemetry integration.
- Added environment-aware canonical URL resolution, WebSite structured data, the public footer contact, complete sitemap-route checks, and route-aware least-privilege security headers. The Map CSP alone permits the reviewed OpenFreeMap tile/style endpoints and workers; all other routes retain the stricter default policy.
- Upgraded Next.js and its ESLint configuration from 16.2.12 to 16.3.4 and Sharp from 0.35.3 to 0.35.4 after the production audit identified patched transitive Sharp/libvips and PostCSS advisories. `pnpm audit --prod` now reports no known vulnerabilities.
- Consolidated self-hosted font declarations into the route stylesheet, prioritized only the Home LCP specimen image, lowered noncritical image priority, and deferred offscreen Home-card rendering. The final local Lighthouse 13.4.1 mobile samples are: Species 93/100/100/100 with 2.6 s LCP and 0.001 CLS; Home 85/100/96/100 with 4.1 s LCP and 0.001 CLS; Map 71/100/100/100 with 3.9 s LCP and 0 CLS. Accessibility, Best Practices, and SEO meet their budgets; Home/Map performance and LCP remain below target in the simulated local profile and must be re-measured on Vercel Preview/CDN before the release gate can pass. The interactive Map was not replaced with a click-to-load shell solely to improve a synthetic score.
- Final local verification: `CI=true pnpm check` passed formatting, lint, media/content validation, strict TypeScript, 81/81 unit/component tests, and six expected invalid-fixture failures. Next.js 16.3.4 built all 77/77 static routes. Chromium passed 79/79 browser journeys without retry. The Firefox/WebKit matrix passed 153 journeys with four intentional Chromium-protocol skips; its single Firefox popup-wheel timing flake was corrected and then passed six consecutive Firefox/WebKit runs with retries disabled.
- Manual production-render inspection covered Home at 1440×900 and 390×844, the mobile Species catalog, and the mobile Map menu layered above the map/control surface. No horizontal overflow or menu obstruction was observed. Owner-supplied untracked `agent_context` files and ignored Lighthouse/browser artifacts remain outside the release checkpoint.
- Final owner review found three release blockers, now corrected locally. Schema version 6 replaces the mistakenly public `distinguishing_features` field with a dedicated blank-by-default `condition_description`; all personal distinguishing notes were scrubbed from canonical data, the migration declaration, generated output, and public UI. True-scale comparison now admits every published specimen with measured/approximate maximum length and an oriented lateral image, so all 18 current specimens—including secondary badger and seal records—are eligible. The Map fallback-class filter now uses one valid MapLibre expression dialect, and recoverable pre-load provider events no longer dismiss a map that can still finish loading.
- Focused verification for those corrections: the Phase 6 audit still accounts for 22 taxa, 52 specimens, and 104 PNGs; `migration:prepare` reports zero canonical differences; the complete `pnpm check` passes with 82/82 tests and six expected invalid-fixture failures; and the production build prerenders 77/77 routes. A development-browser reproduction reaches `data-map-ready=true`, exposes two accessible clusters, shows no fallback, and logs no errors. Four affected production-browser journeys pass without retry, covering normal Map readiness, WebGL/provider failure, condition rendering, and comparison on a newly measured secondary specimen.

- The first Vercel Preview attempt reached the build but Vercel's Node 24.19.0 runtime rejected the former exact `24.18.0` engine constraint. The package now accepts `>=24.18.0 <25`, retaining 24.18.0 for local validation while allowing Vercel's current Node 24.x patch release. `.vercelignore` excludes ignored owner/staging/build output from CLI uploads; the first dry-run now sends 358 files / approximately 31 MB instead of the local 1.6 GB working tree.

### 0.2 Map provider error handling correction (2026-09-08)

- Root cause: the release-hardening change removed MapLibre's `error` listener. MapLibre therefore reported an expected aborted style request from development Strict Mode teardown, or a transient provider failure, as an unhandled `AJAXError` in the Next.js development overlay. The current OpenFreeMap Fiord endpoint and its dependent tile, sprite, and font endpoints respond successfully; the collection data and map projection were not the cause.
- Fixed locally by binding a lifecycle-aware MapLibre error listener, ignoring stale/disposed map instances, and retaining the existing delayed user-facing fallback only when the active map never loads. The semantic specimen list and exact links remain available in a genuine provider outage.
- Verification: `CI=true corepack pnpm build` prerendered 77/77 routes; `PLAYWRIGHT_PORT=3102 corepack pnpm test:e2e tests/e2e/map.spec.ts` passed 23/23 journeys including the new no-`AJAXError` provider-failure assertion; and `CI=true corepack pnpm check` passed formatting, lint, media/content validation, TypeScript, 82/82 unit/component tests, and six expected invalid-fixture failures. This correction is local only; no push, PR, merge, or deployment was performed.

## 1. Historical Preparation publication checkpoint

This checkpoint recorded the verified owner-approved Preparation milestone before it was published from `agent/skull-prep-release`. It subsequently merged through PR #13; Phase 6 began on `agent/v1-release` from updated `main`.

## 1.0 Owner-authorized Skull Preparation guide

### Implementation and decisions

- Replaced the existing `/guides/skull-preparation` outline with a complete static guide: preparation/separation/skinning, five defleshing methods, degreasing, optional whitening, tooth/jaw assembly, dry storage and documentation. Five illustrated workflow stages expose phase/method links; four visible comparison tables and three native detail disclosures support the prose.
- Added a sticky compact contents control and native modal drawer with reading-position cues, keyboard wrapping, Escape/backdrop/Close restoration and destination focus. The full prose, figures, tables and native contents disclosure work without JavaScript; mobile comparison rows remain labelled and semantic.
- Canonical restricted MDX compiles to `.generated/preparation-guide-v1.json` without executing JSX or reading staging input. Thirteen claim-linked references use the shared profile/guide citation component and one reference list. Null publication years render `n.d.` rather than guessed dates.
- Promoted six owner-authorized photographs and one explicitly labelled AI degreasing illustration into seven metadata-stripped WebPs (1,401 KiB total). The new media command and normal content/media validation enforce declaration/use parity, dimensions, size and metadata removal. Original photographs, brief and generated master remain ignored.
- Kept collector practice distinct from sourced guidance. Corrected airtight-container/venting advice, explained ambiguous developer dilution, treated whitening as optional and distinguished the mandibular symphysis from the jaw joints. Exact species/age timing and a universal optimal temperature were not invented; specialist solvent options retain concentration-specific safety boundaries. The concise system reference and generation prompt are in [skull_preparation_guide.md](skull_preparation_guide.md).
- Updated Home link wording, relevant existing journeys, canonical architecture/content/design/plan documents and the repository index. No collection record, stable URL, rights grant, Guides hub or other phase changed.

### Verification

- Pinned Node 24.18.0 / pnpm 11.21.0. `CI=true pnpm check` passed: formatting, ESLint, media/content validation, strict TypeScript, **76/76 unit/component tests**, and **six expected invalid-fixture failures**. Four existing missing-optional-frontal-view warnings remain unchanged.
- Production build passed and prerendered **77/77 routes**, including the complete guide. The final build was repeated after the visually identified procedure-numbering correction; focused formatting/lint checks also passed.
- Full Chromium regression: **76/76 passed**, without retries, in 3.4 minutes. After the route-only procedure-marker correction, the final focused guide suite passed **5/5 without retries** in 21.7 seconds, including a visible-numbering assertion. Coverage includes all workflow/citation destinations, hash/history behavior, drawer focus trapping/restoration, axe, 320/360/390/768/1024 px reflow, no JavaScript, reduced motion, forced colors, failed images and absence of map/search requests from the guide.
- Manual production visual review: 1440×900 overview; 390×844 workflow, stacked comparisons and drawer; 360×800 prose; and 720×900 effective-200%-width comparison. The 720 px measurement confirmed document width exactly equals viewport width; automated phone/tablet checks also found no horizontal overflow. Screenshots remain ignored under `output/playwright/`. The final marker check confirms numbered procedures survive the global style reset.
- Scope and ignored-file audit: only intended guide code/content/curated media, required integrations, tests and canonical documentation belong to the checkpoint; owner context, raw masters, generated output and unrelated screenshots are excluded.

### Next step and boundary

The guide is ready for owner desktop/mobile review. Source-check status is an editorial review, not independent professional certification; timing ranges and collector observations remain labelled. No push, PR, merge, deployment, remote CI, or later phase was performed or authorized.

## 1.0.1 Owner-directed Skull Preparation feedback v1 overhaul (2026-09-07)

### Beginner content and source model

- Rewrote the guide around the decisions a first-time preparator actually makes: how to assess a find, choose among five defleshing methods, recognise the endpoint of each phase, recover from common problems and decide when optional whitening or recordkeeping is useful. Practical first-person observations remain explicit; community practices are attributed rather than presented as universal rules.
- Expanded the bibliography from 13 to 20 claim-linked sources using the owner-supplied Reddit guide and two local PDFs plus reviewed museum, practitioner and chemical-safety material. Water maceration now covers pressure-safe winter opening, useful temperature/time ranges, partial water changes, nasal/braincase rinsing and loose-tooth handling. Dermestids, burial, above-ground decay and controlled heat each have method-specific setup, timing, finish and risk guidance.
- Made detergent the accessible default degreaser, added a method comparison and practical ammonia/acetone procedures, and placed the supplied oily-patch photograph at the point where visitors decide whether degreasing is complete. Corrected the cream-developer dilution to one part 12% product with four to six parts water (approximately 1.7–2.4%) and added a local acetone recovery procedure for a wrongly glued tooth.

### Page and interaction refinement

- Rebuilt the five-stage overview as bounded workflow cards with internal hierarchy and explicit `Move on when` outcomes. H1 is brass/bold, H2 brass/regular and H3 brass/italic; redundant source/provenance/meta labels were removed from the visible page.
- Added 13 native method/procedure disclosures and six semantic comparison tables. Contents/hash links reveal their target disclosure; all prose and controls remain useful without JavaScript. Inline citation numbers now open a compact single-source native popover while the complete reference list remains the static fallback.
- Expanded the curated set from seven to eight metadata-stripped WebPs by processing the supplied oily-patch photograph. No standalone Fanola bottle photograph was present in the supplied staging files, so the existing treatment photograph remains and no unreviewed third-party product image was introduced.

### Verification and boundary

- Pinned Node 24.18.0 / pnpm 11.21.0. Final `CI=true pnpm check` passed formatting, ESLint, media/content validation, strict TypeScript, **76/76 unit/component tests** and **six expected invalid-fixture failures**. The existing four missing-optional-frontal-view warnings remain unchanged. Media validation confirms eight preparation derivatives; content compilation confirms five workflow stages and 20 references.
- Production build passed and prerendered **77/77 routes**. The final full Chromium regression passed **76/76 without retries** in 3.0 minutes, including the focused **5/5** preparation journeys. Preparation coverage includes all methods/references, the citation popover, drawer focus, mobile disclosures, axe, no JavaScript, deep links, reduced motion, forced colors, failed images and overflow.
- Manual production review at 1440 × 900 and 390 × 844 confirmed the revised workflow hierarchy, mobile stacking, opened maceration disclosure and compact citation popover. The production console contained no errors.
- The work remains local on `agent/skull-prep-page`. Owner review is required before any commit publication, push, pull request, merge or deployment; no later phase was started.

## 1.0.2 Owner-directed Skull Preparation condition-table refinements (2026-09-07)

### Content and media

- Added `Fresh animal body` to the “Before you begin” starting-condition table and revised every row’s “Best place to start” text so it uses general preferred-method wording where several defleshing routes remain suitable.
- Added brass internal links from the table to separation, skinning, rehydration, defleshing, degreasing, whitening and assembly anchors. The renamed “Key watch-out” column now gives one distinct practical warning or diagnostic clue for each starting condition.
- Generated and curated six coherent square *Vulpes vulpes* condition thumbnails for fresh body, fresh/frozen head, partly decomposed head, dry/mummified head, greasy bare skull, and clean grease-free skull. They are explicitly labelled AI-generated visual cues rather than collection evidence, processed through the existing metadata-stripping preparation-media pipeline, and retained alongside the eight existing guide assets.

### Interaction and implementation

- Extended the restricted guide dialect with only validated `[label](#stable-id)` links and `![alt](asset:asset-id)` preparation-media tokens. Unknown anchors, unsupported syntax, undeclared media, and unused media still fail the content contract.
- Added a progressively enhanced native condition-image quick preview. Each thumbnail uses a validated size-versioned direct asset URL so replacement derivatives cannot remain hidden behind a stale optimizer cache. Without JavaScript, it remains an ordinary image link; with JavaScript, it opens an accessible native dialog, closes from its outside backdrop, and restores focus on close. The table remains semantic and usable on narrow screens.
- Clarified degreasing timing as specific to the documented clear dish-detergent bath (roughly 1:10–1:20 soap-to-water), while noting that formulation, concentration, temperature, ammonia and acetone change the timing and safety profile.

### Verification and boundary

- Reprocessed and validated fourteen preparation WebPs with sRGB conversion, full square/aspect preservation, no EXIF/IPTC/XMP metadata, 1000–1600 px longest-edge bounds and the existing per-file size contract.
- Added parser/media-parity and focused browser assertions for linked start points, condition thumbnails, quick-preview fallback, and detergent-specific timing. The complete guide remains static-first and no-JavaScript useful.
- Final validation after the copy and illustration refinement passed formatting, lint, media/content validation, strict TypeScript, **78/78 unit/component tests**, **six expected invalid-fixture failures**, the production build (**77/77 routes**), and the focused preparation browser suite (**6/6**). The new outside-backdrop dismissal and focus restoration are covered by the browser test.
- The refinement remains local on `agent/skull-prep-page`; no push, pull request, merge, deployment or later phase was started.

## 1.1 Owner-authorized Home redesign milestone

### Static-first hero and complete specimen coverage

- Replaced the old single featured skull with a compact 2D specimen field beside the concise introduction and primary Species action. One coherent ten-slot arrangement is prerendered as ordinary exact specimen links; JavaScript enhances only visual-image depth response, identity disclosure, touch selection, and the optional arrangement control.
- Deterministically distributes all 18 published physical specimens across three ten-slot arrangements with deliberate overlap between arrangement windows. Only the active ten images render, so the coverage strategy does not eagerly request the complete 104-image library. A privacy-neutral local visit cursor advances the next opening, and the explicit `Another arrangement` control remains secondary to the catalog action.
- Uses a lateral-dominant view mix with reviewed oblique, frontal, dorsal, ventral, and mandible media. Desktop pointer motion and mobile touch movement change only route-local CSS variables on the visual image; fixed semantic link boxes do not move under the pointer or focused control, while enhanced pointer/touch hit regions follow alpha-derived silhouette paths. Focus provides the same compact identity and visible emphasis; Space/Enter follow the exact specimen link. On touch, the first tap selects and reveals the compact name/scientific name/ID card, and the second deliberate tap opens the same route. The field allows native two-dimensional panning and pinch zoom without a redundant mobile action button.
- Each placement now carries one normalized depth value. Scale, sharpness, brightness, contrast, opacity, shadow, parallax travel, and base stacking are derived from that single value, while focus raises only the visual image at its existing location. The composition uses constrained art-directed slots with distributed foreground, midground, and background weight rather than independent per-slot depth cues.
- Identity disclosure is a field-level boundary-aware card: it prefers above the focused specimen, falls back below/left/right, and clamps to a 12px safety margin inside the responsive field so edge specimens never clip their labels.
- Reduced motion removes parallax, mobile repulsion, and nonessential transitions. The field keeps ten 64px-minimum link boxes, no horizontal overflow, stable layout, and usable links under forced colors, failed imagery, or disabled JavaScript.

### Small-touch floating-field refinement (2026-09-02)

- Added a mobile-only focus response that treats the selected specimen as a temporary repulsion point. Nearby visual layers move a few pixels away with a smooth distance-weighted falloff; the selected layer stays anchored, and every displacement is clamped against an 8px field safety margin.
- Kept the desktop pointer/hover experience unchanged. Repulsion is applied only to visual-image descendants; semantic links and alpha-derived SVG hit paths remain stationary so focus cannot drift or make an overlapping specimen unreachable.
- Reduced-motion mode clears the response, outside selection clears all displacement variables, and arrangement/resize observers recompute only the active small-touch field.

### Owner-directed mobile repulsion visibility correction (2026-09-05)

- Increased the small-touch repulsion falloff so nearby skulls visibly separate on a tap while distant layers remain quiet. The response remains visual-only, safe-area-clamped, and capped at 24 CSS pixels; the selected skull and every semantic hit path remain stationary.
- Outside dismissal now clears the visual displacement synchronously, preventing a stale settling state after the identity card closes. Desktop pointer parallax remains unchanged and never receives the touch-only variables.
- Added regression coverage that requires measurable neighboring movement, verifies the mobile reset, and asserts desktop pointer parallax still operates with zero mobile displacement.

### Compact exploration hub and reviewed previews

- Preserved the six canonical counts: 13 published species-level taxa, 18 physical specimens, 2 classes, 6 orders, 11 families, and 15 genera.
- Replaced the old Find a skull, Browse by class, Home Collection tree, Geographic records, and Behind the collection sections with one compact two-column-to-single-column hub. Species remains the strongest route; Map, Measurements, and Preparation use full-card real links; Skull Comparison is equally designed but explicitly non-navigating and labelled `Coming soon`.
- The Map preview now uses the owner-supplied feature thumbnail rather than an abstract SVG plot. It has no MapLibre, provider tile, search, control, or result-rail code. Measurements, Preparation, Species, and Comparison likewise use the five reviewed owner-supplied static thumbnail derivatives, while their destination behavior remains in the live routes or explicit `Coming soon` state.
- Processed the owner-authorized Home PNG/JPEG sources into five 1200 px-longest-edge sRGB WebPs. The committed public derivatives contain no EXIF/GPS/ICC/IPTC/XMP; all source images remain untracked staging input. `content/home/home-media.json`, `pnpm media:process:home`, normal content compilation, and `validate:media` now own and verify this boundary.

### Verification result

- Focused model/component tests prove exact all-record coverage, bounded states, exact URLs, counts, live destination links, non-linking Comparison state, removal of retired sections, and monotonic depth presentation.
- Production build prerenders all 77 routes. The complete 71-test Chromium regression and updated Home journeys cover axe, exact metadata/links, ten-slot varied-view coverage, coherent depth attributes, arrangement cycling, keyboard Space navigation, focus stability, first/second-touch behavior, mobile touch parallax, boundary-aware identity cards at desktop/mobile edges, 1440/820/390/360 px reflow, 44px-plus targets, reduced motion, forced colors, failed thumbnail media, static/no-JavaScript output, desktop pointer-parallax isolation, and existing catalog/taxonomy/sitemap regressions.
- Manual production screenshots at 1440×900, 820×900, 390×844, and 360×800 show the intended desktop/tablet/mobile compositions with zero horizontal overflow. No MapLibre canvas or dead Comparison route appears on Home.

### Scope result

The Home milestone and this bounded feedback refinement are complete locally and ready for owner product review. No standalone comparison page, preparation procedure content, taxonomy architecture, collection identity, remote publication, deployment, or later phase was added.

## 1.2 Owner-authorized Measurements milestone

### Canonical content, media, and geometry

- Added `content/methodology/measurement-definitions.csv` with the owner-supplied 21 numbered names and exact landmark/method descriptions, plus `measurement-reference.json` with five stable diagram/media records and 24 independent SVG occurrences. Definitions and occurrences cross-validate in both directions; numbers 1 and 2 intentionally repeat across views.
- Verified every annotated/raw pair before encoding overlays. Lateral, dorsal, ventral, and canine pairs are exactly `6000 × 4000`; mandible is `6200 × 4133`. Pixel comparisons retain 97.875–99.364% identical canvas pixels outside the added annotation layer, and the verification command confirms each encoded primary line and label against the corresponding white/red annotation pixels. All five mappings therefore use an identity transform.
- Added a dedicated Sharp processor and validator. Only the unannotated raw sources produce the five committed transparent sRGB WebPs under `public/media/methodology/`; the 1.0 MiB public set has no EXIF/IPTC/XMP, preserves aspect ratio, and stays below the 3200 px/5 MB limits. Raw/annotated PNGs and the migration CSV remain ignored staging evidence.
- The normal content build compiles `.generated/measurement-reference-v1.json` without reading `agent_context`. It preserves the original high-resolution coordinate systems for image/SVG registration while the browser receives smaller curated rasters.

### Page, interaction, and integration

- Added a statically generated `/methodology` route titled `Measurements`, with canonical metadata, breadcrumb, compact use guidance, five-figure responsive reference board, complete 21-row semantic table, and honest collection-reference scope rather than a universal-standard claim.
- Each numbered occurrence is an independent keyboard-focusable SVG group containing its dimension line, arrowheads, dashed extensions, and registered label. Hover/focus shows the measurement name; pointer/keyboard activation opens one compact non-modal detail panel; first touch shows a name preview with explicit details action; second touch opens details; Escape/close restores keyboard focus; outside activation clears selection; and every repeated occurrence highlights together.
- Desktop leads with paired dorsal/ventral figures, follows with a cropped wide lateral view, and pairs cropped mandible/canine figures on the lower row. At 720 px/effective 200% and 390/360 px, figures stack, preserve complete anatomy/overlay composition, permit native page zoom/pan, and create no page overflow. The table changes to semantic stacked rows on narrow screens.
- The complete figures and table render before client JavaScript and remain useful with JavaScript disabled. Image failure retains the figure title and an explicit table fallback. Forced colors, reduced motion, keyboard state, accessible non-modal detail semantics, axe, and the repository shell are covered.
- Added `/methodology` to header/footer navigation, Home, sitemap, metadata, and the existing specimen Measurement guide. The specimen dialog remains a concise profile-specific stored-field guide and explicitly distinguishes the broader illustrated vocabulary so it does not silently redefine legacy values.

### Scope result

The bounded Measurements milestone is complete locally and ready for owner product review. No specimen-schema/value migration, formal citation fabrication, age/condition methodology, other editorial page, push, pull request, merge, or remote CI was performed.

## 1.3 Owner-directed Measurements feedback v1 refinement

- Removed the redundant page intro, secondary interaction-state explanation, image-credit strips, and remote clear-selection control. The page now begins directly with `Illustrated reference`; selecting outside the active measurement and its related surfaces clears state in place.
- Corrected lateral #1/#2 and mandible #10/#11 guide geometry against the revised annotated sources. Lateral #2 now uses #1's anterior guide; the two lateral posterior guides reach their separate landmarks; mandible #11 uses #10's posterior guide. Source verification now checks these feedback-critical dashed segments as well as primary lines and labels.
- Replaced viewport-scaling SVG markers with stroke-relative arrowheads and butt-ended primary lines, and enlarged label rings while reducing numeral size. Arrowheads remain visible at narrow widths and the line no longer protrudes beyond the tip; one- and two-digit labels retain clear ring spacing.
- Added validated non-destructive presentation viewports. Dorsal and ventral lead at equal size, lateral follows full width, and mandible/canine share a wide row; the original WebPs and high-resolution registration coordinates are unchanged.
- Replaced the large blocking native modal with a compact fixed non-modal name/number/description panel. There is no backdrop or blur; the board remains interactive, and Visual Viewport tracking plus inverse scale keeps the panel in the visible corner while the page is zoomed and horizontally panned.
- Restyled the one-tap mobile preview as a full-width dark/brass row with left-aligned name and right-aligned action. Its state persists through mobile detail close, while the desktop hover tooltip is suppressed. Table number actions now isolate and move focus to the preferred existing diagram instead of repeating the table description; measurements 1 and 2 deliberately target lateral skull.

## 1.4 Owner-directed Measurements feedback v2 refinement

- Made outside dismissal movement-aware: only a primary pointer tap that travels no more than 10 CSS pixels clears the active measurement. Pointer cancellation and multi-touch are ignored, so vertical/horizontal scrolling preserves the selected annotation, touch preview, or open detail surface.
- Replaced the static desktop tooltip position with an anchored, placement-aware tooltip that prefers the space above the active number and falls back to below/left/right while remaining inside the diagram and visible visual viewport. Mobile touch previews retain the below-diagram default but move above or beside the active annotation when the viewport would clip them.
- Kept table-origin selection context through dismissal: clearing a selection activated from the definitions table returns the view to the table and restores the table action focus without changing diagram-origin behavior.
- Removed source-only parentheticals from the canonical descriptions (including the five feedback-listed labels and the matching #8 note); no formal citation records were invented.
- Tightened the dorsal/ventral presentation viewports to `[1450,0,3650,4000]`, reduced the dorsal #12 ring radius to keep its lower edge in-bounds, and moved the paired-to-stacked board breakpoint to `51.25rem` (~820 px). Source dimensions, identity registration, and measurement coordinates remain unchanged.
- Added regression coverage for swipe preservation, dynamic desktop/mobile tooltip containment, table return, source-note removal, dorsal #12 clearance, and the 900/819 px layout switch.

## 1.5 Owner-directed Measurements feedback v3 refinement

- Replaced the full-width mobile preview row with a compact, semi-transparent brass-outlined name control. The visible `View details` action is removed; tapping the measurement name opens the same detail surface as a second tap on the annotation.
- Mobile placement now prefers a compact extension below the diagram when it is visible, then uses the same above/below/left/right anchor candidates as desktop, and finally clamps to the visible viewport bottom. This preserves the skull and landmarks while keeping the preview reachable during page scrolling.
- Added touch regression coverage for compact sizing, the removed action button, tappable-name details, and retained second-tap behavior.

## 1.6 Owner-directed Measurements/map follow-up refinement

- Table-origin dismissal now returns to the exact definitions-table row that launched the isolated diagram measurement, while preserving the originating number’s focus and reduced-motion behavior.
- Raised the shared site-header stacking context above route-level map controls so the mobile Menu disclosure remains visible in front of the map toolbar.
- Added focused regression coverage for the originating-row return and mobile menu layering.

## 2. Focused Phase 5 collection map

### Canonical projection and route isolation

- Added a deterministic schema-v2 map projection generated from the same compiled published collection as routes and search. It retains all 18 published specimens as semantic map records and emits 18 valid point features; unknown-coordinate records remain supported as list-only records and are never geocoded. Canonical coordinates remain unchanged, while coincident approximate records receive deterministic 40 m presentation offsets for high-zoom selection.
- Added a statically generated `/map` shell. MapLibre GL JS and its CSS load only below the map route, while the complete semantic result list and exact specimen links remain useful without JavaScript.
- Added a replaceable OpenFreeMap provider adapter with only the supported Fiord, Dark, Positron, Liberty, and Bright vector styles. Unsupported satellite, hybrid, and terrain options were not fabricated.
- Added a route-specific content-security policy limited to same-origin assets, blob workers/images, and the selected OpenFreeMap origin; no analytics, cookies, tracking, runtime database, or other provider was introduced.

### Discovery, location semantics, and synchronization

- Reused the established specimen search, higher-rank scopes, class filter, controlled facets, numeric ranges, and missing-data semantics. Map results are specimen-based even when a higher taxon such as Carnivora supplies the scope.
- URL state preserves query, taxonomic scope, class/facets/ranges, selected specimen, supported style, and the explicit uncertainty toggle. Camera position remains transient; invalid or unavailable IDs recover with an honest status and the full filtered list.
- Exact and approximate coordinates use distinct marker treatment and text. Approximate specimens can display geodesic uncertainty areas from canonical metre radii; zero uncertainty produces no circle, and missing coordinates never become inferred points.
- Added class-specific mammal, bird, and fallback marker shapes generated locally. Marker, precision, selected, uncertainty, and cluster states never depend on color alone.

### Clustering, popups, list, and responsive behavior

- Added deterministic clustering with count-scaled markers and synchronized keyboard-operable DOM controls. Activating a cluster opens one anchored, viewport-aware, internally scrollable popup containing every physical specimen in the cluster exactly once.
- Added individual specimen popups with lateral image, names, immutable ID, location/date, explicit precision/uncertainty, and an exact record link. `/map?specimen={id}` selects, focuses, and exposes the same specimen in the semantic list.
- Desktop uses a viewport-dominant map beside an independently scrolling result rail. Narrow screens retain the map as the primary surface and expose the complete results in a bounded drawer/sheet without horizontal overflow.
- Added no-WebGL, MapLibre-load, and provider-style failure states that preserve search, filters, location meaning, and every exact list link. Reduced-motion, forced-color, keyboard, no-JavaScript, mobile portrait/landscape, and effective reflow behavior are covered.
- Added `View on map` beside valid specimen locations without embedding MapLibre on specimen routes. Home's lightweight geographic preview now links to the functioning central map.

### Owner-directed map interaction refinement (2026-08-28)

- Individual map popups now display the lateral subject from its compiled alpha bounds with preserved aspect ratio, centering the skull in the bounded image stage instead of allowing transparent margins to push it below the metadata.
- Search submission closes the autocomplete surface on Enter, including the mobile keyboard action; an active highlighted suggestion is still selected before the surface closes.
- Clustering uses a marker-scale screen-space radius so points remain separate until they are close to physical contact. Keyboard cluster controls are mounted inside MapLibre's interactive canvas container, so wheel input over a marker or cluster continues to zoom the map.
- Desktop popups remain on the left side of their marker and are clamped to the map viewport when a marker is near an edge. Popup wheel/touch handling prevents page scrolling while preserving scrolling inside a cluster's specimen list; narrow layouts retain the centered mobile fit.
- Basemap style changes preserve the current camera. Closing an unfiltered popup preserves manual exploration and closing a filtered popup returns to the current filtered collection fit; semantic result-list selection follows the same rule.

### Owner-directed marker icon refinement (2026-08-29)

- Added generated transparent `128 × 128` WebP marker assets at `public/media/map/mammal-marker.webp` and `public/media/map/bird-marker.webp`. The mammal is a front-facing head with ears, eye sockets, muzzle, and nose; the bird is a right-facing head with crest, eye, and pointed beak.
- MapLibre loads the reviewed local icons before creating the specimen layers, with the previous procedural shapes retained as per-icon fallbacks. The map key reuses the same assets rather than approximating them with a circle and diamond.
- Measured visible alpha bounds are `110 × 112` for the mammal and `106 × 93` for the bird. The bird layer uses a `0.675` optical icon scale against the mammal's `0.56`, equalizing visible marker height without distorting the generated profile; the key applies the same `1.2×` correction.
- `CI=true corepack pnpm check` passes. The rebuilt `CI=true PLAYWRIGHT_PORT=3102 corepack pnpm test:e2e tests/e2e/map.spec.ts` run passes `19/19`; headed desktop and `390 × 844` visual checks show equal marker scale, and both local marker assets return HTTP 200.

### Owner-directed map records/list/key refinement (2026-08-29)

- Added a schema-v2 display projection with deterministic 40 m offsets only for groups of coincident approximate coordinates. Canonical coordinates and geodesic uncertainty areas remain centered on the supplied source location, while high-zoom map points remain individually selectable.
- Made the desktop published-record rail open by default and hideable/restorable through the result-count control. Mobile retains the closed-by-default result sheet and existing open/close interaction.
- Reworked result rows around the owner mockup: removed repeated exact/approximate location wording, added Danish names, enlarged lateral thumbnails, and placed the date before the exact `View specimen` action in the compact footer.
- Rebuilt the map key from the actual local marker assets, the approximate marker-ring treatment, and the circular dashed uncertainty-area glyph. Moved the key outside the mobile active-state scroller so its disclosure remains visible and usable.
- Hardened touch activation for mobile MapLibre layer taps with a movement threshold and synthesized-click suppression. Mobile popup cards now stay fixed within the map surface while the map is panned, preventing the card from jumping with the marker; desktop popup tracking is unchanged. The development map CSP permits React/Turbopack's required `unsafe-eval` diagnostics only in development, removing the misleading issue badge without weakening production CSP. The approximate-location key now shows only its neutral outer ring.
- Kept narrow approximate-location popup cards within their bounded height by placing Precision and Uncertainty radius side-by-side while retaining full-width Location and Date rows; exact-location cards keep their existing layout.
- The production build generated 76 static routes. The focused map suite's two timing-sensitive camera/popup assertions were rerun successfully after stopping in-flight camera easing; the other 20 journeys passed in the same run. Direct production mobile checks opened both individual and cluster popups by touch, kept the popup anchor fixed during a touch pan, and confirmed a clean production console. The Turbopack mobile check reported zero errors/warnings and no issue badge. Final TypeScript, formatting, and lint checks passed. No push, pull request, merge, or remote CI action is included.

### Scope result

- The focused map-only acceptance gate and the first owner-feedback refinement batch pass locally. The second owner-feedback refinement batch is the current local verification checkpoint. Supporting/editorial pages were deliberately removed from this milestone and remain unstarted; Phase 3.3, complete migration, uploads, tracking, and unrelated changes were not implemented.

## 3. Combined Phase 3.2 catalog redesign and Phase 4 discovery

### Owner-review taxonomy drawer correction (2026-08-25)

- Moved the wide-screen sticky taxonomy panel below the full sticky catalog control region so its heading remains visible while the page scrolls.
- Added a visible `Reset` action that collapses every expanded taxonomy branch without changing the selected catalog scope or closing the panel.
- Re-anchored the narrow-screen drawer to the left edge and mirrored its shadow treatment to match the new placement.
- Verified the focused source checks, rebuilt the 75 static routes, and passed all 12 catalog Playwright journeys at desktop/mobile sizes, including sticky clearance, reset behavior, left-edge placement, accessibility, and no-JavaScript route access.

### Owner-directed compact card redesign (2026-08-25)

- Replaced variable-height catalog image regions and oversized copy blocks with one bounded, equal-height lateral-image stage and a compact two-column fact grid. The stage remains capped so cards do not become taller merely to make the image fill more space.
- Species cards now always show skull length and skull mass from the largest recorded specimen, or from the largest specimen still matching the active query/feature filters. The metric specimen may differ from the curated default lateral image; multi-specimen cards identify it as `Largest recorded` or `Largest matching`.
- Removed the separate confirmation/confidence line from species cards. Genus-level records retain the explicit scientific `sp.` label, which communicates their identification level without redundant copy.
- Specimen cards now share the same image/name hierarchy and show immutable ID, skull length, skull mass, age, sex, condition, and location/date in a dense, divided fact grid with explicit missing-value semantics.
- Added regression coverage for the new card facts, largest-specimen selection, equal image-stage heights, image-dominant card proportions, and the search-surface mode-switch focus handoff.

### Owner-directed card affordance refinement (2026-08-25)

- Restored brass/gold emphasis to the class/family context and the specimen-count or immutable-ID metadata on both card modes.
- Removed long specimen locations from specimen cards; the compact fact grid now retains only the acquisition date alongside the requested specimen facts.
- Replaced the multi-specimen `Largest recorded` line with independent hover/focus tooltips on the skull-length and skull-mass facts. Each tooltip names the actual record supplying that measurement, including when the two maxima differ or filters are active.
- Moved the multi-specimen chooser to the compact count affordance in the card's upper-right metadata line. A responsive mouse/tap cue communicates that the count opens the chooser without adding a full-width action row.
- Expanded each chooser row to show age, sex, length, mass, condition, and date while retaining the thumbnail, default marker, and exact specimen link. Dense mobile labels use `N/A`, abbreviated month/year, and `Ex.` to keep every fact on one line.

### Owner-directed responsive card image-fit correction (2026-08-25)

- Preserved each compiled subject frame's aspect ratio when the catalog transitions from three to two columns and from two to one column. The frame now fits both available card-image dimensions instead of retaining a wide width while its height is capped.
- Added responsive regression coverage for the raccoon-dog and European-hare cards at the exact 1024px and 768px breakpoints, including the raw canvas ratio used by the subject-bound crop.

### Owner-directed compact mobile control region (2026-08-26)

- Replaced the tall narrow-screen mode buttons and class presets with labelled native selects, while preserving the existing segmented controls on wider screens. Filters, sort direction, and taxonomy now use familiar labelled icons with accessible names and browser tooltips; the full sort choice remains visible because its current value matters.
- Consolidated the narrow control region into a search row, two compact control rows, and one non-wrapping active-state row. Applied chips scroll horizontally instead of increasing the sticky region's height, and the compact reset action remains directly available.
- At the 390 × 844 review viewport the complete control region measures 200.8 px, or 23.8% of the viewport, leaving 76.2% for the published displays. Controls retain 44 px touch targets and the page has no horizontal overflow. The region remains sticky at short narrow viewports so the control bar and listbox retain their intended stacking behavior.
- Added Playwright coverage for the height budget, narrow-mode controls, icon/dropdown tooltips, URL-backed mode/class changes, compact active state, sticky behavior at short heights, listbox stacking, two-column alignment, and horizontal overflow. The final repository-wide check/build and browser-suite results are recorded in the checkpoint evidence below.

### Owner-directed specimen and comparison refinements (2026-08-27)

- Matched the multi-specimen catalog count trigger to the brass uppercase overline style used by single-specimen cards, while retaining its labelled chooser behavior.
- Made `Physical specimen` route transitions preserve the current scroll position, so selecting another specimen does not unexpectedly return the visitor to the top of the page.
- Removed the public incomplete-media warning banner. Optional view availability remains represented by the actual gallery controls and the existing authoring/validation rules; missing optional views are not presented as a visitor-facing error.
- Made a selected collection specimen in `A sense of scale` a semantic exact-record link that opens on double-click (and remains keyboard accessible). Non-collection references such as the adult-human skull remain non-navigable.

### Catalog-first information architecture

- Replaced the large editorial `/species` sequence with a short Collection catalog heading, sticky operational controls, and immediate published results. At 1440 × 900 the first card begins within the first viewport; the default grid remains three/two/one columns without horizontal overflow.
- One control region now owns the labelled search combobox, Species/Specimens radio mode, compact All classes/Aves/Mammalia presets, Filters, Sort, Browse taxonomy, result count, active chips, and Clear all. The Home discovery action targets this real control instead of an honest future-search placeholder.
- Family groups is now a truthful grouped sort in both Species and Specimens modes and survives mode changes. Explicit common/scientific/numeric sorts flatten results into one global order, and one URL-backed direction toggle reverses family, name, or measurement ordering.
- Species cards remain one per taxon and report matched specimen count/length/mass range while feature filters are active. They always show skull length and skull mass from the largest recorded or largest matching specimen, independently of the curated default lateral image; numeric sorts still use the largest matching sort specimen as their visual representative and exact card link, while missing measurements remain explicit and sort last in either direction. Specimen cards expose immutable ID, skull length, skull mass, age, sex, condition, and concise location/date facts.

### Complete search, facets, and URL behavior

- Pinned `@orama/orama` 3.1.18 and added a deterministic schema-v1 artifact with 67 documents: 34 canonical rank nodes, 15 published taxa, and 18 published specimens. Draft/blocked records and the draft profile remain absent.
- Search normalizes case, punctuation, whitespace, and Danish letters without changing display text; explicit `æ`/`ø` transliteration prevents words such as `ræv` from collapsing into single-letter fragments. Orama now supplies broad candidates to a shared deterministic acceptance policy covering exact, prefix, alias, bounded credible fuzzy, and optional reviewed-profile tiers. Ordinary names permit at most one edit, long tokens at most two, multi-word queries cannot match on one unrelated token, and `SPEC-`/`TAX-` inputs use strict identifier-prefix matching. Regression coverage confirms that `Canidae` excludes Laridae/Gull, fox/Danish/typo queries resolve only Red fox, and exact `SPEC-0013` resolves only that physical record while `Racoon dog` remains supported.
- Suggestions group ranks, taxa, and physical specimens and show canonical lateral thumbnails, display names, scientific/Danish context, and result type. Species mode now presents one row per matching taxon with progressive disclosure for non-default specimens; Specimens mode presents physical specimens directly. Exact specimen-ID searches auto-open the relevant Species-mode subsection and restrict Specimens-mode suggestions and published results to that exact record. Arrow/Enter/Escape, live status, touch/click, exact specimen navigation, rank filtering, and explicit rank-page links are implemented. Grouping precedes presentation, so the UI no longer hides current records behind a global top-10 slice. The autocomplete surface is constrained to the available viewport height and hands boundary wheel scrolling back to the page immediately while retaining native touch scroll chaining.
- Feature facets cover sex, age, condition, and defleshing method with live canonical counts. Maximum-length and prepared-mass ranges exclude `not_recorded`/`not_applicable` rather than treating them as zero. Empty states explain exclusion and offer clear/switch-mode recovery.
- URL state includes query, mode, class, taxonomic scope, controlled-value filters, numeric bounds, sort, and direction. Invalid tokens/ranges are rejected; direct load, reload, back, and forward restore the same result state. Filter/taxonomy-panel open state is deliberately transient.
- Orama code and `/generated/catalog-search-v1.json` load only after a non-empty query. The default static catalog, cards, and complete no-JavaScript taxonomy links remain useful without the index or client JavaScript.

### One taxonomy source and deferred comprehensive tree

- The required class → order → family → genus → terminal-taxon taxonomy surface is one responsive component: sticky alongside-grid sidebar on wide screens, labelled focus-trapped drawer on narrow screens, and a native `<details>` nested-list fallback without JavaScript.
- Every rank has separate expand/collapse, Filter catalog, and Open rank page actions; exact node/count/route data comes from the same canonical view model as rank pages, cards, and search documents.
- The richer branching/pan/zoom/group-preview experience is reclassified as Phase 3.3. It must enhance, not replace, the current drawer/list and cannot introduce unsupported group characteristics, clades, or divergence claims.

### Corrected media orientation

- Reconciled the six left-facing committed derivatives for SPEC-0003, SPEC-0013, and SPEC-0018 with their already right-facing reviewed clean masters. Restaging all 104 approved PNGs and running the ordinary processor changed only each named specimen's lateral and oblique WebPs.
- The pipeline—not a manual public-file edit or display-time CSS exception—recomputed alpha subject bounds, converted to sRGB, stripped metadata, and validated the complete 104-asset collection plus comparison reference. Cards, suggestions, specimen galleries, and calibrated presentation therefore share the corrected assets and framing.

## 4. Phase 3.1 refinement

### Review-quality collection expansion

- Inventoried 22 legacy taxon rows, 51 specimen rows, and 104 cleaned PNGs. The images resolve to 18 physical specimens representing 15 taxon identities: 13 species-level records and two deliberate genus-level identifications (`Gavia sp.` and `Larus sp.`).
- Published 15 canonical taxa and 18 canonical specimens that meet the current contract. The three multi-specimen taxa are European badger (2), harbour seal (3), and the remaining taxa with one specimen each. All 15/18 are public; there are zero canonical draft taxon/specimen rows and one retained draft editorial profile.
- Left 33 legacy specimen rows as blocked migration candidates rather than manufacturing canonical drafts. Seven raw taxon rows remain outside the slice: unsupported family-level `Cervidae`, plus *Cervus elaphus*, *Martes martes*, *Oryctolagus cuniculus*, *Ovis aries*, *Phocoena phocoena*, and *Sorex araneus* without accepted matching essential-media sets.
- Assigned stable `TAX-0002`–`TAX-0015` and `SPEC-0002`–`SPEC-0018` identities independent of raw row numbers. These IDs now own public URL semantics and must be preserved in Phase 6.
- Refreshed and manually accepted dated GBIF snapshots for the 14 new taxa. Species matches are exact/accepted; the two genus records retain explicit `sp.`/unassessed labels instead of pretending to species precision.
- Added 17 media declarations and a reproducible 104-entry local staging map. The existing processor generated 104 validated WebPs (24.80 MiB total specimen media); every lateral asset is explicitly right-facing and alpha-bounded. `SPEC-0002`, `SPEC-0005`, `SPEC-0011`, and `SPEC-0017` honestly warn that the optional frontal view is absent.
- Normalized dates/coordinates/controlled tokens conservatively and copied only compatible measurements. Ambiguous body mass, raw numeric tooth counts, private-style notes, and unreviewed preparation durations were not converted into public claims. Details are durable in `phase_3_1_migration_audit.md`.

### Home, catalog, and taxonomy refinement

- Home now reports six live published-collection statistics (13 species, 18 specimens, 2 classes, 6 orders, 11 families, 15 genera), retains hero/search/geographic/editorial pathways, and removes the redundant standalone Featured specimen section.
- Class cards now give every alpha-bounded skull deliberate top/bottom breathing room. The rule also applies to taxonomy-tree and compact specimen thumbnails.
- Home and `/species` now share a server-rendered class → order → family tree foundation built from the same canonical rank nodes/routes as the ordinary taxonomy-list alternative. No group traits, clades, or divergence estimates were invented.
- Phase 3.1 gave `/species` a prominent honest discovery pathway above class browsing; the approved Phase 3.2/4 checkpoint has now replaced it with the functioning catalog control region.
- Published galleries use a three/two/one-column responsive grid. All-species and class/order scopes are separated by family headings and family-route links; family/genus landings retain one unsegmented grid.
- Multi-specimen taxon cards keep the card's main link pointed at the reviewed default display and add a compact native chooser. It exposes thumbnail, immutable ID/default state, age, sex, maximum length, and exact nested links without repeating species names.
- Scientific labels render genus records as italicized genus plus roman `sp.`. Static metadata no longer falsely promises six views for the four five-view records.

### Future comprehensive tree boundary

- Added `interactive_taxonomic_tree.md`; the owner later reclassified its comprehensive visualization from Phase 3.2 to Phase 3.3. It owns richer branching, keyboard/pan/zoom/reset, optional group previews, tree/list parity, and any sourced characteristics/divergence content.
- Phase 3.1 remains the original compact linked foundation. The combined Phase 3.2/4 work now supplies the complete genus/taxon semantic drawer/list required before any optional Phase 3.3 visual enhancement.

## 5. Phase 3.0 implementation

### Repository and phase boundary

- Verified GitHub draft PR #4 was merged and local `main` already matched merge commit `8c2413467f9d68ab29009fe9513c134e7226f2e7` before implementation.
- Created `agent/phase-3-museum-shell-catalog` from that exact base. After the owner authorized a separate pre-refinement checkpoint, Phase 3.0 was committed locally as `9a1d996` before any Phase 3.1 edit. It has not been pushed and has no remote PR/CI.
- At the Phase 3.0 checkpoint, Phase 4 search/facets, Phase 5 MapLibre/editorial work, Phase 6 row/media ingestion, and Phase 7 production were unstarted.

### Museum shell and Home

- Replaced the temporary phase entrance with the final static museum shell: central site configuration, skip link, responsive header/active navigation, native mobile menu, context-aware footer, and one consistent shell across Home, catalog, taxonomy, guide, taxon, specimen, and not-found pages.
- Home now uses the reviewed lateral skull as the visual lead and derives published taxon/specimen/class counts from canonical records. It provides a real catalog entry, class entry cards, featured display, an honest non-interactive geographic record preview, and only real or clearly unavailable editorial destinations.
- Added central page-metadata helpers, absolute canonical/Open Graph metadata based on `NEXT_PUBLIC_SITE_URL`, default social imagery, static sitemap, robots, and a useful record-not-found route. No false loading skeleton or runtime error surface was added because the route family is static and has no genuine latency.

### Catalog, taxonomy, and discovery foundation

- Added pure catalog queries for published records, deterministic common/scientific sorting, class entries, rank nodes/lineages, taxonomy landings, taxon/specimen card modes, current/previous slug resolution, public route paths, coordinate-bearing specimen summaries, and bounded related suggestions.
- `/species` now renders live counts, class entries, a compact class/order/family/genus index, and a responsive species gallery. Specimen-card mode is implemented and tested as the Phase 4 view-mode foundation without prematurely adding interactive controls.
- One shared `/taxonomy/[rank]/[slug]` template statically generates class, order, family, and genus pages with parent breadcrumbs, immediate children, scoped descendant index, and scoped gallery. The compiler now rejects conflicting repeated hierarchy name/slug/parent declarations before those URLs are generated.
- Taxon and exact-specimen pages use the shared shell, link every breadcrumb rank, preserve canonical default/exact semantics, redirect explicit previous slugs, and render related results only when deterministic non-current records exist. The one-record live collection therefore shows no empty suggestion placeholder.

### Class-aware measurement architecture

- Kept the canonical two-table architecture. `specimens.csv` now contains the reviewed mammal and bird measurement value/status pairs; no parallel bird specimen table was introduced.
- Advanced `CompiledCollection` to schema version 4. Mammal, bird, and conservative `other` profiles are derived from the linked taxon's class and control applicability, primary/additional table rows, and measurement-definition guidance.
- Validation now requires applicable blank fields to remain `not_recorded`, requires out-of-profile fields to be blank/`not_applicable`, and reports profile mismatches actionably. The published raccoon-dog row was migrated without changing any known measurement value.
- The comparison difference engine now selects six mammal rows, nine bird rows, six bidirectional bird/mammal mappings, or four shared fallback rows. Cross-class width and height name both landmarks and display a limitation note; they are not presented as homologous dimensions.
- Comparison-reference declaration schema version 2 now records its measurement profile. The adult-human record remains a mammal reference with its existing six approximate values; non-applicable bird fields compile explicitly.
- `agent_context/metadata_csv/` is ignored migration evidence. Its partial rows were not ingested because legacy IDs, taxonomy, dates, notes, rights, and media still need the Phase 6 review workflow.

### Phase 3 acceptance result

| Requirement | State | Evidence |
|---|---|---|
| Home → class → family → taxon → exact specimen keyboard/mobile journey | Pass locally | Production Chromium journey at 390 × 844 activates every link with keyboard Enter and reaches `/species/raccoon-dog/specimens/SPEC-0001` |
| Correct static names, links, metadata, defaults, redirects, and draft exclusion | Pass locally | Pure query/component tests plus a 14-output static build; sitemap/robots and not-found are browser-tested; canonical URLs are absolute and route-correct |
| Mammal, bird, long-name, uncertain, missing-media, and multiple-specimen states | Pass locally | Live mammal route plus typed unit/component fixtures verify bird profile/matrix, resilient wrapping, explicit uncertainty, missing lateral placeholder, draft exclusion, and exact multi-specimen links |
| Responsive/accessibility/no-JavaScript behavior | Pass locally | 13/13 Playwright journeys, axe violations `[]`, static no-JavaScript catalog/taxonomy/specimen content, and manual 1440 × 900/390 × 844 review with no horizontal overflow |
| Owner approves scaled museum/catalog direction | Passed into refinement | Owner approved most of Phase 3.0 and supplied the bounded Phase 3.1 corrections/features on 2026-08-21 |

**Gate conclusion:** Phase 3.0's complete local technical/visual gate passed and the owner review opened Phase 3.1. Phase 3.0 is preserved separately; Phase 4 did not begin.

## 6. Phase 2.3 implementation

### Comparison copy and uncertainty

- Removed the low-value sentence explaining shared physical scale and transparent margins from the `A sense of scale` heading.
- Confirmed and regression-tested that the adult-human description comes from the selected reference record. Selecting a measured specimen with no note removes that text.
- Confirmed and regression-tested that the difference-level approximation explanation appears only when at least one available displayed difference uses an approximate source value; measured specimen pairs do not inherit it.

### Mobile gestures

- Changed the ordinary gallery stage from restrictive `pan-y` to full browser `manipulation` (`pan-x pan-y pinch-zoom`). Pinch can now translate while scaling, and a zoomed visual viewport can pan horizontally, vertically, or diagonally inside the large image frame.
- Moved gallery swipe/double-tap recognition to single-touch completion at approximately 100% page scale. Zoomed-page pans and multi-touch gestures remain browser-owned and cannot become stray view switches or inspection opens.
- Added horizontal touch swipe between inspection views at 100% zoom. Once the image is enlarged, one finger continues to pan; two fingers continue to zoom the image.
- Updated the inspection hint and added production-browser coverage for native page pinch, two-dimensional page pan after zoom, 100%-scale gallery swipe, and inspection swipe.

### Deferred specimen map

- Kept MapLibre out of Phase 2. Phase 5 now explicitly adds a `View on map` action near Collection record location data, targeting `/map?specimen={id}` so the central map route owns marker/list selection and the textual record remains the accessible equivalent.

## 7. Phase 2.2 implementation

### Photography, inspection, and real-device behavior

- Retuned the desktop gallery around the owner's common normal-Chrome shape (approximately 1440 × 696): the main stage is 10–20% taller, the skull is materially larger, the rail matches the stage/control depth, thumbnail frames share the new proportion, and the stage remains complete and uncropped at both 1440 × 696 and 1440 × 900.
- Corrected the lateral hero's optical vertical alignment at desktop-height layouts by shifting that view downward: top and bottom negative space are now visually balanced without changing the source asset, alpha bounds, comparison scale, thumbnails, inspection, other angles, or short mobile-landscape layout.
- Replaced the active responsive derivative with a direct validated master rendered through an SVG view box calculated from compiled alpha `subjectBounds`. Transparent canvas margins no longer create side dead space or blur; thumbnails remain lightweight derivatives and inspection still uses the original master.
- Added a non-passive, inspector-scoped wheel handler for wheel/trackpad and browser-reported desktop pinch gestures. It prevents background page scroll/page zoom, retains centered zoom, and leaves Arrow/Home/End view changes available even above 100% zoom.
- Reproduced the reported local-network mobile failure as a Next.js HMR cross-origin rejection/reload loop rather than broken touch handlers. `allowedDevOrigins` now includes loopback and currently detected private LAN IPv4 values; `dev:network` and production-like `preview:network` are documented. Fresh loopback and LAN sessions retained state after taps with zero console errors.
- Kept mobile portrait thumbnails below, mobile landscape rail beside the image, real tap/swipe/double-tap/pinch/drag interactions, dialog focus restoration, and reduced-motion behavior.

### Measurements and reusable calibrated comparison

- Removed the 10 cm reference entirely. Measurements now place the compact specimen table/extra-value disclosure below the heading and the larger `A sense of scale` card beside it on desktop, stacking cleanly on narrow screens.
- Added route-independent comparison records, eligibility queries, scaling calculations, alpha-bounded image primitives, selector, pair layout, and differences renderer. No comparison behavior is hard-coded to `SPEC-0001`.
- Added `content/references/adult-human-skull.json` plus a deterministic reference-media processor. The reviewed transparent WebP is sRGB, alpha-bounded, metadata-free, explicitly right-facing, and stores six fixed approximate dimensions with a non-universal-reference note.
- The primary and comparison images use one responsive pixels-per-millimetre factor derived from the larger maximum length. `subjectBounds.width`, not canvas width, maps to physical length; aspect ratio/anatomy remain intact and a comparison may be horizontally flipped only from explicit orientation metadata.
- The accessible scoped selector puts the adult-human default first, searches eligible reference/specimen names and IDs, excludes the current specimen, and announces selection changes. With only one collection specimen, the human reference is currently the only honest option; synthetic component fixtures verify dynamic specimen replacement.
- The six-row difference table calculates maximum length/width/height, prepared mass, cranium width, and maximum mandible length from the current selection. It keeps the page specimen as numerator, uses measurement-specific wording, sensible ratios, approximation markers, and text in addition to restrained directional color.
- Advanced `CompiledCollection` to schema version 3, added explicit lateral orientation and typed comparison references, validates exactly one default reference, and emits a separate replaceable comparison-reference manifest.

### Record language and dialogs

- Changed the collection kicker from `Provenance` to `Metadata`.
- Left-aligned age/condition guide notes and headings. The desktop `Specimen-condition guide` title remains on one line; narrow layouts may wrap naturally.

## 8. Phase 2.1 implementation (retained foundation)

### Photography and navigation

- Phase 2.1 retained the six validated 3200 px WebP masters and raised responsive quality; Phase 2.2 supersedes the active-image delivery path with the alpha-bounded master while keeping lightweight thumbnails.
- Rebuilt the desktop gallery as a complete main image plus compact, independently scrollable right-hand view rail. Mobile portrait keeps thumbnails below; mobile landscape uses the side rail.
- Kept previous/next and direct-thumbnail controls, and added visible desktop/touch instructions, focused Arrow/Home/End keys, horizontal swipe, desktop double-click, and touch double-tap.
- Rebuilt high-resolution inspection as a symmetric full-viewport native dialog that loads the original WebP directly. It supports wheel/trackpad and pinch zoom, constrained mouse/touch drag, double-click zoom/reset, slider/buttons, `+`/`-`/`0`, view switching, Escape, reduced motion, and focus return.
- Fixed the previously inert mobile controls and verified real touch input rather than relying only on mouse-like synthetic events.

### Information hierarchy and specimen records

- Removed the public cited-profile block for now. `TAX-0001.mdx` remains a valid draft and the parser, schema, citation validation, reviewed-profile query, and rendering component remain available for later curated prose.
- Moved measurements immediately below photography/selection. Retained the additional-measurement disclosure, removed the unclear generic diagram, and added an accessible definition dialog. The interim 116 mm versus 100 mm reference was subsequently removed and replaced by the Phase 2.2 calibrated skull comparison.
- Advanced compiled content to schema version 2 and added controlled fields for five-level condition, expanded age classes, pathology, trauma, teeth-set completeness, and retained-skeleton completeness.
- Added owner to the Collection record; changed `SPEC-0001` from the overly broad `damaged` state to `good`; retained `adult` without exposing unsupported `legacy stage 4` wording. The later schema-version-6 release correction removes private distinguishing notes from public data entirely.
- Added complete age-class and condition-scale guidance dialogs. Pathology, trauma, teeth set, and skeleton appear in `Show additional recorded data`; all four remain `Not recorded` for `SPEC-0001` because the staging evidence does not support inferred `No`, `Complete`, or `None` values.
- Renamed the preparation presentation to `Skull preparation` and linked it to a real static `/guides/skull-preparation` outline. The route is explicitly not procedural/safety guidance until its claims and citations are reviewed.
- Removed the large rights/credit panel. Gallery captions now use `Photo: Rasmus`, owner appears in the record, and every current page ends with the central `© 2026 Rasmus. All rights reserved.` notice. Structured rights remain blocking publication data and `RIGHTS.md` remains authoritative.
- Replaced public `exhibit` wording with `display` where it appeared in the rendered UI; removed `Six-view study` and `From specimen to exhibit` copy.

### Documentation and future scope

- Recorded future dedicated measurement, age-estimation, and condition methodology content. It requires owner-supplied/reviewed real-skull illustrations/reference images and appropriate citations/species caveats.
- Kept GBIF taxonomy evidence and the explicit reviewed refresh workflow unchanged; normal builds remain offline and never query GBIF.
- Specified Phase 3 discovery sections as at most three same-family cards plus three deterministic collection-wide cards, excluding the current taxon and duplicates and omitting empty groups. They are not rendered with only one taxon.
- Kept all section kickers for now, including the explicitly preferred `Mammalia · Carnivora` and `Physical specimen`; canonical design guidance marks the remaining kickers for reconsideration after the stable release.

## 9. Phase 2 acceptance gate

| Requirement | State | Evidence |
|---|---|---|
| Complete source → validation → generated data/media → static route journey | Pass locally | One published taxon, one specimen, six specimen assets, one comparison reference, zero reviewed profiles; taxon, exact-specimen, and preparation-guide routes prerender |
| Invalid representative fixtures fail actionably | Pass locally | Five deliberate relationship/date/rights/media/observation failures report source, key/field, rule, and correction guidance |
| No EXIF/GPS or archival source reaches public output | Pass locally | All six specimen WebPs plus the human reference pass EXIF/IPTC/XMP inspection; both source PNG sets remain ignored |
| Refined desktop/mobile/landscape interactions and presentation pass | Pass locally | Ten Playwright journeys plus final desktop/mobile visual review; real-touch coverage includes 100%-scale gallery swipe, pinch scaling with two-finger translation, post-zoom horizontal/vertical/diagonal pan, and inspection swipe |
| Canonical docs, Git scope, branch, and remote CI agree | Pass | Canonical Phase 2.3 docs and scope are reconciled; implementation commit `83d577b` passed GitHub Actions run `32063339841`; PR #4 later merged through its protected path |
| Owner approves refined visual direction, density, interactions, and wording | Pass | Owner answered `YES I APPROVE!` on 2026-08-17 after reviewing Phase 2.3 |

**Gate conclusion:** The complete Phase 2 technical, visual, and owner-approval gate passed. Phase 2 closed before the separately authorized Phase 3 work recorded above.

## 10. Representative record decisions

| Decision | Current answer | Reason/evidence |
|---|---|---|
| Stable identity | `TAX-0001`; `SPEC-0001`; slug `raccoon-dog` | Explicit local IDs, never derived from source row or mutable scientific name |
| Taxonomy | *Nyctereutes procyonoides*; Mammalia → Carnivora → Canidae → *Nyctereutes* | Reviewed exact accepted GBIF match, key `2434552`, confidence `99`; snapshot remains canonical build evidence |
| Canonical views | `lateral`, `oblique`, `frontal`, `dorsal`, `ventral`, `mandible-dorsal` | Direct mapping of the six owner-selected staging images |
| Legacy date | `2025-11`, precision `month` | Repeated day `01` behaves as a placeholder; an exact day was not fabricated |
| Location | entered point retained as approximate with 25,000 m uncertainty; `Wadden Sea region, Denmark` | Direct reviewed source evidence; private anecdotal detail omitted |
| Biology/source | hunting; adult; sex/body mass not recorded | Curated from `Shot`, age `4`, and explicit missing markers; unexplained legacy-age detail hidden |
| Condition/observations | good; small anterior nasal-tip chip; pathology/trauma/teeth/skeleton not recorded | Owner clarified that the minor chip is not general damage; no other observation is inferred |
| Preparation | maceration; dish soap + ammonia for 7 days; hydrogen peroxide whitening for 168 hours; final concentration not recorded | A diluted commercial 12% hair product does not establish final peroxide concentration |
| Rights/credit | `Rasmus`; all rights reserved | Owner context supports ownership/original photography; concise display wording is separated from structured rights enforcement |
| Profile | draft, not public; zero reviewed profiles | Owner deferred species overview/identification until it can be useful, curated, and cited |
| Comparison reference | `adult-human-skull`; right-facing; six approximate values; default | Owner supplied the staged image and functional specification; the declaration makes measurement uncertainty, orientation, credit, and rights explicit |
| Measurement profiles | Mammal, bird, conservative `other`; unified specimen CSV; schema version 4 | The linked taxon's class owns applicability; separate class-specific specimen tables would duplicate identity and provenance |
| Rendering | static App Router/RSC plus gallery, comparison, selector, and guide-dialog client islands | Preserves useful static/no-JavaScript content while isolating genuine interaction |
| Production compiler | `next build --webpack` | Pinned Turbopack production build did not terminate reliably in Phase 2; webpack remains deterministic and verified |

## 11. Verification evidence

| Gate | Most recent evidence | Status |
|---|---|---|
| Exact toolchain/install | Node `v24.18.0`; pnpm `11.21.0`; `pnpm install --frozen-lockfile` passes from the exact lockfile with pinned Orama 3.1.18 | Pass |
| Content/search/map/methodology build | `pnpm content:build`: 15 taxa, 18 specimens, 104 specimen assets, 67 search documents, 18 map records / 18 valid points, 1 comparison reference, 21 measurement definitions / 24 SVG occurrences, 0 reviewed profiles (1 profile source); only four expected optional-frontal warnings | Pass |
| Media and measurement-source registration | `pnpm validate:media` covers 104 specimen assets, 1 comparison reference, and 5 methodology derivatives with sRGB/alpha/aspect/metadata contracts. `pnpm media:verify:methodology-sources` confirms five exact-dimension identity pairs, 97.875–99.364% unchanged non-annotation pixels, 24 registered primary-line/label overlays, and the feedback-critical lateral/mandible dashed guides | Pass |
| Invalid fixtures | `pnpm test:fixtures`: 6 expected failures detected, including class-profile mismatch | Pass |
| Types/lint/tests | Sequential formatting, lint, content/media validation, strict TypeScript, 15 Vitest files / 64 tests, and 6 actionable invalid fixtures pass. Measurement compiler coverage verifies 21/5/24 counts and intentional repeated-number links without regressing the existing catalog, map, comparison, media, or exhibit suites | Pass |
| Production build | `next build --webpack` completes successfully with 77 static outputs; `/methodology`, `/map`, Home, guide, sitemap, catalog, 15 taxon, 18 exact-specimen, and 34 rank outputs prerender | Pass |
| Focused browser/accessibility | `CI=true PLAYWRIGHT_PORT=3106 pnpm test:e2e tests/e2e/methodology.spec.ts`: 6/6 Chromium journeys cover canonical counts/media, corrected layout/marker/ring behavior, hover/focus/keyboard non-modal details, movement-aware outside clearing, repeated highlighting, table-to-diagram isolation and return, compact tappable mobile preview placement/details, 360/390 px containment, effective 200% reflow, emulated 200% visual-viewport anchoring, forced colors, reduced motion, static/no-JavaScript content, focus restoration, zero console errors, and zero axe violations | Pass |
| Full browser regression | `CI=true PLAYWRIGHT_PORT=3107 pnpm test:e2e` completed with 61/61 Chromium journeys, including all six methodology journeys, in 2.5 minutes. No existing map flake reproduced and no map source/test file changed in this refinement | Pass |
| Manual visual/responsive | Production Playwright inspection covers the revised dorsal/ventral lead at 1440 × 900, cropped lateral geometry, the paired mandible/canine row, compact fixed details, compact tappable 390 px touch previews/details, and 200% visual-viewport behavior. Anatomy and annotations remain registered and uncropped, arrowheads/numbers remain legible, mobile and desktop have no horizontal page overflow, and the browser console has zero errors | Pass |
| Git/base/scope audit | Branch `agent/next-additions` starts from the post-merge Phase 5 base. The intended refinement diff is limited to canonical methodology definitions/geometry, route/island/styles, focused tests, and matching canonical documentation; supplied raw/annotated staging, review screenshots, and unrelated owner files remain unstaged/ignored | Pass |
| Remote Phase 5 CI | GitHub Actions run `33275504203` passed the quality/build/browser workflow before merge; the post-merge rerun of run `33275866571` also passed after one flaky browser retry | Pass |
| Complete map gate | The final sequential check/build/browser gate, owner-feedback regression suite, resilience checks, visual matrix, route-bundle audit, explicit staging audit, remote CI, and normal merge pass | Complete and merged |

Package-manager gates must run sequentially with `CI=true` in non-interactive environments; concurrent pnpm commands can reconcile `node_modules` against different lifecycle states and are not a valid speed optimization.

## 12. Known limitations and controls

- The 15/18 Phase 3.1 review slice is public and inspectable, but 33 raw specimen rows remain blocked migration candidates. Phase 6 still owns the complete audited migration, not a blind append of the remaining rows.
- The focused interactive map and bounded Measurements page are complete. The comprehensive tree (Phase 3.3), age/condition methodology, other supporting/editorial routes removed from Phase 5, complete migration (Phase 6), deployment/release checks (Phase 7), custom-event analytics, 360°, 3D, uploads, and AI overlays remain unstarted; automatic production page-view analytics is being released separately as v1.0.1.
- Home keeps a lightweight non-cartographic geographic preview and links to `/map`; it deliberately does not duplicate MapLibre or the map control surface. Coordinate-bearing specimen records expose `View on map` deep links.
- OpenFreeMap is a public vector-style dependency without a project-owned uptime guarantee. Provider or WebGL failure therefore preserves the full semantic list and all exact record links. Satellite, Hybrid, and Terrain are absent because the selected provider integration does not support them under the approved contract.
- All 18 records in the current public slice have valid points. The list-only `Not mapped` path is projection- and browser-tested with fixtures so future unknown-coordinate records remain publishable without fabricated coordinates.
- Search is intentionally client-side and catalog-scoped. The 67-document artifact is adequate for the current 15/18 collection; pagination, virtualization, a hosted search service, and a global-header search remain unjustified until measured scale/use requires them.
- The partial `metadata_csv` exports and PNG masters remain ignored migration evidence and are not runtime/public files. Only the transformations explicitly recorded in the Phase 3.1 migration audit became canonical records; no raw row-number identity was accepted.
- The calibrated card is a true relative comparison between visible skull subjects; it does not calibrate the visitor's monitor so displayed CSS pixels are not literal real-world millimetres.
- The calibrated comparison selector now has real mammal and bird defaults but still excludes published specimens without a usable default lateral/maximum-length combination. `SPEC-0016` has no recorded maximum length and is correctly ineligible.
- The adult-human dimensions are explicitly approximate representative values and not a universal adult average. A future source-methodology review may refine the reference without changing the comparison architecture.
- `/methodology` is the implemented illustrated collection reference, not a universal osteometric standard. Its parenthetical source notes remain supplied context rather than formal citation records, and it does not retroactively prove that every legacy specimen value used each detailed landmark; Phase 6 owns value-level source reconciliation.
- The age and condition dialogs are general collection criteria. Future methodology must cite them, explain species variation, and add reviewed real-skull examples.
- The preparation route is a labelled shell, not actionable chemical, biological, legal, or safety guidance.
- The current editorial profile is intentionally absent from the public page; GBIF taxonomy evidence remains available in structured data but is not expanded into low-value prose.
- Footer copyright starts at 2026 because no repository evidence supports a 2023 publication start; the start year can change only with owner-supplied evidence/preference.
- Chrome/Chromium is the current phase browser target. Effective 200% reflow, reduced motion, forced colors, keyboard, and automated axe checks pass; Firefox/WebKit and a manual screen-reader release audit remain Phase 7 gates.
- `NEXT_PUBLIC_SITE_URL` still defaults to `http://localhost:3000`; the final domain is a Phase 7 decision. Canonical/Open Graph/sitemap URLs are structurally complete but intentionally use that default locally.
- Combined Phase 3.2/4 is merged into `main` at `9a0e1d0`. Phase 5 is merged into `main` at `f098caf` through PR #10 after passing remote CI; its feature branch has been intentionally preserved. Measurements and the redesigned Home are verified only on the local `agent/next-additions` branch; owner review and any publication remain separate.
- The unchanged map test `closing an unfiltered popup preserves the manually explored camera` was timing-sensitive in the feedback-v1 run (58/59 direct, isolated retry recovered), but the v2 and v3 full runs passed 61/61 directly. The Measurements refinement does not touch map code or tests; any future stabilization remains a separately authorized map fix.

## 13. Exact next action

1. Owner reviews the local `/compare` mobile and desktop workbench, including
   the compact selected-skull strip, medium-width menus, free touch dragging,
   field guide/scale bar, and five-subject horizontal measurement table.
2. Address any further bounded feedback on `skull_comparison_page`. Push, pull
   request, merge, deployment, or publication requires a later owner instruction.
3. Keep the separate, unfinished `preparation_guide_refinement` worktree and
   branch intact and unmerged.

## 14. Decision/blocker protocol

- A failing test or lint rule is implementation work, not automatically a blocker.
- A decision that changes public identity, rights, data publication, scope, or external account state is surfaced to the owner.
- Blockers record what was tried, exact evidence, safe work completed, and the smallest required owner action.
- When resolved, retain a short resolution in the checkpoint log rather than deleting history.

## 15. Checkpoint log

### 2026-08-12 — Phase 0/1 completed

- Foundation and canonical documentation were published in public `Rasmus-allesoee/skull_website`.
- Foundation commit `07eea359cd4a4daf302639af52a0762ab53690f0` and phase-closing commit `e8d322dd12dab2bbbd4873c153cab867afe2c1b7` passed GitHub Actions.
- Phase 2 remained unstarted until explicit user authorization.

### 2026-08-13 — initial Phase 2 slice checkpointed

- The user selected *Nyctereutes procyonoides*, staging metadata `ID = 1`, and the six matching `mårhund_*_1.png` files, and authorized Phase 2 only.
- The pipeline, six derivatives, static routes, first display, tests, and canonical documentation were implemented on `agent/phase-2-raccoon-dog-slice`.
- Commit `2b17568a1216a3858d8f1f3caf3193ecc7e098fb` passed the complete clean-clone gate. Documentation checkpoint `ed1852c` passed GitHub Actions run `31743399720`; draft PR #4 and Phase 2 issues/milestone remained open for owner review.

### 2026-08-14 — Phase 2.1 owner-feedback refinement in progress

- The owner approved the overall direction and supplied detailed gallery, mobile, inspection, hierarchy, data-model, guidance, wording, and future-scope feedback.
- The bounded implementation is complete without beginning Phase 3. Manual review caught intrinsic image boxes overflowing both viewports; absolute constrained image boxes plus new geometry assertions fixed that final crop.
- `CI=true pnpm check`, `CI=true pnpm build`, and all 9 Playwright journeys pass after the fix. Manual desktop, portrait, landscape, inspection, and long-dialog checks pass with zero horizontal overflow.
- Commit `1fcf7c6777530a8443f32d109b4b9de28107a3bc` passed [GitHub Actions run 31850640194](https://github.com/Rasmus-allesoee/skull_website/actions/runs/31850640194). Draft PR #4 and issue #8 were updated with the Phase 2.1 evidence.
- The only remaining gate item is explicit owner approval; the issue, milestone, and PR intentionally remain open/draft.

### 2026-08-15 — Phase 2.2 second owner-feedback refinement in progress

- The owner supplied exact gallery/inspector/mobile/dialog corrections plus a detailed reusable true-to-scale comparison specification, adult-human staging reference, and visual mockups.
- The gallery, inspector, LAN-device workflow, measurement layout, comparison pipeline/UI, schema version 3, dialog alignment, automated coverage, and canonical documents were updated without starting Phase 3.
- Local automated and manual evidence passes. Implementation commit `b1de049` passed GitHub Actions run `31916200967`; owner visual approval is the only remaining Phase 2 gate item.

### 2026-08-16 — lateral hero optical alignment correction

- Owner review found that the lateral skull's visible mass sat too close to the top frame edge. A desktop-height, lateral-only optical offset now balances top/bottom negative space without affecting the underlying asset, calibrated comparison, inspection, thumbnails, other views, or short mobile landscape.
- The normal-window browser gate now asserts the deliberate inset so this framing correction cannot silently regress.

### 2026-08-17 — Phase 2.3 completed and owner-approved

- The owner approved the Phase 2.2 direction subject to three small corrections: remove redundant scale copy and verify conditional uncertainty wording; restore native page pinch over the main mobile image; and add mobile swipe navigation inside inspection.
- The owner also deferred a specimen-location map action to Phase 5. Canonical plans now connect Collection record locations to `/map?specimen={id}` without introducing MapLibre on specimen routes.
- The complete local gate passes: quality checks, 7-route production build, real-touch mobile coverage, five-run desktop isolation stress check, 10/10 final browser journeys, responsive visual review, and zero console errors. Implementation commit `83d577b` passed GitHub Actions run `32063339841`; documentation checkpoint `a89b723` passed run `32064897700`.
- The owner explicitly answered `YES I APPROVE!` on 2026-08-17. This closed the Phase 2 product gate; PR #4 was subsequently merged as commit `8c2413467f9d68ab29009fe9513c134e7226f2e7` before Phase 3 began.

### 2026-08-20 — Phase 3 implemented locally; owner review pending

- The owner explicitly authorized all of Phase 3 and supplied a class-aware mammal/bird measurement design plus partial spreadsheet exports for future migration.
- `agent/phase-3-museum-shell-catalog` now contains the static museum shell/Home/catalog/rank routes, shared query/card architecture, SEO routes, schema-version-4 measurement profiles, and class-aware comparison matrices. Phase 4 and bulk ingestion were not started.
- The complete local quality/build/browser gate and manual desktop/mobile review pass. The change remains uncommitted/unpublished pending owner inspection and explicit Git authorization; owner product approval is the only current Phase 3 gate item.

### 2026-08-21 — Phase 3.0 checkpoint preserved

- Before any feedback edit, the complete Phase 3.0 worktree was rechecked with `CI=true pnpm check` and committed locally as `9a1d996 feat: complete phase 3 museum shell and catalog`.
- The checkpoint contains the approved class-aware architecture proposal but excludes all new Phase 3.1 context/raw/generated/test/unrelated files. It has not been pushed and no PR was opened.

### 2026-08-21 — Phase 3.1 review expansion/refinement checkpointed locally

- The owner authorized a bounded multi-record review expansion, Home/catalog refinements, family-group galleries, a compact multi-specimen chooser, and a static foundation plus future dedicated plan for comprehensive systematic browsing.
- The canonical collection now contains 15 published taxon identities and 18 specimens backed by 104 validated media assets and 14 new reviewed GBIF snapshots. Thirty-three legacy specimen rows remain blocked migration candidates.
- UI, tests, migration audit, tree guide, and canonical documentation are implemented. The final sequential quality/build/browser gate, desktop/mobile visual review, and scope audit pass; the work is preserved in a separate local Phase 3.1 commit and awaits owner visual review.

### 2026-08-22 — combined Phase 3.2 catalog redesign and Phase 4 discovery checkpointed locally

- The owner approved Phase 3.1 at `ce7dbc3` and supplied `species_page_redesign_phase_3_2.md` as the replacement specification for the earlier tree-versus-search sequencing choice.
- `/species` now delivers the catalog-first layout plus the complete current Phase 4 indexed search, suggestions, facets, sorting, modes, active state, URL/history behavior, one responsive semantic taxonomy drawer/list, and no-JavaScript path. The comprehensive tree is reclassified as Phase 3.3.
- SPEC-0003, SPEC-0013, and SPEC-0018 lateral/oblique WebPs were regenerated from their right-facing clean masters through the full media pipeline. The final sequential quality/build/browser/manual/scope gate passes; no push, PR, or remote CI was authorized.

### 2026-08-26 — compact mobile catalog controls verified locally

- Owner review identified that the narrow-screen sticky controls left too little room for the primary published displays and that the prior compact fallback broke stickiness and listbox stacking. Mobile now uses compact labelled mode/class selects, familiar action icons, the full sort selector, and a single scrollable active-state row; medium widths use a compact class select and keep all actions on one row; wide controls use the same icon language.
- At 390 × 844 the controls occupy 23.8% of the viewport and leave 76.2% for results. The control region remains sticky at short heights, the listbox stays above published content, and the complete local check, 75-route production build, and 31/31 Chromium journeys pass; the coherent fix remains local with no push or PR authorized.

### 2026-08-27 — specimen navigation and comparison refinements verified locally

- Matched the clickable multi-specimen card count to the existing uppercase, bold brass overline treatment.
- Made same-taxonomy specimen-selector links preserve scroll position, removed the visitor-facing optional-media warning, and retained the underlying authoring/validation warnings for genuinely incomplete staging records.
- Added exact routes to collection comparison records. The selected comparison specimen is now a keyboard-accessible link whose pointer navigation is activated by double-click; reference records, including the adult-human skull, remain non-navigable.
- The focused and full local checks pass: 55/55 Vitest tests, strict TypeScript/lint/format/content/media/fixture validation, the 75-route production build, dedicated scroll/comparison browser checks, and 33/33 Chromium journeys. The checkpoint remains local with no push or PR authorized.

### 2026-08-28 — focused Phase 5 collection map verified locally

- The owner explicitly replaced the earlier combined map/editorial milestone with the binding map-only specification in `agent_context/phase_5_map_feature_plan.md`.
- `/map` now combines the deterministic 18-record projection, route-lazy MapLibre/OpenFreeMap canvas, specimen-based discovery, exact/approximate/unknown semantics, geodesic uncertainty, complete clusters and anchored popups, synchronized semantic records, deep links, responsive layouts, and resilient non-map fallbacks.
- The complete sequential quality/build/browser gate, responsive/forced-color/reduced-motion visual matrix, bundle-isolation audit, and staging/scope review pass. The implementation is committed locally on `agent/phase-5-map`; no push, pull request, merge, remote CI, supporting-content work, or next phase is authorized.

### 2026-08-28 — first owner-feedback map refinement verified locally

- Implemented centered subject-bounds popup imagery, Enter/mobile-keyboard autocomplete dismissal, marker-scale clustering, reliable keyboard cluster controls inside MapLibre's interactive layer, map zoom over marker/cluster targets, left-locked and viewport-clamped desktop popups, contained popup gestures, and filtered/unfiltered camera-preservation rules for styles, popup close, and result-list selection.
- The final exact-head check/build passed with 62/62 unit tests and 6 expected invalid-fixture failures; the full Chromium suite passed 52/52, including 19 map journeys and the repeated 9/9 cluster/popup gesture stress run. Desktop/mobile production screenshots show the centered uncropped popup subject; no push, pull request, merge, or remote CI was performed at that checkpoint.

### 2026-08-29 — Phase 5 published and merged

- The owner authorized publication and a normal non-squash merge. `agent/phase-5-map` was pushed, PR #10 passed the pre-merge quality/build/browser workflow, and the pull request was merged into `main` at `f098caf`.
- The seven coherent Phase 5 commits remain visible in the graph. The post-merge `main` workflow initially reported timing-sensitive browser failures; rerunning the failed job completed successfully with 54 passing tests and one retried/flaky map interaction annotation.
- The Phase 5 branch was restored and intentionally preserved locally and on GitHub after an accidental deletion during merge handling. The next product milestone remains unselected and separately authorized.

### 2026-08-30 — Measurements milestone verified locally

- The owner authorized the bounded `/methodology` Measurements milestone from `agent_context/measurement_page_plan.md`, with five annotated/raw source pairs and 21 supplied definitions.
- Added the canonical definition/geometry/media model, five metadata-stripped unannotated WebPs, programmatic SVG board, desktop/touch/keyboard detail behavior, semantic responsive table, static fallback, specimen-guide/site integration, and canonical documentation.
- Source registration, sequential quality/build tests, the full 59/59 Chromium regression, final focused 4/4 Chromium/axe/no-JavaScript/360–390 px suite, and manual production visual checks pass. The work stops at owner review; no push, pull request, merge, remote CI, or next supporting scope is authorized.

### 2026-08-31 — Measurements feedback v1 refinement verified locally

- The owner supplied `agent_context/measurement_page_feedback_v1.md` after desktop/mobile review. The bounded refinement corrects shared/extended guides, arrowhead and number treatment, zoom/pan behavior, compact non-modal details, the mobile preview lifecycle, crop/layout priority, and table-to-diagram activation.
- Canonical presentation viewports crop only empty layout canvas; no source/public raster, rights, definition, specimen value, or publication boundary changed. The corrected source pairs remain identity-registered and ignored.
- The sequential check, 77-output production build, focused 4/4 Chromium/axe/no-JavaScript/360–390 px/visual-zoom suite, and manual desktop/mobile production screenshots pass. The full browser run passed 58/59 directly; its sole unchanged map camera assertion passed on isolated CI retry and was classified flaky. The refinement remains local for renewed owner review; no push, pull request, merge, remote CI, or next phase is authorized.

### 2026-08-31 — Measurements feedback v2 refinement verified locally

- The owner supplied `agent_context/prompt_measurement_page_feedback_v2.md`. The bounded refinement adds movement-aware primary-tap dismissal (swipes, pointer cancellation, and multi-touch preserve state), adaptive diagram/visual-viewport tooltip placement on desktop and mobile, table-origin return-to-table behavior, source-only parenthetical cleanup, dorsal/ventral crop tightening, dorsal #12 ring clearance, and the approximately 820 px layout breakpoint.
- Source verification, `CI=true pnpm check`, the 77-output production build, focused 6/6 Chromium/axe/no-JavaScript/360–390 px/visual-zoom suite, full 61/61 Chromium regression, and manual production visual checks pass. The refinement remains local for renewed owner review; no push, pull request, merge, remote CI, or next phase is authorized.

### 2026-08-31 — Measurements feedback v3 refinement verified locally

- The owner supplied the mobile screenshot `agent_context/mobile_tooltip_too_large_hide_skull.png`. The bounded refinement replaces the expansive mobile preview with a compact semi-transparent tappable measurement name, removes the redundant `View details` button, preserves second-tap activation, and adds hybrid diagram-bottom/anchored/viewport-bottom placement.
- Focused and full Chromium regression, accessibility, source/content/media validation, production build, and local visual checks pass. The refinement remains local for renewed owner review; no push, pull request, merge, remote CI, or next phase is authorized.

### 2026-08-31 — Measurements/map follow-up fixes verified locally

- Table-origin outside dismissal now returns to the specific table row selected before diagram isolation, and the shared header now paints above the mobile map toolbar so Menu remains usable.
- The rebuilt production output passes the focused 2/2 methodology/map browser checks; formatting, lint, typecheck, and production build also pass. The branch remains local for renewed owner review; no push, pull request, merge, remote CI, or next phase is authorized.

### 2026-09-01 — Home redesign verified locally

- The owner authorized `agent_context/home_page_plan.md` and the dedicated interactive specimen-field plan. Home now server-renders one six-specimen field state, covers all 18 physical specimens across three deterministic arrangements, preserves the six canonical statistics, and consolidates the page into one five-card exploration hub.
- Added bounded pointer depth, keyboard/touch identity and exact specimen navigation, reduced-motion/forced-color/static fallbacks, a static canonical-coordinate preview with no MapLibre, real methodology/comparison previews, and the complete non-linking `Coming soon` Comparison state.
- Processed the owner-authorized Preparation JPEG into one declared, metadata-stripped public WebP through a reproducible Home-media command; the original remains untracked staging input.
- Model/component tests, formatting/lint/type/media/content checks, the 77-route production build, complete 65/65 Chromium regression, and manual 1440/820/390/360 px production review pass. The coherent milestone is committed locally for owner review; no push, pull request, merge, deployment, or next phase is authorized.

### 2026-09-02 — Home feedback v1 verified locally

- Expanded each bounded field state from six to ten visible specimens. Three deterministic overlapping windows cover all 18 published physical specimens across the cycle, while the first state mixes lateral, oblique, frontal, dorsal, ventral, and mandible views with lateral remaining dominant.
- Fixed the focus/touch jump and hover loop by keeping link hitboxes stationary and applying focus/parallax transforms only to the child image. Touch movement now supplies a bounded mobile parallax response without intercepting ordinary vertical scrolling.
- Replaced the generated Home SVG/derived previews with five owner-supplied static thumbnails: layered species catalog, feature-rich map, measurement reference, full preparation storyboard, and comparison visual. All are processed as 1200 px-longest-edge metadata-stripped WebPs through `pnpm media:process:home` and checked by normal media validation.
- Compressed the mobile statistics strip to a three-column, two-row layout with substantially smaller numerals. Focused model/component tests pass (4 tests), the full formatting/lint/type/media/content check passes (67 unit tests plus fixture validation), the production build prerenders 77 routes, and the complete Chromium regression passes 66/66. The branch remains local and unpublished.

### 2026-09-02 — Home hero field depth refinement verified locally

- Replaced independently styled depth cues with one pure normalized-depth presentation mapping. Every placement now derives its scale, sharpness, brightness, contrast, opacity, shadow, parallax travel, and base stacking from the same value; constrained art-directed slots distribute the foreground, midground, and background weight while preserving exact specimen links.
- Moved identity disclosure to a field-level overlay that measures the focused link and card, prefers above/below/left/right candidates, and clamps the complete card inside a 12px field margin at responsive sizes. Focus lifts the existing visual image without moving its hitbox or changing the composition.
- The full repository gate passes: formatting, ESLint, media/content validation, TypeScript, 68 unit tests, and invalid-fixture validation. Production build prerenders all 77 routes, and the complete Chromium regression passes 67/67; the focused Home journeys include desktop/mobile card containment and touch parallax. Manual production checks at desktop/mobile show the revised hierarchy without clipping. The branch remains local and unpublished.

### 2026-09-02 — Home hero hitbox/mobile popup refinement verified locally

- Replaced broad enhanced anchor hit regions with compact alpha-derived SVG paths generated from each reviewed specimen WebP. Transparent gaps remain pass-through, so background specimens are reachable through overlapping foreground anatomy; semantic links and the static/no-JavaScript fallback remain intact.
- Restored two-dimensional native field panning for narrow/zoomed touch layouts and removed the mobile identity action line. Mobile identity cards now use a small capped width, reduced typography, and compact padding so they do not obscure the focused skull.
- The full repository gate passes: formatting, ESLint, media/content validation, TypeScript, 68 unit tests, and invalid-fixture validation. Production build prerenders all 77 routes, the focused Home Chromium suite passes 12/12, and the complete Chromium regression passes 68/68. Manual desktop/mobile inspection confirms precise silhouette activation, overlap pass-through, compact cards, and zero horizontal overflow. The branch remains local and unpublished.

### 2026-09-06 — Measurements and Home milestones merged; preparation branch created

- Split the verified `agent/next-additions` history at `a6c1845` into the preserved `agent/measurement-page` branch and the Home-only continuation `agent/home-redesign`. Both branches were pushed without staging the existing owner-provided `agent_context/` files.
- Measurement PR #11 merged into `main` with normal merge commit `c36838a`; Home PR #12 then merged with normal merge commit `4db6804`. The source branches remain preserved on the remote.
- Created and pushed `agent/skull-prep-page` from the updated `origin/main` at `4db6804`. No preparation-guide implementation has begun; the branch is ready for the next approved scope.

### 2026-09-06 — Skull Preparation guide verified locally

- Completed the owner-authorized illustrated preparation guide and canonical page-system document, including all five defleshing alternatives, chemical/adhesive comparisons, seven curated images, thirteen references and resilient drawer/static navigation.
- The full quality gate, 77-route production build and 76/76 Chromium regression pass. Final route-only procedure-numbering refinement passed a rebuilt production check and all five focused guide journeys. Responsive manual review and source/media/scope audits pass.
- Preserve the coherent local checkpoint on `agent/skull-prep-page` for owner review. No push, PR, merge, deployment, other editorial page or later phase was started.

Future entries stay concise and evidence-based. Git history owns file-level chronology; this ledger owns phase outcomes, decisions, blockers, and next action.
