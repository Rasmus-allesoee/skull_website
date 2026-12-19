# Specimen submission system implementation plan

**Status:** Approved by the owner on 2026-12-01, with the recommended answer to every proposal in section 16 (P1–P12). Implementation proceeds gate by gate on `agent/specimen-submission-system`. Approval does not by itself authorize external accounts, secrets, pushing, merging or deploying (section 1); the owner authorized the Gate 5 service setup on 2026-12-07.

**Created:** 2026-11-30. **Last reviewed:** 2026-12-18.

**Branch:** `agent/specimen-submission-system` (from `main` at `cc4f89d`).

**Source input:** the owner's brief in ignored local context, `agent_context/specimen_upload_system/new_user_specimen_upload_page.md`, and the owner's answers on 2026-11-30 (section 1.2).

**Accepted architecture record:** [ADR 0016](../decisions/0016-reviewed-community-specimen-submissions.md) (Accepted 2026-12-01).

## 1. Purpose, authority, and approval boundary

Replace the owner's spreadsheet workflow with one guided submission system that the owner and external contributors use in exactly the same way. A submission is checked live in the browser, checked again on the server, reviewed by the owner with one click, and then turned automatically into canonical records, processed media and a website deployment.

This is the largest change to the site's boundaries since v1. Today the site has no backend, no uploads, no accounts and no runtime writes ([architecture §4](../architecture.md), [ADR 0001](../decisions/0001-static-first-nextjs.md)). The [implementation plan's deferred backlog](../implementation_plan.md) already lists what direct contributions require: object storage, signed uploads, submission state, a structured consent and rights grant, file sanitising, moderation, notifications, abuse controls, data retention and deletion, a privacy notice, and secure administration. This plan answers each of those.

Approval of this plan authorizes only the gates it lists, in order. It does not by itself authorize creating external accounts, connecting storage, adding secrets, opening the public form, pushing, merging, or deploying. Each of those remains an explicit owner action recorded in [project status](../project_status.md). On 2026-12-07 the owner authorized the agent to create Gate 5's accounts, stores and secrets itself, and lifted the rule that the agent never sees a key ([setup record](specimen-submission-setup.md)). Opening the form, pushing, merging and deploying still need the owner's explicit request.

### 1.1 Owner direction and how the design answers it

| Owner direction | Plan commitment |
| --- | --- |
| The CSV workflow is confusing: 121 columns across two files, half of them filled by script or agent | Contributors and the owner answer only human questions. Every identifier, status, precision, date stamp, slug, hierarchy, credit default, rights value and media declaration is derived (section 4.5). Hand-editing canonical files stops being part of the normal workflow |
| One system for the owner and for external users | One form, one validation rule set, one review step and one ingest path. The owner's specimens differ only in being marked as collection specimens (section 8.5) |
| A new main page for external submissions | A `Contribute` area with a landing page, the submission form, a status page, a photo guide, a data guide and contributor terms (section 4.1) |
| Clear mandatory, optional and highly recommended fields; not intimidating | Three visible tiers, a short required set (ten answers), defaults that mean "not recorded", and a record-completeness meter instead of more required fields (sections 4.2–4.4) |
| Accepted submissions go straight to the repository and website | After the owner's approval, the system allocates IDs, writes canonical files and media, opens a pull request, and merges it automatically when checks pass (section 8.3) |
| Automate as much as possible; little manual work | The owner's only routine action is approving a ready-made review with a preview. Everything before and after is automated (section 8) |
| Live rules that reject bad data and unlock Submit only when everything required passes | A shared rule registry runs in the browser, on the server and in processing, with blocking errors, acknowledgeable warnings and tips (section 5) |
| Measurement plausibility is hard without a large database | Impossible values block; plausibility is a warning that the contributor confirms. Reference ranges come from the collection itself and improve as it grows (section 5.3) |
| Mark user-submitted specimens | A canonical record source, a public "Community specimen" label, a filter and a plain explanation of what was and was not verified (section 11) |
| Photo and metadata guides, plus quick pop-ups with shared criteria | In-form ⓘ popovers that reuse the site's existing age, condition and measurement guidance from one source, plus two guide pages (section 4.6) |
| Mammals and birds use different measurements; more classes may follow | The form is driven by the existing class profiles. A new class becomes a profile definition, not a new form (section 4.3, step 3) |
| Be thorough; no inferior solutions that cause problems later | Decisions record alternatives and reasons. Evidence gates precede choices that depend on measurements (cut-outs, thresholds, capacity) |

### 1.2 Owner decisions recorded on 2026-11-30

| ID | Question | Decision |
| --- | --- | --- |
| OD1 | How does a submission that passes every automatic check reach the website? | **One-click review.** Everything is automated up to a ready-made change with a preview; the owner approves each submission before it is public |
| OD2 | What happens when a photo fails an automatic rule? | **Hybrid.** Technical rules always block. Quality rules warn with guide tips; the contributor can retake or submit anyway. Flagged photos reach review, where the owner accepts, accepts with a public non-standard-photo note, or asks for a retake |
| OD3 | Which fields are required? | **Balanced, with family as the minimum identification.** Identification to at least family plus certainty, lateral photo, skull length (measured or approximate), country found (or Unknown), condition, credit name, email and rights consent. The owner refines identifications when possible |
| OD4 | Which specimens can be submitted? | **Any mammal or bird.** Species missing from the collection are highlighted, and further specimens of present species are welcome |

### 1.3 Inherited constraints

- **No paid infrastructure.** The 3D plan's owner constraint ("operation must be completely free") applies here too (P2, confirmed 2026-12-01). Every service below is used inside a free tier that blocks rather than bills when exhausted.
- Static-first public pages, immutable `TAX-`/`SPEC-` identities, stable URLs, missing values never becoming zero, no EXIF-derived coordinates, curated public assets only in the public repository, WCAG 2.2 AA, and code/content rights separation all continue to apply ([AGENTS.md](../../AGENTS.md) §3–4).
- Normal builds still never call GBIF, a map API, storage or a database. Only the submission route and the processing workflows talk to external services.

### 1.4 Scope

In scope: the shared submission schema and rules; the form; client image checks; the taxon and location pickers; draft saving; a local package mode; the ingest compiler; automatic background removal; the hosted intake; the private review workflow; notifications; the canonical data-model changes; public marking of community specimens; guides, terms and privacy updates; capacity controls; media delivery that scales past the Git media threshold; and post-publication corrections and re-identification.

### 1.5 Non-goals for the first public release

- Accounts, profiles, passwords or public contributor pages. Identity is an email confirmed by link, plus a private status link.
- Community comments, voting, or community identification of other people's submissions.
- Automatic publication without the owner's approval (OD1). A trusted-contributor fast path can be reconsidered later with evidence.
- 3D model submissions. Models keep their own pipeline ([3D plan](3d-specimen-viewer.md)).
- Classes other than mammals and birds (OD4). The profile registry makes them a later data definition.
- A public dataset licence or API ([RIGHTS.md](../../RIGHTS.md) "Future data licence" remains unchanged).
- Selling, trading or valuing specimens.

## 2. Evidence: the current workflow and its constraints

### 2.1 What the owner fills in today

Read from `src/domain/content/schemas.ts` and the canonical CSVs on 2026-11-30:

| Source | Columns | Rows | Notes |
| --- | ---: | ---: | --- |
| `content/taxa/taxa.csv` | 27 | 15 | Slugs, hierarchy names and slugs, GBIF key, snapshot ID, default specimen, publication dates: all derivable |
| `content/specimens/specimens.csv` | 94 | 18 | 27 measurement `_status` columns, 2 date precisions, coordinate precision, publication state, crosswalk, rights enums: all derivable from simpler answers |
| `content/media/SPEC-*.json` | — | 18 | Views, orientation, alt text and calibration: derivable from the upload slots and one orientation answer |
| `public/media/specimens/` | — | 104 WebPs | 25 MB for 18 specimens, about 1.4 MB per specimen |

The ignored raw exports in `agent_context/metadata_csv/` show the friction: raw labels, free-form dates (`01/01/2023`), Danish free text in the private column, and measurements split into a separate bird sheet.

About 65 of the 121 columns need no human input: nearly all 27 taxon columns, the 27 measurement statuses, both date precisions, publication state, IDs, crosswalk mirror, rights enums and credit defaults. The remaining questions fit in eight short form steps, most of them optional.

### 2.2 Platform facts that constrain the design

Checked on 2026-11-30 against official documentation. Recheck before provisioning.

| Service | Relevant free-tier facts | Consequence |
| --- | --- | --- |
| Vercel Hobby functions | 4.5 MB request body; 300 s maximum duration; 1,000,000 invocations and 4 active CPU-hours per month | Photos cannot be posted through a function; they upload directly to storage. Heavy processing does not run in functions |
| Vercel Blob on Hobby | 1 GB-month storage, 10,000 simple and 2,000 advanced operations, 10 GB transfer per month. Not billed; over the limit, Blob is blocked for 30 days. Private stores and client uploads are supported and priced like public ones | Suitable as a short-lived private intake store if originals are deleted within minutes and an automatic circuit breaker closes intake well before any limit |
| Vercel Hobby image optimization | 5,000 transformations, 300,000 cache reads and 100,000 cache writes per month; over the limit, a 30-day wait | **Pre-existing risk.** The site requests 12 widths × 2 formats × up to 5 qualities per photograph; the last production warm-up created 1,639 variants for 104 photographs. A few hundred more specimens would likely exceed the cap and stop thumbnails. Gate 6 removes this dependency |
| GitHub Actions | Free on public repositories. GitHub Free includes $12 of private-repository compute per month (about 2,000 Linux minutes); without a payment method, usage is blocked, not billed. 500 MB artifact storage | Processing of unreviewed, private submissions runs in a private repository and must stay within the budget |
| GitHub repositories | Files over 100 MiB are rejected; repositories ideally stay under 1 GB and strongly under 5 GB. Pull-request references keep commits reachable after branch deletion; full removal needs GitHub Support | Personal data never enters Git, private or public. Media committed to the public repository cannot be fully withdrawn later |
| Cloudflare Turnstile | Free plan, up to 20 widgets | Bot protection without a paid plan |
| Transactional email | Resend Free: 3,000 per month, 100 per day, but sending needs a verified domain the site does not have. Consumer Gmail sending limits were not confirmed | Email needs a decision: a dedicated free mailbox over SMTP, or a purchased domain (P3) |
| GBIF API | Anonymous, CORS `*`. `/v1/species/suggest` and vernacular search work but rank common names poorly ("badger" returned a snail first). `/v2/species/match` returns the classification and an IUCN status. GBIF's documentation now labels the v1 Species API deprecated | GBIF remains the taxonomic authority; common-name discovery needs a better source; the existing `taxonomy:refresh` adapter should move to v2 |
| iNaturalist API | Anonymous, CORS `*`. Autocomplete put European badger and red fox first for "badger" and "red fox", returned four gull species for "herring gull", and includes reference photos | Good discovery source for the taxon picker, re-verified against GBIF. Usage terms and rate limits must be confirmed (Gate 3) |

**Measured 2026-12-01 (Gate 0):** 396 of 5,000 image transformations in the last 30 days, with a daily peak of about 100, read by the owner from the Vercel Usage dashboard. At about 16 variants per photograph, the remaining headroom covers roughly 290 new photographs a month, so the risk is real for a growing collection but not imminent. Gate 6 stays before public launch.

## 3. Architecture

### 3.1 One pipeline, two entry points

```text
                 ┌──────────────── shared, versioned, framework-free ────────────────┐
                 │ submission schema · field registry · rule registry · ingest      │
                 └────────────────────────────────────────────────────────────────────┘
                          ▲                    ▲                      ▲
 Contributor or owner     │                    │                      │
 /contribute/submit ──────┤  browser: live     │  server: same rules  │  processing: same rules
   (client island)        │  rules + photo     │  + Turnstile + size  │  + server-only checks,
                          │  checks in worker  │  + quota             │  cut-outs, previews
                          │                    │                      │
   Hosted mode ───────────┴─► Vercel route handlers ─► private Blob ─► private review repo (Actions)
   Package mode (local) ──────► downloaded .zip ──────► pnpm submissions:ingest ─┐
                                                                                 ▼
                       owner approves ─► ingest workflow ─► public PR ─► CI ─► auto-merge ─► Vercel deploy
```

- **Hosted mode** is the normal path for everyone, including the owner.
- **Package mode** saves a complete submission as a local `.zip` that `pnpm submissions:ingest` turns into canonical files. It ships first (Gate 3), so the owner stops editing CSV before any backend exists. It stays as the offline fallback when hosted intake is paused.
- Both modes call the same pure ingest function. A hosted submission and a package produce byte-identical canonical output.

### 3.2 Hosted flow

```mermaid
sequenceDiagram
    participant C as Contributor's browser
    participant V as Vercel route handlers
    participant B as Private Blob store
    participant R as Private review repository
    participant O as Owner
    participant P as Public repository
    Note over C: Photo checks run in the browser while the form is filled in (Q6)
    C->>V: Turnstile token + email ("Send code")
    V-->>C: Six-digit code by email
    C->>V: Code
    V-->>C: Signed verified-email token (Q7)
    C->>V: Turnstile token + verified-email token + draft manifest (no images)
    V-->>C: Submission ID + scoped upload tokens
    C->>B: Normalized photos, uploaded directly
    C->>V: Final manifest
    V->>V: Re-validate with shared rules, verify uploads
    V->>B: manifest.json (contains private contact data)
    V-->>C: Status link (also emailed)
    V->>R: repository_dispatch (submission ID only)
    R->>B: Fetch photos and manifest
    R->>R: Server checks, cut-outs, previews, proposal
    R->>B: Store final candidates, delete originals
    R->>O: Review pull request (GitHub notification)
    O->>R: Merge = approve (or request changes / close)
    R->>P: Ingest branch: records, media, declarations
    P->>P: CI passes, auto-merge, Vercel deploys main
    R->>C: "Published" email with the specimen URL
```

### 3.3 Why this architecture

| Option | Verdict | Reason |
| --- | --- | --- |
| **Chosen:** route handlers on the existing Vercel project, private Vercel Blob for transient files, a private GitHub repository for review and processing, pull requests into the public repository | Recommended | Keeps the static site, Git review and existing validators as the source of truth. No database, no account system, no admin authentication to build: GitHub provides the owner's authentication, two-factor protection, mobile app, notifications and audit trail. Free tiers block instead of billing |
| Fully automatic publication | Rejected (OD1) | Spam, copied photos, protected species, human remains and personal data would reach the public site before anyone saw them |
| Custom admin page with its own login | Deferred | Needs authentication, sessions, CSRF protection and an authorization model on a public site. GitHub review is safer for one curator. Revisit if several curators or high volume make GitHub review slow |
| Review in public pull requests | Rejected | The public repository would expose unreviewed photos and data, and pull-request history cannot be fully deleted |
| Database or hosted backend (Supabase, Firebase, a CMS) | Rejected now | A new operational system, vendor coupling and a second source of truth beside Git. Free projects on some providers pause when idle (not rechecked). Revisit under ADR 0002's review triggers |
| Cloudflare Worker with R2 | Rejected as baseline | R2 is usage-billed beyond its free allowance and a third-party guide reports that bucket creation asks for a payment method (unconfirmed). Workers Free has a small per-request CPU budget unsuited to image work. The existing Cloudflare account remains the candidate media host (section 9.4) |
| Contributions by email or GitHub issue forms | Rejected as the main path | No live validation, manual transcription, and GitHub accounts exclude most contributors. Email stays the documented fallback |
| Uploads straight into the review repository | Rejected | Function bodies cap at 4.5 MB, and anything committed stays reachable through pull-request references |

### 3.4 Data classes and where they may live

| Class | Examples | Allowed locations | Never in |
| --- | --- | --- | --- |
| Public, reviewed | Canonical records, processed media, credit names, published coordinates | Public repository, website, media host | — |
| Private, non-personal | Unreviewed photos and previews, proposals, check reports, curator notes | Private Blob store, private review repository | Public repository, logs of public workflows |
| Personal | Email address, private notes to the curator, confirmation state, IP-derived rate-limit keys | Private Blob store only, with retention limits (section 10.2) | Any Git repository, review pull requests, Actions logs, analytics |
| Secrets | GitHub App keys, Turnstile secret, signing key, mail credentials (no Blob token: Vercel connects the store with short-lived credentials, and workflows reach it through the website with GitHub's OIDC tokens) | Vercel environment variables and private repository secrets. The website generates its own signing key and keeps it in each private Blob store, so Preview gets its own; Preview otherwise uses only test keys | Code, logs, any Git repository |

## 4. Contributor experience

### 4.1 Routes

| Route | Purpose | Rendering |
| --- | --- | --- |
| `/contribute` | What is accepted and why, the four-step process, what is required, rights in plain words, highlighted missing families and species, "Start a submission" | Static |
| `/contribute/submit` | The submission form | Static shell + client island; JavaScript required, with a no-JavaScript message and the contact fallback |
| `/contribute/status` | Progress of one submission; revision when changes are requested | Static shell; the client reads the signed token from the URL fragment and calls the API |
| `/contribute/photo-guide` | How to photograph each view (section 4.6) | Static |
| `/contribute/data-guide` | How to identify, measure, assess age and condition, record location and preparation | Static |
| `/contribute/terms` | Contributor terms, versioned | Static |
| `/api/submissions/*` | Intake endpoints (section 8) | Dynamic, Node runtime |

The header gains a `Contribute` item. This replaces the deferred `/contribute` contribution-protocol route in [project overview §5](../project_overview.md). Entering `/contribute/submit` uses native document navigation because it has its own CSP ([ADR 0009](../decisions/0009-maplibre-first-navigation-and-worker-csp.md) pattern).

### 4.2 Form design principles

1. **Ask only what a person can answer.** Never show a status, precision, ID or slug field. "Measured with calipers / approximate with a ruler" replaces `skull_length_mm_status`; choosing year only, or year and month, replaces `acquisition_date_precision`.
2. **Three visible tiers.** Each field carries a text label, not a colour alone: `Required`, `Recommended` (brass) or no label for optional. Each step shows "2 of 3 required done" and its recommended count.
3. **Untouched means not recorded.** Optional answers default to "Not recorded", matching the canonical missing-value semantics. Nothing silently becomes "No", zero or complete.
4. **Controls match the data.** Up to six choices: radio cards or segmented buttons with short criteria. Long lists (species, country): searchable combobox. Several values (cleaning methods): chips. Numbers: decimal inputs with a fixed unit suffix that accept a comma decimal (`84,5` becomes `84.5`). Free text only for genuinely variable facts, with a length limit and a private-information check.
5. **Conditional questions.** Descriptions appear only after "Yes"; peroxide strength only after peroxide whitening; missing teeth only for mammals; bird measurements only for birds.
6. **Feedback timing.** Validate a field after the person leaves it or pauses, never before they have interacted. Blocking problems appear inline and in an error summary that links to each field, following the GOV.UK pattern.
7. **Encourage without forcing.** A record-completeness meter (Basic, Good, Excellent) rewards recommended fields. It is a nudge, not a gate, and is not shown publicly.
8. **Never lose work.** The draft saves locally after every change: fields in local storage, photos in IndexedDB. A banner offers to resume. Several drafts can coexist, and "Start the next specimen from this one" copies species, place, date, preparation and credit for batch entry.
9. **Free navigation.** Steps are pages in one island with a progress rail (desktop) or a compact header (phones). Any step can be visited in any order; the Review step lists everything outstanding.
10. **Plain language with exact meaning.** "How sure are you?" maps to identification confidence; "How did you get it?" maps to acquisition source. Every controlled answer has an ⓘ with the shared criteria (section 4.6).

### 4.3 The steps

**Step 1 — What animal is it?** (Required)

- One search field for common names, scientific names and Danish names. Results come in three groups:
  1. taxa already in the collection, from the local generated index, instantly and offline, marked "In the collection · 3 specimens · more are welcome";
  2. iNaturalist autocomplete restricted to mammals and birds, with a reference photo, English (and Danish where available) name and rank, marked "New to the collection" where applicable;
  3. a fallback "I can't find it": type a scientific name and choose its family, flagged for the owner.
- Choosing a result resolves it through GBIF `/v2/species/match`. Synonyms resolve to the accepted name with a visible note ("*Canis vulpes* is a synonym of *Vulpes vulpes*").
- "How specific can you be?" — Species (or subspecies), Genus only, Family only (OD3). Family is the minimum.
- "How sure are you?" — Sure, Probably, Not sure, each with criteria in an ⓘ.
- The class decides the rest of the form: mammal or bird profile. Other classes see "We currently accept mammal and bird skulls" and a contact link. `Homo` is refused with a short explanation (section 10.4).

**Step 2 — Photos** (Lateral required; others recommended)

- Six slots: lateral, oblique, frontal, dorsal, ventral, mandible-dorsal. Each shows a mammal or bird silhouette of the expected view and a one-line instruction. Phones open the camera or library from each slot. Several files can be dropped at once into a tray and then dragged or tapped into slots.
- Each photo is checked in a Web Worker as soon as it is added (section 5.4). The slot shows ✓ Passed, ⚠ warnings, or ✕ Fix needed, with expandable reasons and the matching photo-guide section.
- After the lateral photo: "Which way does the snout point?" with two mirrored silhouettes. This sets `orientation`.
- A transparent cut-out is detected automatically and is checked against its own alpha. For a photo with a background, a small checking model in the photo worker finds the skull's outline in a few seconds (owner decision Q6, 2026-12-06; built in Gate 5). With that outline, the sharpness, exposure, framing, subject-size and colour rules and MEAS-PHOTO run before Submit. A preview warns about anything the automatic cut-out would keep with the skull (an object at the frame's edge, a reflection), so the person can retake the photo while still filling in the form. The published cut-out is still made after submission (section 6.1); the browser's outline is only for checks and is never published.
- Photos are normalized in the browser before upload: orientation applied, metadata stripped, longest edge capped (4,096 px for ordinary photos, 3,200 px for cut-outs). The browser never reads or keeps EXIF GPS. **Measured (Gate 3):** a cut-out is stored as lossless PNG (median 2.6 MB, at most 5 MB at 3,200 px), a photo with a background as JPEG at quality 0.92 (median 1.2 MB at 4,096 px); section 17.

**As built (Gate 3).** The steps follow this section with these choices:
- Specificity comes from the chosen name's rank, and a chosen species offers one-click "Use the genus …" and "Use the family …" alternatives, instead of a separate "How specific" question.
- Collection taxa match instantly and offline by English, scientific and Danish names and aliases. iNaturalist results follow after 400 ms of no typing and at least three characters. A chosen result is matched with GBIF; a synonym is matched again under its accepted name and kept as `entered_name`.
- Measurements count as measured with calipers unless "Approximate" is ticked.
- The map loads only on "Show the map"; typed or pasted coordinates (decimal, hemisphere letters or degrees–minutes–seconds) are the keyboard path.
- Countries use the browser's English region names in a native select.
- The date photographed is offered from the photos' EXIF capture date.
- Guide links point only at pages that exist; the photo guide, data guide and terms arrive with Gate 7.
- The form saves the draft on every change, after a 400 ms pause, and at once when the page is hidden or closed.

**Step 3 — Measurements** (Skull length required; others optional)

- Driven by the class profile in `measurementProfileLayouts`. "Key measurements" shows the profile's primary set; "More measurements" opens the additional set. A future class adds a profile, not a new form.
- Skull length is required with "Measured with calipers" or "Approximate (ruler or tape)". For an incomplete skull (Poor or Fragmentary), it is the greatest length of what remains, and the condition description says what is missing (owner decision Q1, 2026-12-02). There is no "can't be measured" escape: every published lateral photo keeps its calibration, and comparison shows the fragment at its true size.
- Every measurement has an ⓘ with the definition. For mammals and birds, a "Where to measure" thumbnail of the reviewed `/methodology` diagram, with only that measurement highlighted, sits beside the field at all times; pressing it opens the diagram large under the field with the definition and a link to the Measurements page. It is always visible and opens on press rather than hover, because most people do not know the anatomical terms and phones have no hover (owner feedback, 2026-12-04). Bird diagrams and definitions use the SPEC-0004 reference at `/methodology/birds` (2026-12-13).
- Plausibility warnings appear beside the value (section 5.3), with one-click fixes such as "Convert from centimetres".
- Prepared skull mass sits here, recommended. Body mass is optional and clearly separated ("the animal's weight, if known").

**Step 4 — Condition and biology** (Condition required)

- Condition: five cards, 1 Excellent to 5 Fragmentary, with the existing criteria. Optional condition description.
- Age class (recommended): the existing six classes with criteria, plus Neonate (newborn, hatchling or unborn young), added at the owner's request on 2026-12-04; optional "How did you judge age?" text.
- Sex (optional): Female, Male, Unknown; "Not recorded" by default.
- Pathology and trauma (optional): Yes, No, Not assessed; a description is required after Yes.
- Missing teeth (mammals, optional): a number stepper with "Not counted".
- "Did you keep the rest of the skeleton?" (optional): Full, Partial, None.

**Step 5 — Where, when and how** (Country required)

- Country: searchable list plus "Unknown".
- Place name (recommended): public text with a warning against home addresses.
- Map point (recommended, loaded on request): MapLibre on OpenFreeMap tiles, as on `/map`, but in the detailed Standard style, whose roads, paths and villages help place a pin (owner feedback, 2026-12-04). Pin, typed coordinates, or pasted `55.34, 8.45`. Precision is a slider with 14 stops from Exact through about 10 m, 25 m, 50 m, 100 m, 250 m, 500 m, 1 km, 2.5 km, 5 km, 10 km, 25 km and 50 km to about 100 km; the map draws the circle as it moves (owner feedback, 2026-12-16, replacing six chips; their values remain valid). The pin is published exactly where the person places it, and the chosen precision is the uncertainty radius around it (owner decision Q2, 2026-12-02, as on iNaturalist). The form says this plainly beside the map, and suggests placing the pin on a less specific spot, such as the nearest village, when the exact place should stay private.
- Date found (recommended): year, optional month, optional day, or "Don't know".
- How did you get it? (recommended): Roadkill, Washed up on a beach, Found in nature, Hunting, Captive animal (zoo, farm, pet), Gift or donation, Purchased (P8), Other, Unknown.
- Collected by someone else? (optional): their public credit, such as a relative who gave the contributor the body (owner wording, 2026-12-16; the payload key stays `found_by`).
- Story (optional): curated provenance text, with the private-information check.

**Step 6 — Cleaning and preparation** (Optional, skippable as a whole)

- "Bought or received already cleaned" sets every preparation field to not recorded.
- Defleshing chips, degreasing chips, whitening choice with conditional peroxide strength, durations with units, and notes. Each method's ⓘ links to the matching section of `/guides/skull-preparation`.

**Step 7 — Credit and rights** (Required)

- Public credit name (pseudonyms allowed). Photographer, if someone else, with a statement that they agreed.
- Email (private), with "We use this only for this submission" and a link to the privacy notice. "Send code" emails a six-digit code, and typing it verifies the address before Submit (owner decision Q7, 2026-12-06). A note beside the button says so, and until the code is confirmed the missing answer reads "Confirm your email: press Send code, then type the 6-digit code from the email" (owner feedback, 2026-12-16). A browser that has verified an address remembers it, signed, so the owner and repeat contributors verify once.
- Optional: your own label for the specimen (becomes `specimen_id_raw`), a private note to the curator.
- Consents, each a separate checkbox: the photos are mine or I have permission; I grant the licence in Contributor Terms v1; I legally own or hold the specimen; it is not human; I have read the privacy notice.

**Step 8 — Review and submit**

- One summary card per step with Edit links, the completeness meter, and every open warning. Each warning needs an explicit "I've checked this" (optionally with a short note); acknowledgements travel with the submission.
- Turnstile runs here. Submit unlocks only when no blocking issue remains and every required answer is present. Upload progress is shown per photo, with resumable retry.

### 4.4 Field catalogue

| Question | Tier | Canonical result |
| --- | --- | --- |
| What animal is it? | Required (≥ family) | Existing taxon, or a new taxon proposal from GBIF |
| How specific / how sure | Required | Taxon rank and qualifier; specimen identification confidence (section 7.3) |
| Lateral photo + snout direction | Required | Lateral media asset, `orientation` |
| Oblique, frontal, dorsal, ventral, mandible-dorsal photos | Recommended | Media assets |
| Skull length + method | Required (for an incomplete skull, the length of what remains) | `skull_length_mm` + status |
| Prepared skull mass | Recommended | `skull_mass_g` + status |
| Other profile measurements | Optional | Value + status; out-of-profile fields compiled as not applicable |
| Condition | Required | `condition` |
| Condition description | Optional | `condition_description` |
| Age class + evidence | Recommended | `age_class`, `age_detail` |
| Sex | Optional | `sex` |
| Pathology, trauma | Optional | Status + description |
| Missing teeth (mammals) | Optional | `missing_teeth_count` |
| Rest of skeleton kept | Optional | `skeleton_completeness` |
| Body mass | Optional | `body_mass_g` + status |
| Country | Required (Unknown allowed) | `country_code` |
| Place name | Recommended | `location_label` |
| Map point + precision | Recommended | Latitude, longitude, `coordinate_precision`, `coordinate_uncertainty_m` |
| Date found | Recommended | `acquisition_date` + derived precision |
| How obtained | Recommended | `acquisition_source` |
| Collected by | Optional | `collector_credit` |
| Story | Optional | `collection_history` |
| Cleaning | Optional | Preparation fields + statuses |
| Date photographed | Optional; offered from the photo's capture date for confirmation | `photographed_on` + precision |
| Own label | Optional | `specimen_id_raw`; omitted when not given (section 7.2) |
| Credit name, photographer | Required / optional | `owner_credit`, `specimen_credit`, `media_credit` |
| Email, curator note | Required / optional | Private manifest only |
| Consents | Required | Rights fields, terms version |

Required answers: identification, certainty, lateral photo, snout direction, skull length, condition, country, credit name, email, consents. That is ten, matching OD3.

### 4.5 What the system fills in

| Canonical value | Source |
| --- | --- |
| `specimen_id`, `taxon_id` | Next unused IDs, allocated at ingest under a serialized lock (section 8.3) |
| `species_name` | Linked taxon display name |
| `publication_status`, `published_on`, `updated_on`, `uploaded_on` | Ingest date |
| `is_type_or_reference_specimen` | `false`; owner-only during review |
| All 27 measurement statuses | Value present + method → `measured`/`approximate`; empty → `not_recorded`; outside the profile → `not_applicable` |
| Date and coordinate precisions | From the partial date and the precision slider |
| Observation statuses | From Yes / No / Not assessed |
| `data_rights`, `media_rights` | From the consent and terms version (section 7.4) |
| Record source | `community`, or `collection` for the owner (section 8.5) |
| New taxon row | GBIF classification, keys and IUCN status; slug from the English name (`red-fox`), scientific name, `{genus}-sp` or `{family}-indet`; English and Danish names proposed from iNaturalist/GBIF for review; a taxonomy snapshot in the existing format |
| Default specimen | First specimen of a new taxon; unchanged for existing taxa |
| Media declaration | Views from slots; orientation; templated alt text ("Lateral view of red fox skull specimen SPEC-0042."); default calibrations (lateral: subject-bounds width ↔ skull length; dorsal/ventral: subject-bounds height ↔ skull length; frontal: width ↔ skull or cranium width). Mandible calibration needs landmarks and stays empty unless the owner adds it |
| Media pixels | Cut-out, sRGB, stripped metadata, WebP master and responsive variants, bounds and hit paths |

**Future expansion requested 2026-12-18 (after v1).** Extend submissions beyond mammals and birds to reptiles, amphibians, fish and other animal groups. For each group, review taxonomic coverage, identification, measurement profiles, applicable fields and photo guidance before changing eligibility. OD4 still governs current intake.

### 4.6 Guidance: popovers, data guide and photo guide

- **One source of criteria.** The age, condition and measurement criteria currently live in `src/features/exhibit/RecordGuides.tsx` and `measurementDefinitions`. Gate 2 moves the criteria text into a domain vocabulary module. The specimen-page guides, the form popovers and the data guide all render from it, so visitors and contributors read identical definitions.
- **Popovers** use the shared `InfoHint` component (native Popover API, hover, click, tap and keyboard), already used by the catalog filters and 3D settings.
- **Photo guide** (Gate 7, owner-requested ImageGen examples based on SPEC-0003): one Views topic with six silhouettes, individual examples and setup instructions. Separate quality topics cover frontal depth of field and perspective against the original stack, framing, colour balance (saturation and white balance), lighting (soft, even, no hard shadows); background (plain, matte, contrasting); distance and zoom (shoot from at least about 50 cm with moderate zoom to limit perspective distortion, which matters for scale comparison); filling the frame; keeping the camera level; handling the mandible; optional focus stacking; phone settings. Each automatic photo rule links to the matching section.
- **Data guide** (Gate 7): identification tips and when to choose genus or family; calipers versus ruler and how to report approximate values; links to `/methodology`; age and condition criteria; pathology versus trauma; location precision and privacy; preparation methods linking to the preparation guide.

### 4.7 After submission

1. The success screen shows the submission ID and a status link (also emailed). Nothing more is asked of the person: the email was verified in the form (Q7), and the photo checks ran before Submit (Q6).
2. Submission moves straight into processing. The confirmation P4 requires happens in the form, so no submission waits on a link or expires unconfirmed.
3. The status page shows Received, Checking, In review, Changes requested, Approved, Published (with the URL) or Not accepted (with the reason).
4. **Changes requested.** The owner's message appears on the status page and in an email. "Revise" loads the submission into the form; the person replaces a photo or edits answers and resubmits, creating revision 2 of the same submission.
5. The person can withdraw a submission until publishing starts. **Changed 2026-12-07:** once ingest has begun, the public pull request may already be merging, so removal then goes through the takedown process.
6. **Built 2026-12-07.** A photo whose SHA-256, size and type match the previous revision's is carried: its earlier file is kept, it is not uploaded again, and processing reuses what it made from it. In another browser the form rebuilds the draft from the server's answers, and the person adds the photos again; identical photos are still recognized.

The status link carries a signed token in the URL fragment, so it never reaches server logs or analytics. Without the token, a submission ID reveals nothing.

### 4.8 Accessibility, devices and failure states

- WCAG 2.2 AA: native inputs, `fieldset`/`legend` groups, errors bound with `aria-describedby`, an error summary, visible focus, 24 px targets, 200% zoom and 320 px reflow, reduced motion, and forced colours. Every photo check result is announced and available as text.
- Keyboard alternatives for drag-and-drop slots and the map pin (typed coordinates).
- iPhone HEIC: Safari converts to JPEG when the file input does not accept HEIC. A HEIC that arrives anyway gets a specific message.
- Older browsers without `OffscreenCanvas` run the photo checks on the main thread with a progress indicator.
- Network failure during upload: per-photo retry; the draft is never discarded until the server confirms receipt.
- Intake paused (kill switch, circuit breaker or provider outage): the form explains it, keeps the draft, and offers a later retry.

## 5. Validation and guard-rails

### 5.1 Rule engine

- **One registry** in `src/domain/submissions/rules/`. Each rule has a stable ID (`MEAS-UNIT-010`), scope (field, cross-field, photo, submission), applicability (profile, conditions), severity, a message, a guide link and table-driven tests.
- **Severities.** `block`: Submit stays locked. `warn`: must be acknowledged; travels to review. `tip`: informational.
- **Where rules run.** The browser runs every rule it can compute. The server re-runs every rule on the received data and ignores client-reported results. Processing adds rules that need server data (published photo hashes, GBIF re-match, the cut-out mask).
- **Tunable thresholds** live in a reviewed configuration file, `content/submissions/rules-config.json`, so the owner can loosen or tighten a threshold without touching code. Changing it bumps the ruleset version.
- **Versioning.** Each submission records the ruleset version it was checked with and the warnings it acknowledged. The review report shows both.
- **No false blocks on real data.** Before a blocking rule is enabled, it must pass every published specimen and photo. A rule that wrongly blocks real data becomes a warning until fixed.

**Implemented 2026-12-01 (Gate 2).** `src/domain/submissions/rules/` holds 45 rules with stable IDs (30 blocking, 12 warnings, 3 tips; after Q1, 29, 12 and 4); `evaluateSubmission` runs them, sorts findings by severity and form order, matches acknowledgements and reports stale ones. The ruleset identifier is a hash of every rule's ID, revision and severity plus the thresholds file, so it changes with any edit and nobody has to remember to bump it. A unit test turns each of the 18 published specimens back into form answers and confirms that none of them meets a blocking rule. Rules that need pixel statistics, country borders or the cut-out mask come with Gates 3 and 4; the [content data model](../content_data_model.md) section 20 lists the registry.

### 5.2 Field and cross-field rules (initial set)

| Area | Block | Warn |
| --- | --- | --- |
| Required answers | Any required answer missing | — |
| Numbers | Non-numeric, negative, zero, non-finite, more than two decimals | — |
| Observations | Pathology or trauma "Yes" without description | — |
| Dates | Found date in the future; impossible calendar date | Before 1900 ("historical specimen?") |
| Text | Over length limits; control characters | An email, phone number or URL in a public field; a street address pattern in the place name |
| Credit | Empty after trimming | Credit name looks like an email |

### 5.3 Measurement plausibility

The owner noted that checking against species averages seems to need a huge database. The plan avoids that dependency:

1. **Impossible values block.** Absolute class bounds, deliberately wide (for example, a bird skull longer than 700 mm, which leaves room for pelicans), plus part–whole relations that hold by definition. Example: a maxillary tooth row cannot exceed skull length. Every relation in the hard set is checked against the `/methodology` landmark definitions first; a relation that is not strictly definitional is only a warning. For example, cranium width can legitimately exceed zygomatic width in some mammals, so that pair is a warning, never a block. As implemented, only prepared skull mass ≤ body mass blocks: the landmark definitions make no length pair strictly definitional, so tooth rows, condylobasal length, widths against zygomatic width and bill length against skull length warn. The thresholds file lists every relation, and its schema refuses a blocking relation that is not on the definitional list in code.
2. **Unit slips get a one-click fix.** A value that is about ten times too small or large against the reference range triggers "This looks like centimetres — convert to 84 mm?".
3. **Reference ranges come from the collection.** The content build generates `submission-reference-ranges-v1.json`: for each measurement, the published values at taxon, genus, family, order and class level (count, minimum, maximum, median). A value outside the nearest level that has at least three specimens, widened by a configurable tolerance, triggers a warning. As the collection grows, the ranges get better automatically. The tolerance widens on a ratio scale (minimum ÷ (1 + t), maximum × (1 + t)) and grows from 25% at taxon level to 100% at class level. **Unmeasured:** whether these tolerances warn too often; recalibrate as the collection grows.
4. **Consistency with the photo (MEAS-PHOTO, Gate 4).** A photo and the values describe the same skull, so the outline's shape constrains a ratio for any species or age: skull width ÷ length against the dorsal view, skull height ÷ length against the lateral view. The rule compares (measurement ÷ length) with (short side ÷ long side of the outline) and warns outside 0.75–1.25 (dorsal) or 0.5–1.25 (lateral; a mandible in the photo makes it taller). It uses only an exact outline: a transparent cut-out, or a photo processing re-measured from its automatic cut-out. Evidence in section 17 (2026-12-06).
5. **External reference data (later, optional).** Bird bill measurements in published trait datasets such as AVONET could widen coverage. Live-bird culmen includes the keratin sheath, so any comparison needs a wide tolerance. **Unverified:** the dataset's licence; check before use.

Plausibility never blocks. It warns, asks for confirmation and flags the value for the owner. Natural variation, juveniles and rare species are exactly where a fixed rule would be wrong.

### 5.4 Photo rules (OD2: hybrid)

| ID | Rule | Severity | Runs in |
| --- | --- | --- | --- |
| IMG-TYPE | JPEG, PNG or WebP; decodable; single frame | Block | Browser, server |
| IMG-SIZE | Longest edge at least 1,600 px; at most 60 MP decoded (decompression-bomb guard) | Block | Browser, server |
| IMG-LATERAL | Lateral photo present | Block | Browser, server |
| IMG-DUP-SELF | The same photo used for two views (perceptual hash) | Block | Browser, server |
| IMG-DUP-PUBLISHED | Near-identical to a published collection photograph (hash list generated at build) | Block, with "contact us if this is wrong" | Browser, processing |
| IMG-SIMILAR-PUBLISHED | Very similar to a published photograph, but not near-identical | Warn | Browser, processing |
| IMG-SHARP | Low sharpness inside the subject | Warn | Browser, processing |
| IMG-EXPOSURE | Clipped highlights, or too dark (under-exposed) inside the subject | Warn | Browser, processing |
| IMG-FRAMING | Subject touching an edge (possibly cropped); a small subject is IMG-SUBJECT-RES | Warn | Browser, processing |
| IMG-SUBJECT-RES | Subject's longest side under 1,200 px | Warn | Browser, processing |
| IMG-CAST | Strong colour cast | Tip | Browser |
| IMG-CUTOUT | The automatic cut-out needed the rough edge, or a new photo (an object at the frame's edge, a reflection, or an uncertain outline on a light background); replaces IMG-BACKGROUND. Before Submit, the checking model's preview warns about a stand or reflection the trimmed cut-out would keep (Q6) | Warn | Browser, processing |

Every warning names the problem, shows where it was found (a heat-map overlay for blur and clipping), and links to the photo-guide section. "Submit anyway" is always available for warnings. At review the owner chooses: accept; accept with the public note "Photograph below the collection's photographic standard" (section 11); or request a retake.

**Calibrated 2026-12-02 (Gate 3).** `photo-metrics.ts` measures blur inside the subject (a no-reference re-blur metric, Crété-Roffet 2007, on the subject's crop at up to 2,048 px), the share of clipped subject pixels, the luma the brightest 2% of the subject reaches, the subject's mean CIELAB colour and the share of the frame's border the subject touches. Thresholds in `rules-config.json` were set so all 116 of the owner's cut-outs and all 104 published photographs pass while degraded copies warn (section 17): IMG-SHARP above blur 0.58, IMG-EXPOSURE above 5% clipped or below highlight level 150, IMG-FRAMING above 0.5% edge contact, and the IMG-CAST tip beyond 12 CIELAB units from the bone tone (a\* −2.5, b\* 9). `pnpm submissions:photo-report` re-runs the analysis on any folder for recalibration.

**Only with an exact outline.** These statistics need the subject's outline. A cut-out's alpha gives it exactly; for a photo with a background, the outline estimated from the frame's border colour also took in stands, glass plates, paper and velvet folds on most of the owner's 76 unedited photos, so blur, exposure, colour and framing there mostly measured the background (a σ = 3 blur moved the median blur of those photos far less than a cut-out's). The rules therefore apply to cut-outs now and to other photos once Gate 4's automatic cut-out supplies the outline; the statistics are recorded for every photo, marked `alpha` or `estimated`. **Gate 5 (Q6):** the form's checking model gives photos with a background an outline before Submit. On the 28 benchmark pairs its statistics stayed within 0.02 blur of those from the owner's own cut-outs and changed no warning, so these rules will run in the browser on it too. Processing still re-measures every photo from its final cut-out. A small subject is covered by IMG-SUBJECT-RES, which measures what matters (pixels on the skull), so IMG-FRAMING checks only edge contact.

**IMG-BACKGROUND is replaced by IMG-CUTOUT (Gate 4).** Whether a background is plain enough depends on the cut-out method. The owner's real backgrounds (texture 0.6–8.8, uniformity 0.27–1.0 in the frame band) overlap synthetic wood grain, plaid and clutter, so a fixed plainness threshold would warn on the owner's own photos or miss clutter. Instead, processing checks the cut-out itself (section 6.1) and IMG-CUTOUT reports the result. Processing also re-measures a photo with a background from its cut-out, so IMG-SHARP, IMG-EXPOSURE, IMG-FRAMING and IMG-CAST apply to it with an exact outline.

**Duplicate fingerprints (Gate 2).** A 256-bit difference hash of the subject's bounding box, weighted by the subject mask so the background colour does not count, with a mirrored hash for flipped copies. The browser and Sharp compute it with the same pure code after scaling the photo to 512 px. Measured on the 104 published photographs (section 17), distinct photos are at least 25 bits apart, while resized, re-encoded, mirrored and re-padded copies stay within 19 bits. IMG-DUP-PUBLISHED therefore blocks at 10 bits or fewer and the new IMG-SIMILAR-PUBLISHED warns from 11 to 20 bits. IMG-DUP-SELF blocks two views of one submission within 10 bits. A copy flattened onto white measured 8–37 bits, so some of those only warn.

### 5.5 Identification rules

- Block: no taxon chosen; rank above family; class not Mammalia or Aves; genus `Homo`.
- Warn: the chosen name is a synonym (resolved automatically, shown); GBIF match is fuzzy; "Not sure" combined with species rank ("Consider choosing the genus").
- Processing re-matches every taxon against GBIF and records the snapshot. A changed or failed match becomes a review flag, never a silent rewrite.
- Tip: the species is new to the collection, or how many specimens it already has.

### 5.6 Location, date, legal and ethical rules

- Coordinates: block outside −90..90 / −180..180 and exactly 0,0. Warn when the point falls outside the chosen country (simplified public-domain Natural Earth borders with a 25 km coastal buffer). If swapping latitude and longitude would land in the country, offer the swap.
  - **Implemented 2026-12-04 (Gate 3) as LOC-OUTSIDE.** The owner approved the download of Natural Earth's 1:50m admin-0 countries (version 5.1.1, 0.8 MB, public domain). `pnpm submissions:borders <zip>` simplifies them (Douglas–Peucker at 3 km, two decimals) into the reviewed `content/submissions/country-borders.json` (237 countries, 39k vertices, 0.5 MB). The content build writes one file per code to `public/generated/country-borders/`, and the form fetches only the chosen country (Denmark: 1.5 KB). Ingest loads them all.
  - The buffer is `location.country_buffer_km` (25), widened to the chosen precision's radius, because a pin may lie anywhere within its stated uncertainty. Beyond it the rule warns with the distance ("far" beyond 1,000 km, where the local projection is only approximate). It tries, in order, swapping latitude and longitude, and a lost minus sign for west or south; the first reading that lands in the country becomes a one-click fix that keeps the precision.
  - Territories that Natural Earth draws inside another country (French Guiana, Réunion, Guadeloupe, Martinique and Mayotte in France; Svalbard in Norway; Bonaire in the Netherlands; Cocos and Christmas Islands in Australia) use that shape. Somaliland and Northern Cyprus join Somalia and Cyprus. Bouvet Island, Tokelau, the US Minor Outlying Islands and Gibraltar have no shape of their own, so they are not checked.
- Threatened species (IUCN Vulnerable, Endangered or Critically Endangered from the GBIF match): tip to the contributor about public precision; the owner sees the status; the publication policy is P7. The tip uses the browser's match; processing and publication ask GBIF again, and only that answer decides (section 10.5).
- Legal possession and "not human" are attested by consent; human remains are refused by the identification rule regardless.
- The photo's capture date may prefill "date photographed" with visible confirmation. Location is never taken from photo metadata: photos of cleaned skulls are usually taken at home, so EXIF GPS would reveal the contributor's address.

### 5.7 Server and processing checks

- Turnstile verification, rate limits and quotas (section 10.1).
- Upload verification: every declared photo exists, matches its declared size and hash, and decodes with Sharp under a pixel limit. Files are re-encoded, which neutralizes malformed or polyglot files.
- GBIF re-match, published-photo hash comparison, cut-out generation and quality, preview generation, reference-range checks on final values.
- Text fields are escaped before they appear in Markdown review reports, including `@` mentions, links, images and HTML, so a submission cannot notify GitHub users or inject content into the review.

## 6. Photographs: processing, cut-outs and quality

The site's look depends on transparent cut-outs on the charcoal stage. Most contributors cannot make cut-outs, so the system must.

### 6.1 Cut-out pipeline

- A contributor-supplied transparent PNG or WebP is validated (alpha present, corners transparent, one main subject) and used as is.
- Otherwise processing removes the background automatically. The owner sees the cut-out next to the original in review.
- The chosen model must have a permissive licence. Candidates: BiRefNet (MIT; ONNX weights published, including a high-resolution lite variant) and InSPyReNet via `transparent-background` (MIT code; weight licence to confirm). Excluded: BRIA RMBG 1.4 and 2.0 (non-commercial licences) and `@imgly/background-removal` (AGPL-3.0, incompatible with the MIT codebase).
- A classical colour-key method for plain backgrounds is evaluated as a baseline and fallback.
- **Implemented (Gate 4, 2026-12-05; [ADR 0018](../decisions/0018-automatic-cutouts-python-worker.md)).** BiRefNet Dynamic, run as the owner's 3D masking pipeline runs it, makes the cut-out; BiRefNet lite is the second opinion. A pinned Python worker (`scripts/submissions/cutout/worker.py`) only runs the models. The checks and the owner's policy are the pure `src/domain/submissions/cutout.ts`, with thresholds in `rules-config.json` (`photos.cutout`):
  - *Checks* at 2,048 px: the mask touching the frame's edge (more than 0.5% of the border), a mirror image under lateral and oblique views (correlation 0.75 or more), the two models' masks overlapping less than 0.95, and the luminance of a ring 2–12 px outside the mask.
  - *Policy* (owner decision Q4): no signal → the cut-out as is; only disagreement, with a dark ring (40 of 255 or darker) → the rough edge, the union of both masks widened by 4 px; an edge, a reflection, nothing found, or disagreement on a light background → a new photo with a specific tip. The owner can still choose the cut-out as is, the rough edge, or a cut at the mirror line.
  - *Package mode:* `pnpm submissions:ingest` cuts out every photo with a background, writes a review sheet (original, as is, rough edge, reflection cut) to `.staging/submissions/<ID>/review.jpg`, re-measures each photo from its cut-out, and stops before writing anything when a cut-out needs a new photo, until the owner replaces it or chooses with `--cutout <view>=…`. IMG-CUTOUT reports the outcome. Planes are cached per photo, so a re-run does not run the models again.
- **Trim to the skull (decided 2026-12-06, Q8; built in Gate 5, [ADR 0019](../decisions/0019-checking-model-in-the-form-and-trimmed-cutouts.md)).** u2netp, the 4.6 MB checking model the form runs (section 4.3), outlines the skull itself and leaves out stands and reflections, but at 320 px it has no fine edge. Dynamic has the edge but keeps the extras. Processing would therefore cut both models' masks to within 16 px (at 2,048) of u2netp's outline at probability 0.1, then drop detached pieces that are less than 10% inside u2netp's outline at 0.5 (except the largest), and only then run the checks and the policy above. If the trim would remove more than 30% of the cut-out, u2netp has probably found the wrong object: nothing is trimmed and the owner decides. On the 28 benchmark pairs this removed no bone and no thin bone, and photos that need a new photo fell from 12 to 5 (section 17, 2026-12-06).

### 6.2 Gate 4 evidence spike

- **Ground truth.** The owner's 104 published cut-outs. The owner supplied 76 original background photos on 2026-12-02 (`agent_context/photo_quality_checks/original_background/`); about 30 of them pair with a cut-out drawn on the same canvas (masked pixel difference at most 10 grey levels, at least 2.5 times better than the next candidate), which gives a real benchmark. Composites on typical backgrounds with shadows remain supplementary, weaker evidence.
- **Measures.** Mask overlap (IoU), boundary accuracy at thin structures (zygomatic arches, nasal bones, bill tips, foramina and orbit openings), processing time on a GitHub Actions runner, and model download size.
- **Browser preview.** A live in-browser cut-out is adopted only if a candidate is at most about 50 MB and finishes within about 15 seconds on a mid-range phone. Otherwise the cut-out appears on the status page after processing. *Outcome (2026-12-06):* no publication-quality model is that small, so the published cut-out stays in processing. A small checking model, u2netp (4.6 MB, about 0.6 s per 320 px pass on one CPU thread), meets the limits for the checks instead (section 4.3, Q6).
- **Decision record.** Section 17 receives the results, the chosen method and its settings. The owner approves visual quality on a sample before the method is used for publication.
- **Started 2026-12-04.** The benchmark uses 28 pairs (29 originals met the pairing rule; two showed the same cut-out, and the closer one is kept), 18 of them aligned within 3 grey levels. Each method's probability map is scored at 2,048 px on the long edge against the cut-out's alpha. Following the owner's priorities (2026-12-04), the outline counts most: *outline F*, the share of boundary pixels within 2 px of the true outline, and *edge error*, the mean alpha difference within 6 px of it. Removed bone is the worst failure: *bone kept* and *thin kept* (bone that an opening of radius 8 px removes: arches, nasal bones, bill tips, rami). *Leak* is background kept, as a share of the skull's area, and *holes clear* the share of enclosed background (orbits, foramina) left transparent, which matters least because those areas are usually black like the canvas. The harness lives in ignored `.staging/cutout/` until a method is chosen. Results and the recommendation are in section 17 (2026-12-04 entries).
- **When a cut-out fails** (owner direction, 2026-12-04): try everything to avoid it, then either ask for a new photo with tips, or fall back to a rough cut-out that may keep background but never removes bone. The owner chose the per-case policy on 2026-12-05 (section 16, Q4; section 6.1).
- **Decided 2026-12-05.** The owner signed off on the sample quality (Q3) and had BiRefNet Dynamic downloaded and scored here (Q5). Dynamic keeps far more thin bone than BiRefNet general for an equal outline, so it makes the cut-outs, with lite as the second opinion (section 17, 2026-12-05 entry).

### 6.3 Derivatives and provenance

Ingest produces the existing transparent WebP master (≤ 3,200 px, quality 90, alpha 100, sRGB, metadata stripped), then fixed responsive variants (Gate 6). Each media asset records how its cut-out was made (`contributor`, `automatic` with `{method}@{version}`, `curator`) and its quality flag. Automatic methods are `birefnet-dynamic@2803060`, `birefnet-dynamic-rough@2803060` and `birefnet-dynamic-reflection-cut@2803060`.

## 7. Data-model changes (schema version 8)

Gate 1 implements these, with a migration of all 15 taxa and 18 specimens whose compiled output must stay identical except for the new fields. Sections 7.1–7.6 are implemented (2026-12-01, project status sections 0.44 and 0.45). The canonical contract is now [content data model](../content_data_model.md) sections 3, 5, 6 and 13, and [ADR 0017](../decisions/0017-per-record-canonical-sources.md).

### 7.1 One file per record (P1)

**Decision (P1, confirmed 2026-12-01):** replace `content/taxa/taxa.csv` and `content/specimens/specimens.csv` with one JSON file per record: `content/taxa/TAX-0001.json`, `content/specimens/SPEC-0001.json`. A generated, read-only `pnpm content:table` export produces spreadsheet views.

| Concern | Two CSVs | One JSON file per record |
| --- | --- | --- |
| Automated additions | Every ingest appends to the same two files; parallel ingests conflict | New files never conflict |
| Review of a new specimen | One 94-column line in a diff | A readable nested file |
| Class-specific measurements | Every row carries 27 status columns, padded with `not_applicable` | Only measurements that exist are written; the compiler derives the rest from the profile |
| Long text from contributors | Quoted multi-line cells, which ADR 0002 itself discourages | Plain strings |
| Takedown | Edit a shared row | Delete one file |
| Spreadsheet browsing | Native | Generated export |
| Migration cost | None | New loader and fixtures; the compiler's typed records are unchanged |

Implemented with these choices, recorded in ADR 0017: a file states only what is recorded and never an explicit default, so each record has one canonical form; recorded measurements sit in a `measurements` object as `{ value, status }`; a date's format states its precision; preparation methods decide when a duration is not applicable; and a unit test checks that every committed file matches the canonical serializer. The owner no longer edits these files by hand, which removes the main reason CSV was chosen. JSON rather than YAML keeps one strict format across all declarations and avoids YAML's implicit typing; with YAML 1.1 parsers, the country code `NO` can be read as `false`. This change supersedes the source-format part of [ADR 0002](../decisions/0002-csv-mdx-content-compilation.md) and needs a new ADR at Gate 1.

### 7.2 Community provenance and credit

- `record_source`: `collection` or `community`.
- `submission_id`: the `SUB-…` identifier, linking the public record to its private review history. Required for community records, unique, and validated as `SUB-` plus ten Crockford base-32 characters.
- `specimen_id_raw` becomes optional: it is the legacy spreadsheet label (ADR 0006), which form-entered specimens do not have.
- `contributor_credit`: the public credit name. `owner_credit`, `specimen_credit` and `media_credit` default from it.
- No email, IP or private note is ever written to a canonical file.

### 7.3 Identification

- **Specimen-level certainty.** Schema 7 kept `identification_qualifier` and `identification_confidence` on the taxon, because every taxon came from the owner's own identification. With several contributors per species, certainty belongs to each specimen. Schema 8 adds specimen fields `identification_confidence` (`high`, `medium`, `low`; omitted means `unassessed`, which the two genus-level legacy taxa used) and `identified_by` (`contributor`, `curator`), and removes the taxon-level confidence so there is one source of truth. The exhibit's confidence badge already reads the specimen. The provenance line "Identification: probable (contributor)" comes with the other community labels in Gate 7. The owner upgrades it after checking.
- **Family-level exhibit taxa (OD3).** Extend publishable `taxon_rank` with `family` and the qualifier `indet`. Genus fields become conditional: required unless the rank is family. Display: "Laridae, genus undetermined", with the English family name where available. Slug: `{family}-indet`, for example `laridae-indet`. The catalog tree attaches such a taxon directly under its family node. The no-JavaScript list, rank pages, search documents and cards follow the same rule, preserving tree/list parity. Rank names above genus are not italicized. Implemented 2026-12-01: the compiler enforces qualifier `indet`, no genus, a scientific name equal to the family and the `{family}-indet` slug; the specimen crosswalk reads `Laridae indet.`; catalog counts report family-level records apart from species. Compact surfaces that wrap the whole formatted name in italics (map popup and list, search suggestions, Home field, comparison) are a Gate 7 item.
- Genus-level records keep the existing `sp` behaviour (`larus-sp`).

### 7.4 Rights and contributor terms

- New rights value `contributor_licence_v1`: the contributor keeps copyright and grants Skull Collection a non-exclusive, worldwide, royalty-free licence to host, process (cut-out, resizing, colour normalization), display and compare the photos and data on the site. Removal on request is honoured on the website (P5).
- Collection specimens keep `all_rights_reserved`.
- Each submission records the terms version accepted. `RIGHTS.md` gains a contributions section. **Legal review:** the terms text and privacy notice should be read by the owner, and ideally a qualified adviser, before public launch. This plan is not legal advice.

### 7.5 Vocabulary additions

- `acquisition_source`: add `purchase` (P8). Community specimens are often bought; today they would become `other`.
- Media `quality`: `standard` or `non_standard` (OD2); only `non_standard` is written.
- Media `cutout_source`: `contributor`, `automatic`, `curator`, plus `cutout_method` (`method@version`) for automatic cut-outs. Media declarations move to schema version 4; the 104 existing assets are `curator`.
- Existing values keep their meaning; additions need no data migration.

### 7.6 Media declarations

Today the build computes bounds and hit paths from files in `public/media`. When media moves off Git (section 9.4), the ingest tool computes dimensions, bytes, SHA-256, subject bounds and hit paths and writes them into the declaration. A verify step compares them with the hosted bytes, as the 3D pipeline already does for models.

### 7.7 Re-identification and redirects

Refining "Laridae, genus undetermined" to *Larus* moves a specimen to another taxon, which changes its nested URL. Gate 9 records `previous_taxon_ids` on specimens. The build emits permanent redirects from every earlier nested URL to the current one, and an emptied taxon is archived with its slug reserved. [ADR 0005](../decisions/0005-species-and-specimen-url-model.md) now covers specimen-level redirects.

## 8. Review and publication workflow

### 8.1 Submission states

```text
draft (browser only)
  └─► received ──(email confirmed)──► processing ──► in_review ──► approved ──► ingesting ──► published
        │                               │  ▲             │   ▲                    │
        └─► expired (7 days)            │  └─ revised ◄──┤   └── changes_requested │
                                        └─► failed (retry)  ├─► rejected           └─► failed (retry)
                                                            └─► withdrawn (any time before published)
```

**Changes with Gate 5 (Q7, 2026-12-06).** The email is verified in the form before Submit, so `received` moves straight to `processing` (event `start_processing`) and `expired` goes. `src/domain/submissions/state.ts` has made this change since 2026-12-07.

One state-machine module defines the allowed transitions; route handlers and workflows call it. A disallowed transition is an error, not a silent overwrite. Every step is idempotent on the submission ID, so retries are safe.

### 8.2 The review workspace

A private repository, `skull-collection-intake`, holds one pull request per submission. It contains no personal data.

- **Title:** `SUB-7K3Q9XM2A4 · Vulpes vulpes · Sweden · Jane D. (community)`.
- **Labels:** class, `new-taxon`, `community` or `collection`, warning count, `threatened-species`.
- **Files:** `submissions/SUB-…/proposal.json` (the canonical record proposal, editable), preview images (cut-out on charcoal, original thumbnail, at most 1,600 px), and `report.md`.
- **Report:** blocking checks passed; each acknowledged warning with the contributor's note; GBIF match type, accepted name and IUCN status; for a new taxon, the proposed slug and names; duplicate-photo distances; each measurement against its reference range; the location as coordinates with an OpenStreetMap link and the precision; the calibration assumption drawn over the lateral preview; the completeness meter.

**The owner's actions are native GitHub actions:**

| Action | How | Result |
| --- | --- | --- |
| Approve | Merge the pull request | Ingest starts |
| Approve with edits | Edit `proposal.json` in the browser (for example a refined genus or a corrected slug), then merge | Ingest uses the edited proposal; the edit is recorded |
| Mark a photo non-standard | Add label `photo-nonstandard:{view}` | That media asset is published with the public note |
| Choose a flagged cut-out | Add label `cutout:{view}:{choice}` (`as-is`, `rough-edge` or `reflection-cut`, as the report offers) | Ingest publishes that variant; without a choice, ingest stops and says so |
| Request changes | Submit a "Request changes" review; text under a "To contributor" heading is relayed | Status page and email show the message; revision allowed |
| Reject | Close with a comment; text under "To contributor" is relayed | Status "Not accepted" with the reason; files enter deletion |

GitHub notifies the owner of each new pull request by email and in the GitHub mobile app. Review works from a phone.

### 8.3 Ingestion into the public repository

1. Merging in the review repository triggers the `ingest` workflow, in a concurrency group so only one ingest runs at a time.
2. The workflow checks out the public repository's `main` and runs the pure ingest function from the public code base.
3. **ID allocation** reads the highest `TAX-` and `SPEC-` IDs on `main` and on any open ingest branch, then takes the next ones. Within the concurrency group no two submissions can receive the same ID; IDs are never reused.
4. It writes taxon and specimen files, the taxonomy snapshot, the media declaration and the media (to Git before Gate 6, to the media host after), runs `pnpm validate:content` and `pnpm validate:media`, and opens a pull request titled `content: add SPEC-0042 (Vulpes vulpes, community)`.
5. Approvals that arrive within a short window are batched into one pull request, to limit CI runs and deployments. *Not built yet (2026-12-07): each approval opens its own pull request, which is enough for the beta's volume.*
6. The public repository's CI runs. Auto-merge, gated on the required checks, merges a green pull request with a merge commit. Vercel deploys `main`.
7. After the production deployment reports success, the submission is marked published and the contributor is notified with the URL. **As built (2026-12-07):** the public repository's `published.yml` runs on each push to `main` that touches specimens, waits for Vercel's production deployment of that commit, and calls the website's `/api/submissions/published` with its GitHub OIDC token. The website accepts only that workflow on `main`, and publishes only submissions whose specimen its own deployment contains, so the caller cannot publish anything that is not live. Waiting there costs nothing, because public repositories' Actions minutes are free; waiting in the private repository would have cost about 15 minutes a specimen. The daily maintenance run repeats the check in case a report is missed.
8. A failure at any step labels the submission `ingest-failed`, notifies the owner through GitHub, and leaves the contributor's status at "Approved — publishing". Nothing is half-published, because the public pull request is the only write to `main`.

Code that touches unreviewed data runs only in the private repository. The public repository's workflow logs are public, so they see approved content only.

### 8.4 Notifications

| Event | Contributor | Owner |
| --- | --- | --- |
| Received | Email with confirmation and status links | — |
| In review | Status page | GitHub notification |
| Changes requested | Email with the message | — |
| Published | Email with the specimen URL | Deployment visible in GitHub |
| Not accepted | Email with the reason | — |
| Processing or ingest failure | Status page: delayed | GitHub notification |
| Capacity warning or circuit breaker | — | Issue opened in the review repository |

The email channel is P3.

### 8.5 The owner's own specimens

The owner uses the same form. The intake compares the verified email with the curator address in its production configuration; on a match, the review pull request starts with the `collection` label and record source `collection`. The emailed code proves control of the inbox, and only the owner can merge, so this is a convenience default, not an authentication system. A browser that has verified an email remembers that verification, signed, so frequent contributors and the owner do not verify every time.

The 31 source specimens that Phase 6 deferred for lack of reviewed media are the natural first real batch for package mode (Gate 3) and the hosted beta (Gate 5).

## 9. Hosting, storage and cost

### 9.1 Services

| Need | Service | Plan | Over the limit |
| --- | --- | --- | --- |
| Form, API, status | Existing Vercel project | Hobby | Functions blocked for up to 30 days; the static site is unaffected |
| Transient uploads and private manifests | A dedicated private Vercel Blob store | Hobby | Blob blocked for 30 days; intake pauses, package mode still works |
| Review, processing, audit | Private GitHub repository + Actions | Free | Actions blocked until the next month; submissions wait, nothing is lost |
| Repository automation | Two GitHub Apps, each with minimal permissions: one lets the website start processing in the review repositories; one lets the review repository open pull requests on the public repository | Free | — |
| Bot protection | Cloudflare Turnstile | Free | — |
| Email | P3 | Free | Sending pauses; status pages still work |
| Media delivery (Gate 6) | A static-assets-only Worker, `skull-collection-media`, on the free Cloudflare account that serves the 3D models, plus the private archive repository `skull-collection-media` (ADR 0021) | Workers Free | 20,000 files per Worker version, about 470 specimens; publication stops at 19,000 and the next host is a new Worker |

### 9.2 Capacity and the circuit breaker

Estimated per submission (**unmeasured**, confirmed in Gate 5): ten to fifteen advanced Blob operations (photo uploads, manifest writes and one bundled archive of final candidates rather than one object per photo); under 60 MB of originals for minutes; about 10 MB of final candidates until publication; and about five minutes of private Actions time, dominated by cut-outs. *That time predates BiRefNet Dynamic:* on the owner's 4-core Mac Dynamic took 110–310 s a photo (section 17), and GitHub's private-repository runners have 2 vCPUs and 8 GB, so a six-photo submission may need 15–30 minutes (roughly 65–130 submissions a month). Gate 5 measures it before the circuit breaker's thresholds are set.

That suggests room for roughly 130–200 submissions per month on the Blob operation budget and about 300 on the Actions budget. Storage stays far below 1 GB-month only if candidates are deleted at publication, as section 10.2 requires. The circuit breaker closes intake automatically at a configurable share of any monthly budget (initially 70%) and opens an issue for the owner. **As built (2026-12-07):** the budgets and the threshold live in `content/submissions/capacity.json`; the daily Maintenance workflow compares the review repository's own billable Actions minutes this month, the store's size and this month's submissions (standing in for Blob operations until measured) against them, pauses intake through the website's pause switch and opens an issue. It resumes intake itself once usage is back under the thresholds, and never lifts a pause someone set by hand. Its Actions count covers only that repository, although every private repository shares the account's minutes. **Measured on the preview (2026-12-07):** BiRefNet Dynamic takes 182 s for one 3,200 px photo on GitHub's free 2-vCPU runner and lite 19 s, so preparing a submission with six photos that need cut-outs costs about 22 Actions minutes, the decision and the publication about 2 minutes each, and a submission of the contributor's own cut-outs about 5 minutes in all: roughly 75 fully cut-out submissions a month on 2,000 minutes before other private repositories' use. Each submission also takes about 30–35 advanced Blob operations (uploads, status writes, candidate uploads and the listings in `get`), about 60 a month on 2,000, which `submissions_per_month` (60) reflects. A manual kill switch (`SUBMISSIONS_OPEN=false`) pauses intake at once. Sustained demand beyond the free tiers is a cost decision for the owner, recorded as a review trigger in ADR 0016.

### 9.3 Environments

- **Local:** package mode; hosted mode against a local fake of storage and GitHub for tests.
- **Preview deployments:** a separate test Blob store and a separate test review repository. Preview never writes to production intake. Secrets are scoped per environment. Development (`vercel env pull`) uses the same store and repository as Preview ([setup record](specimen-submission-setup.md)).
- **Production:** intake opens only from `main`, behind the kill switch, first for the owner alone (private beta), then the public after verification (owner decision 2026-12-18).

### 9.4 Media delivery at scale (P6)

Three problems arrive with community growth:

1. Git media grows by about 1.4 MB per specimen. [ADR 0003](../decisions/0003-curated-web-media-in-git.md) sets a review trigger near 500 MB, about 350 specimens.
2. Thumbnails depend on Vercel image optimization, capped at 5,000 transformations a month on Hobby (section 2.2).
3. Photos committed to the public repository cannot be fully withdrawn on request.

**Decision (P6, confirmed 2026-12-01):** before public launch, ingest generates fixed responsive WebP variants (for example 320, 640, 960, 1,600 and 3,200 px). A custom `next/image` loader maps requests to them, so runtime transformations drop to zero. New specimen media is served from the existing free Cloudflare static-asset host, with byte verification and declared rollback paths, as for 3D models. A private media archive repository is the durable source for each deployment, and takedown removes files from both. The 104 existing photos migrate in the same gate. CSP `img-src` gains the media origin; the host sends CORS headers so `/compare` PNG export can still draw images onto a canvas. This supersedes ADR 0003 for specimen photographs and needs a new ADR.

## 10. Security, privacy and legal

### 10.1 Threats and controls

| Threat | Controls |
| --- | --- |
| Bots and spam | Turnstile on "Send code", token issue and submit; email verified by code before Submit (the code is derived from the signing key, the address and a nonce, expires after 10 minutes and needs no storage); at most a few codes per address and IP an hour; per-IP and per-email rate limits (Vercel firewall rate limiting if available on Hobby, otherwise a keyed counter in the intake store; verify in Gate 5); at most five open submissions per email; the global circuit breaker |
| Storage abuse | Upload tokens scoped to one submission path, allowed content types, maximum size and short validity; per-submission byte cap; unconfirmed submissions purged after seven days |
| Malicious files | Re-decode and re-encode with Sharp under a pixel limit; reject anything that is not a single-frame image; never serve uploaded originals publicly |
| Injection into review | Markdown/HTML escaping and mention neutralization in reports; proposals are JSON validated by schema |
| Forged state changes | Only the state-machine module changes state; status tokens are HMAC-signed with a versioned key; GitHub webhooks and dispatches are verified |
| Secret leakage | Secrets only in Vercel and private repository settings, and the signing key only in the private store; two least-privilege GitHub Apps, so a leaked key reaches only one side; no long-lived Blob token anywhere; a documented rotation procedure ([setup record](specimen-submission-setup.md)) |
| Copied photos | Hash comparison against published photos; consent attestation; human review; takedown process |
| Illegal or unethical specimens | Human remains refused; legal-possession attestation; threatened-species flags; owner review |
| Personal data exposure | Section 10.2 |

### 10.2 Personal data and retention

The owner is in Denmark, so the GDPR applies to contributor contact data.

| Data | Purpose | Kept until |
| --- | --- | --- |
| Email | Confirmation, review messages, takedown contact | 12 months after publication or rejection, or earlier on request (P4) |
| Private note to curator | Review | Decision + 30 days |
| Rate-limit keys | Abuse prevention | Keyed by HMAC or random challenge. Daily sweep after three hours for counters and after closure or abandonment for submission slots |
| Full-resolution originals | Processing | Deleted as soon as final candidates exist |
| Final candidate archive | Ingest and revision | Deleted at publication, or 7 days after rejection or withdrawal |
| Manifest without contact data | Status page and audit | Same as the email row |
| Review pull requests | Provenance and audit (public credit and preview, no contact block) | Indefinitely |

A scheduled retention workflow enforces these periods. **As built (2026-12-07):** the daily Maintenance workflow calls the website's `applyRetention` (`src/server/submissions/workflow.ts`), which decides everything from one listing of the store:

- photos uploaded for a submission or revision that was never finished go after two days;
- originals go as soon as processing has stored the candidates;
- candidates go at publication, and seven days after rejection or withdrawal;
- a withdrawn submission's details go after seven days, as its status page says;
- the private note goes 30 days after the decision;
- the payloads with contact data, and then the status itself, go 12 months after the decision.

The review pull request keeps previews of at most 1,600 px (section 8.2), which can be linked to a credit. The status page and the withdrawal question promise only the deletion of the full-size photos and contact details. After 90 days without a revision, daily Maintenance closes the request and applies withdrawal retention (owner decision 2026-12-18).

`/privacy` is updated before launch to name the processors (Vercel, GitHub, Cloudflare Turnstile, the email provider), the browser's direct queries to GBIF, iNaturalist and the map tiles, the lawful basis, retention, and how to request access or erasure. Analytics remains page views only, with query strings and fragments removed.

### 10.3 Route isolation and CSP

`/contribute/submit` and `/contribute/status` get their own CSP, entered by native navigation. Additions are limited to these routes:

- `connect-src`: the GBIF and iNaturalist APIs, the Blob upload endpoint (exact host verified in Gate 5), Turnstile, and OpenFreeMap tiles for the map picker;
- `img-src`: iNaturalist photo hosts and `blob:` previews;
- `script-src` and `frame-src`: Turnstile;
- `worker-src`: `'self' blob:` for the photo-analysis worker and MapLibre.

Every other page keeps its current policy. The intake API accepts only same-origin requests and JSON with a strict schema.

**Implemented for `/contribute/submit` (Gate 3).** `connect-src` adds the iNaturalist and GBIF APIs and OpenFreeMap; `img-src` adds `inaturalist-open-data.s3.amazonaws.com` and `static.inaturalist.org`; `worker-src 'self' blob:`. **Gate 5 (2026-12-07):** `script-src` and `frame-src` add `https://challenges.cloudflare.com`, and `connect-src` adds `https://vercel.com`, the Blob API host that presigned uploads use (read from `@vercel/blob` 2.9.0). `/contribute/status` needs no additions, because it calls only its own API. A release test checks that no other route gains these origins.

### 10.4 Acceptance policy (public, on `/contribute`)

Accepted: mammal and bird skulls that the contributor legally holds and photographed (or has permission to use). Not accepted: human remains; specimens the contributor cannot lawfully possess; photos taken from the internet; living or freshly killed animals; anything obtained by harming an animal for this purpose. Hunting and roadkill remain acceptable sources, as in the collection. The owner may decline any submission without giving more than a short reason.

### 10.5 Security review of the whole intake (2026-12-09)

The agent reviewed every route handler, the tokens, the store, the workflow API and its GitHub token check, the review repositories' workflows, the review report, processing and ingest against section 10.1, and the Vercel and GitHub settings in the [setup record](specimen-submission-setup.md).

**Found and fixed:**

| Finding | Fix |
| --- | --- |
| The IUCN category and the whole GBIF match came from the contributor's browser, so they could be forged or stale, and a taxon already in the collection was never checked at all. P7 and every new taxon depended on them | Processing, publication and community package ingest ask GBIF themselves (`src/server/submissions/gbifCheck.ts`). GBIF's answer replaces a differing browser match, and its category is stored as `review.iucn_category`, from which ingest generalizes (P7, section 16) |
| A presigned upload link can be reused while it is valid, so a photo could be replaced after the browser checked it | Processing compares each photo's SHA-256 and byte size with the checked payload and refuses a changed photo |
| The email syntax allowed display names and lists (`jane<eve@example.org>`), which the mailer reads as another recipient | `isEmailAddress` accepts one plain mailbox only; CONTACT-EMAIL (revision 2) uses it |
| A real Turnstile answer without an action passed, and production would have run with Cloudflare's always-passing test keys | The action must match; production with test keys reports intake closed |
| Links in emails took their origin from request headers | Production uses the configured site address |
| The dispatch app's private key was readable by every preview deployment, including Dependabot's branches, and it can write to both review repositories | The Preview copy is limited to `agent/specimen-submission-system` (setup record) |

**Checked and sound:** HMAC-signed, purpose-bound tokens with strict claims and expiry, and a constant-time code comparison; the status token in the link's fragment only; same-origin JSON with a 1 MB limit and `no-store`; upload tokens bound to the checked payload's hash, with sizes and types checked again at finishing; Sharp re-decoding under a pixel limit, the single-frame rule, originals never served; GitHub's OIDC token checked for signature, issuer, audience, repository, branch and workflow file, with no shared secret; workflows given no contact data and limited write paths; Markdown, HTML and mention escaping in reports and titles; workflow inputs passed as environment variables and IDs checked by pattern; the test repository never pushes; secrets only in Vercel and GitHub, with no Blob token anywhere.

**Historical beta risks**, reassessed below for Gate 8.

- **Code guessing.** A code challenge accepts guesses for its 10 minutes, and the firewall allows 30 requests a minute per IP, so one address has about a 0.03% chance per code. A large botnet could do better. A guessed code lets someone submit under another person's address, which that person then hears about by email; it opens no existing submission, and the curator reviews everything. If verified addresses ever grant more, count attempts per challenge or require Turnstile on Confirm.
- **Exhausting the free Blob quota.** A valid upload link can be reused for an hour, and a status link can be polled within the rate limit. On Hobby that pauses the store rather than charging, so intake stops until the month ends while the public site is unaffected; the daily capacity check reports it.
- **Per-email limits** (a few codes an hour, at most five open submissions) are not built. Turnstile, the rate limit and review cover the beta.
- **Changes requested without an answer** keep the contact address until the contributor revises or withdraws (section 10.2).

**Launch review (2026-12-18).** Conditional writes cap each challenge at five attempts including success and three challenges per normalized address per UTC hour. Five reservation slots bound new submissions per address including unfinished uploads. Revisions reuse the submission. Aliases and distributed abuse can still exhaust shared resources. Presigns expire after ten minutes and pause blocks fresh authorizations and finishes. A previously signed URL can still be reused during that interval. Keep the 30/minute IP rule, human review and daily circuit breaker. Check provider usage directly because counts miss failed attempts, repeated writes and reads. Section 10.2 resolves stale revision requests.

## 11. Public presentation of community specimens

- **Specimen page:** a provenance line, "Community specimen · contributed by Jane D.", with an ⓘ: "Measurements and provenance are as reported by the contributor and reviewed for plausibility. The curator has not examined the physical specimen." Identification shows its certainty and who identified it.
- **Cards (owner amendment, 2026-12-17):** a people icon below the ID or skull count, with an accessible label. A grouped card marks inclusion and its chooser marks individual contributions.
- **Filters:** "Source: Curator / Community" in the shared `CatalogFilters` panel, URL-backed like the other filters (`source=`), on `/species`, `/map` and `/3d`.
- **Photos marked non-standard:** a short note under the gallery stage, with an ⓘ linking to the photo guide.
- **Report a problem:** a link on community specimen pages to the contact address, with the specimen ID prefilled in the subject line.
- **Home and statistics:** the default totals combine both sources. A selector scopes all six figures to Curator or Community. Home's field remains curated; community specimens appear there only if the owner selects them.
- Comparison, map and search treat community specimens like any other, with their approximate values marked as today.

Gate 7 adds the copy to `docs/design_system.md` and `docs/project_overview.md`.

## 12. Module map

```text
src/domain/submissions/          pure, framework-free; used by browser, server and scripts
  schema.ts                      versioned submission payload and reviewable proposal (Zod)
  fields.ts                      field registry: tiers, profile applicability, guidance keys, completeness
  rules/                         rule registry, severities, messages, evaluation, tests
  identification.ts              taxon choice → collection taxon or new taxon; profile
  plausibility.ts                reference ranges and their evaluation
  photo-fingerprint.ts           duplicate-photo fingerprints on pixel buffers
  state.ts                       state machine
  ids.ts, tokens.ts              submission and stable IDs, slugs; signed status tokens
  package.ts                     package-mode ZIP reading and writing
  ingest.ts                      proposal → canonical records, IDs, slugs, statuses
  photo-metrics.ts               pure image statistics on pixel buffers (Gate 3)
src/domain/vocabulary/           shared criteria, answer labels and country codes
src/features/submission/         form island: steps, taxon picker, photo slots, worker, map picker
src/app/contribute/              landing, submit, status, guides, terms
src/app/api/submissions/         route handlers (Gate 5)
src/server/submissions/          server-only adapters: Blob, Turnstile, GitHub, email, tokens
scripts/submissions/             ingest CLI (Gate 2); prepare (checks, cut-outs, previews), retention, capacity
content/submissions/             rules-config.json (reviewed thresholds)
content/legal/                   contributor terms (versioned)
skull-collection-intake (private) .github/workflows/{prepare,ingest,retention,capacity}.yml
                                 submissions/SUB-…/ (proposal, previews, report)
```

Processing code lives in the public repository under the MIT licence. Private workflows check it out at a pinned commit, so the code is open and the data stays private.

## 13. Implementation gates

Each gate ends with verified evidence and a local commit, following AGENTS.md §8. Gates are sequential unless noted.

### Gate 0 — Approval and decisions

**Complete 2026-12-01** (project status sections 0.43 and 0.47).

- Owner approves this plan and answers P1–P12 (section 16). **Done 2026-12-01:** approved as written, with every recommendation.
- Read the current monthly image-transformation count from the Vercel usage dashboard (section 2.2). **Done 2026-12-01:** 396 of 5,000 in the last 30 days, peak about 100 a day.
- ADR 0016 becomes Accepted, or is revised. **Done 2026-12-01:** Accepted unchanged.

### Gate 1 — Data-contract foundation (schema version 8)

**Complete 2026-12-01** (project status sections 0.44–0.46).

- **Done 2026-12-01:** per-record canonical files, loader, `content:table` export, fixtures.
- **Done 2026-12-01:** `record_source`, `submission_id`, `contributor_credit`, specimen-level identification, family-level taxa with tree/list/search parity, rights value, vocabulary additions, media quality and cut-out provenance.
- **Done 2026-12-01:** migration of 15 taxa and 18 specimens. **Acceptance:** the compiled collection, search documents and map records are identical to v1.2.0 except for the new fields; every existing route, redirect and test passes.
- **Done 2026-12-01:** taxonomy adapter moved to GBIF `/v2/species/match`, keeping the snapshot format versioned (snapshot schema version 2, with IUCN category and synonym accepted usage).
- Documentation: content data model, architecture, an ADR superseding ADR 0002's source format. **Done 2026-12-01** for the parts above ([ADR 0017](../decisions/0017-per-record-canonical-sources.md)).

### Gate 2 — Submission domain

**Complete 2026-12-01** (project status section 0.48).

- **Done:** schema, field registry, rule registry with tests, thresholds file, state machine, ID and token helpers.
- **Done:** vocabulary module; `RecordGuides` renders from it, unchanged for visitors (identical rendered HTML).
- **Done:** generated reference ranges and published-photo fingerprints.
- **Done:** pure ingest function with golden tests: proposal → canonical files, including new-taxon, genus, family, mammal and bird cases. A round-trip test re-creates all 18 published specimens from form answers.
- **Done:** `pnpm submissions:ingest <package.zip>`, with rollback when validation fails.
- **Moved:** the pixel-statistics photo rules (sharpness, exposure, background, framing, colour cast) and the point-outside-country warning move to Gate 3 with their calibration and border data. Generalizing threatened-species coordinates (P7) moves to Gate 5, when community submissions can first arrive; until then ingest refuses such a record rather than publish a fine point.

### Gate 3 — The form, in package mode

**Complete 2026-12-04** (project status sections 0.49–0.52). Done: owner decisions Q1 and Q2; photo-quality calibration; `/contribute/submit` with every step, drafts, batch "start from this one", the taxon picker, the map picker, photo checks in a worker, Review and package download; its CSP; the point-outside-country warning (LOC-OUTSIDE, section 5.6); the owner's feedback on the first real entry; Playwright journeys.

**Accepted by the owner on 2026-12-04** on the evaluation of one real specimen instead of three: a harbour porpoise (`SUB-0B4EFACJX6`, six cut-outs, fourteen measurements) whose dry-run ingest produced valid canonical files, a new taxon and six WebP masters. The bird and family-level cases are covered by a Playwright journey that broadens a razorbill to Alcidae and ingests the package in a dry run. As the owner asked, the porpoise package itself is ingested at the start of Gate 4.

- `/contribute/submit` with all eight steps, drafts, batch "start from this one", the taxon picker (local + iNaturalist + GBIF), the map picker, photo checks in a worker, and the Review step. Package download instead of Submit.
- Spikes recorded in section 17: upload codec and size targets; iNaturalist usage terms and rate limits; threshold calibration on the 104 photographs.
- **Acceptance:** the owner enters at least three real specimens (one mammal, one bird, one genus- or family-level) and ingests them locally into valid canonical files. Playwright journeys cover keyboard-only completion, a 375 px phone, draft restore, every blocking rule, warning acknowledgement and axe checks.

### Gate 4 — Cut-outs and photo processing

**Complete; accepted by the owner on 2026-12-06.** The owner's porpoise package is ingested (`SPEC-0019`). The spike scored the classical baseline and five learned models (sections 6.2 and 17); the owner signed off on the sample quality and chose the failure policy (section 16, Q3–Q5). BiRefNet Dynamic, with lite as the second opinion, now cuts out photos in package-mode ingest (section 6.1, [ADR 0018](../decisions/0018-automatic-cutouts-python-worker.md)). The photo-consistency signal became MEAS-PHOTO (section 5.3). Every work item below is done.

- ~~Section 6.2 spike, choice and owner sign-off on sample quality.~~ Done 2026-12-05.
- Processing in ingest (done 2026-12-05) and in the future private workflow (Gate 5 reuses the worker and `cutout.ts`). No browser preview: no model is near 50 MB.
- ~~Photo-consistency signal (section 5.3, item 4) evaluated.~~ Done 2026-12-06: adopted as the warning MEAS-PHOTO.

### Gate 5 — Hosted intake, private beta (complete 2026-12-11)

- ~~Services, accounts and secrets.~~ **Done 2026-12-07** ([setup record](specimen-submission-setup.md)). The owner authorized the agent to do the setup. The owner pasted the secrets the agent may not type and created the project mailbox. In place:
  - two private Blob stores in Frankfurt: production, and preview with development;
  - two private review repositories: production and test (section 9.3);
  - two GitHub Apps with separate permissions: one dispatches into the review repositories, one opens pull requests on the public repository, so a leaked key reaches only one side;
  - the Turnstile widget;
  - the Gmail mailbox;
  - every environment variable and repository secret.

  The website generates its own signing key and keeps it in each store, so the owner had none to make. The workflows authenticate to the website with GitHub's short-lived OIDC tokens, so no Blob key exists outside Vercel. Auto-merge and the `main` ruleset followed the publisher workflow.
- Route handlers, upload tokens, server re-validation, email verification by code in the form (Q7), status page, revisions, withdrawal. **Server side built 2026-12-07** (architecture section 4): codes, verified-email tokens, start with re-validation, presigned uploads, finish with upload checks, receipt email, dispatch and the status endpoint. **The form's hosted mode and `/contribute/status` built the same day** (design system, "Hosted mode"). **Revisions and withdrawal built the same day** (section 4.7). **On a Vercel preview the same day:** presigned uploads to the private store, the status page and the dispatch to the test repository all work (project status section 0.61). The private workflows come next.
- **Done 2026-12-06 ([ADR 0019](../decisions/0019-checking-model-in-the-form-and-trimmed-cutouts.md)):** the browser checking model in the form's photo worker (Q6): u2netp, its runtime (`onnxruntime-web`), the route's CSP, the photo rules on its outline, and the cut-out preview. Package-mode processing trims the cut-out to u2netp's skull (Q8) and records it in the cut-out method; the hosted `prepare` workflow reuses it.
- Private `prepare`, `ingest`, `retention` and `capacity` workflows; public auto-merge and required checks. **Built 2026-12-07; first runs on the preview next** (architecture section 4, "Review repository workflows"):
  - The workflows are canonical in `scripts/submissions/intake-repository/` and installed into a review repository with `pnpm submissions:sync-intake`. They run the website's own code through `pnpm submissions:intake`.
  - `prepare` shares photo verification and cut-outs with package-mode ingest (`scripts/lib/submission-processing.ts`).
  - Review decisions come from GitHub's own actions (section 8.2).
  - `ingest` opens a self-merging pull request on the public repository. The test repository runs it without pushing.
  - Retention and the capacity check are one daily Maintenance workflow, which also re-runs missed processing.
  - The public `published.yml` reports publication (section 8.3, step 7).

  Auto-merge and the `main` ruleset are on (setup record, step 9).
- **Rate limit (2026-12-07):** Vercel's WAF rate limiting is on Hobby with one rule, now 30 requests a minute per IP to the contributor-facing endpoints (setup record). A per-email limit beyond Turnstile and the code check is not built.
- Circuit breaker and kill switch; separate preview environment.
- ~~Security review of the whole intake against section 10.~~ **Done 2026-12-09** (section 10.5): six findings fixed, four risks accepted for the beta.
- ~~P7, threatened species.~~ **Done 2026-12-09:** ingest publishes a threatened species' community point at the centre of a grid cell about 11 km across, with a radius of at least 10 km and the new field `coordinate_generalization` (content data model sections 3 and 14); the specimen page and map say "Generalized to about 10 km to protect the species". The Red List category is GBIF's answer to the server, never the browser's.
- **Acceptance (amended 2026-12-07, Q9):**
  - The agent runs every path end to end on the preview against the test repository: submit, changes requested, revise, reject, approve and publish (without pushing).
  - The capacity measurements replace the estimates in section 9.2.
  - The owner then submits **one** specimen on production with intake restricted to the owner, to check what only production has: Gmail, Cloudflare's real bot check, the production repository and a real publication. The steps are in the [setup record](specimen-submission-setup.md), "Production check".

  The first version asked the owner for at least three production submissions, one revised and one rejected; Q9 lowered it to at most two, and the owner then chose one (2026-12-09).
- **Production check, first finding (2026-12-11):** the owner's submission `SUB-F1X82VM1RW` reached its publication pull request, whose CI failed: 13 unit-test files and 7 browser tests were written against the collection as it stood, so any new specimen broke them. The preview could not show this, because the test repository never pushes. Every test now runs on a frozen reference collection of the 19 specimens: unit tests through the loaders, browser tests against a build of it. CI still builds the live collection (architecture section 17), so a publication needs no test edits.
- ~~The owner's production check.~~ **Done 2026-12-11:** `SUB-F1X82VM1RW` went through the real bot check, the Gmail code, the production review repository and publication as `SPEC-0020`; the website then reported it published. Intake stays restricted to the owner until Gate 8.

### Gate 6 — Media delivery at scale (P6, complete 2026-12-17)

- Responsive variants, custom loader, media host, private archive, migration of the 104 existing photos, verification, rollback paths. New ADR.
- **Acceptance:** zero runtime image transformations in production; visual parity of cards, galleries, Home, comparison and its PNG export; Lighthouse budgets unchanged.
- **Built 2026-12-16 ([ADR 0021](../decisions/0021-specimen-photos-on-a-free-static-host.md), architecture section 12.0), at the owner's request:**
  - Each photo is published as its master plus WebP variants 320, 480, 640, 800, 1,024 and 1,600 px wide (quality 85, alpha 100), in an immutable folder named after the master's SHA-256 and the variant settings, on a new static-assets-only Worker, `skull-collection-media`, on the owner's free Cloudflare account. The 3D host stays separate, so each keeps its own 20,000-file budget.
  - `content/media-files/{SPEC-ID}.json` records what was published; the build reads it instead of image files.
  - A custom `next/image` loader asks only for widths that exist. The site's own images get build-time variants under `/_img/`, so they need no transformations either.
  - The private archive repository `Rasmus-allesoee/skull-collection-media` holds exactly what the host serves. `pnpm media:publish` pushes it, deploys the host and verifies every file before a page can refer to it. The review repository's publish workflow does the same before it opens the public pull request; the test repository runs it as a dry run.
  - All 116 photos of the 20 published specimens were migrated and verified on the host the same day: 580 files, 42 MB.
  - **Format (decided by the agent, evidence in ADR 0021):** WebP only. Vercel also served AVIF at about half the bytes to browsers that accept it, but a static host cannot choose a format per request, and both formats would halve the specimens one host holds. Variant bytes match Vercel's own WebP at the same width and quality (27.0 KB against 26.5 KB for the raccoon dog's lateral photo at 640 px).
- **Measured 2026-12-17** (project status, Gate 6): the plan's mobile budget for above-the-fold images (≤ 250 KB) holds on Home and the Species catalog. On desktop the catalog loads 303 → 493 KiB of images and Home 338 → 448 KiB, the WebP-against-AVIF cost the ADR accepted. A lab run under Lighthouse's mobile throttling kept LCP and CLS at production's level. It also caught the specimen page downloading its lateral master twice, once with CORS for the scale comparison; that request no longer uses CORS. The specimen gallery's full master, which already put mobile LCP over 5 s before Gate 6, is a separate follow-up.

### Gate 7 — Public presentation, guides and terms

- Community labels, filter, provenance ⓘ, non-standard photo note, report link.
- The specimen identification line ("Identification: probable (contributor)") from section 7.3.
- Roman type for family-level names on the compact surfaces that italicize the whole formatted name today: map popup and result list, search suggestions, Home field and comparison. Use `ScientificNameText` with `scientificIdentificationParts`.
- `/contribute` landing, photo guide and data guide (owner-requested ImageGen examples based on SPEC-0003), contributor terms, privacy notice, `RIGHTS.md`, header navigation.
- Design-system and project-overview updates.

Implementation on `agent/gate7-public-presentation` uses static fragment navigation for the guides and native navigation to the form. The reference images are technique illustrations, separate from specimen photography. The acceptance ID remains `contributor-terms-v1` and the rights field is `contributor_licence_v1`. Before launch the owner should check the proposed legal bases, processor transfers and retention, including email copies. Public sending remains closed to visitors.

### Gate 8 — Launch

- Owner approved direct public sending and the minor release on 2026-12-18 after automated and operational checks. No invitation stage. [Operating procedures](specimen-submission-operations.md) cover pause, takedown, erasure, secret rotation, failed ingest and capacity.
- Release checks as for earlier versions; a minor version release when the owner asks.

### Gate 9 — Corrections and re-identification

- "Suggest a correction" on specimen pages (same form, prefilled, producing a change proposal); owner corrections through the same path.
- Re-identification with previous-taxon redirects (section 7.7); ADR 0005 amendment.

**Implemented on `codex/gate9-corrections` (2026-12-18).** A correction targets the selected physical specimen, including on the default exhibit. It prefills public facts, asks for a reason and shows a before/after comparison. The owner and visitors use the same draft, email, review, revision, withdrawal and publication paths. Photo, ownership, credit and removal requests go through Report a problem. The owner selected factual corrections only.

The server checks the original specimen version again at ingest. A changed target needs a new review. A local label collision requires an explicit `review.replacement_label` in the private proposal. A change of measurement class requires separate calibration review. Unchanged coordinates retain their recorded precision. Never expose a more precise point for a generalized record.

The publication keeps the original ID, rights, source and credits. Old exact links follow that skull. An emptied taxon redirects to the sole current taxon, or lists the moved records if there are multiple destinations. See ADR 0005. Install the updated private publisher with `pnpm submissions:sync-intake --target production` at rollout. Never run a correction through an older publisher.

## 14. Verification

- **Unit:** every rule (pass, block, warn and edge cases), plausibility, state transitions, ingest golden files, slug and ID allocation, token signing, Markdown escaping, schema round-trips.
- **Component:** each form step, error summary, acknowledgement, photo slot states, taxon picker groups, draft restore.
- **Browser (Playwright):** full submissions in package mode and against a local fake intake; mobile and keyboard paths; axe on every step; no-JavaScript message; CSP isolation (no new origins on other routes); upload retry.
- **Fixtures:** invalid canonical records for every new field and the family-rank rules, in the existing `test:fixtures` pattern.
- **Data regression:** compiled-output equivalence for the migration (Gate 1).
- **Workflow tests:** prepare and ingest run against a test review repository and test Blob store with synthetic submissions, including concurrent approvals (ID allocation) and failure injection.
- **Security:** dependency audit, header and CSP checks, token tampering, oversized and malformed uploads, rate-limit behaviour.
- **Manual:** the owner's real batches in Gates 3 and 5; phones on cellular networks; screen-reader spot checks.

## 15. Risks and mitigations

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Free-tier block (Blob or Actions) for up to 30 days | Medium as volume grows | Circuit breaker below limits; originals deleted in minutes; package-mode fallback; cost decision documented |
| Image transformation cap stops thumbnails | Medium, pre-existing | Gate 6 before public launch. Measured in Gate 0: 396 of 5,000 a month (about 8%) |
| Cut-out quality too low for some photos | Medium | Spike with ground truth; contributor cut-outs accepted; owner review; retake requests |
| Review backlog | Depends on popularity | One-click review; batching; clear "what we accept"; intake pause; trusted-contributor option later |
| Thresholds wrong or too strict | Medium | Calibrated on real photos; warnings not blocks; thresholds in a reviewed config |
| Email deliverability without a domain | Medium | Status links work without email; P3 alternatives |
| External API change (GBIF v1 deprecation, iNaturalist terms) | Medium | Adapter boundary; local taxa still searchable; "I can't find it" path; processing re-verifies |
| Legal issues (protected species, copied photos, GDPR) | Low–medium | Attestations, review, takedown runbook, retention, privacy notice; legal reading of the terms |
| Migration regressions (per-record files, family rank) | Medium | Output-equivalence gate; fixtures; full route tests |
| Concurrent ingests allocate the same ID | Low | Concurrency group plus a check against open branches; CI fails on duplicates |
| Leaking unreviewed data through public CI logs | Low | Unreviewed data handled only in private workflows |
| Scope size for a solo maintainer | High | Gates deliver value independently: Gate 3 already removes CSV editing |

## 16. Owner proposals (confirmed 2026-12-01)

The owner approved the plan as written on 2026-12-01, which confirms the recommendation in every row below. A later change to any of them is recorded in the change log.

| ID | Proposal | Confirmed decision | Needed by |
| --- | --- | --- | --- |
| P1 | One JSON file per taxon and specimen, with a generated spreadsheet export | Yes (section 7.1) | Gate 1 |
| P2 | Zero-cost constraint applies to this feature | Yes; sustained growth beyond free tiers comes back as a cost decision | Gate 0 |
| P3 | Email channel | A dedicated free mailbox for the project, sending over SMTP, plus status links. Alternatives kept for later: buy a domain (about €10–15 a year) for better deliverability and a professional sender, or status links only, no email | Gate 5 |
| P4 | Email confirmation before review; contact data kept 12 months after the decision | Yes | Gate 5 |
| P5 | Contributor terms: contributor keeps copyright and grants a non-exclusive display licence; website removal on request; pseudonyms allowed | Yes. An optional Creative Commons choice can come with a future dataset licence | Gate 7 |
| P6 | New specimen media off Git on the Cloudflare host, plus pre-generated variants, before public launch | Yes (section 9.4) | Gate 6 |
| P7 | Threatened species: community coordinates published at 10 km precision, labelled "generalized to protect the species" | Yes. This amends the location policy, which today forbids silent downgrades; here the generalization is explicit and visible | Gate 5 |
| P8 | Add `purchase` to acquisition sources | Yes | Gate 1 |
| P9 | Public wording "Community specimen" and the non-standard photo note | Yes (section 11) | Gate 7 |
| P10 | Specimen-level identification certainty and identifier | Yes (section 7.3) | Gate 1 |
| P11 | Family-level display "Laridae, genus undetermined" and slug `laridae-indet` | Yes | Gate 1 |
| P12 | Plausibility only warns; blocks only impossible values | Yes (section 5.3) | Gate 2 |

### Raised during implementation (decided 2026-12-02)

| ID | Question | Decision |
| --- | --- | --- |
| Q1 | The form let a Poor or Fragmentary skull skip skull length, but every published lateral photo needs a comparison calibration against skull length. How should such a skull be published? | **Measure what remains.** The owner chose to record the greatest length of what remains as skull length: the comparison stays true to scale, and visitors see from the photo and the condition that the skull is incomplete. The "can't be measured" escape and its rule MEAS-ESCAPE are removed. Reference ranges leave out Poor and Fragmentary skulls, MEAS-RANGE warns them only above the range, and a new tip (MEAS-REMAINING) asks for a condition description that says what is missing. The recommendation (publish without lateral calibration) was not needed |
| Q2 | Should the form snap a contributor's map pin to the chosen precision, so the public point never reveals more than the contributor chose? | **No snapping.** The owner chose to publish the pin where the person placed it, as iNaturalist does: there is a reason they chose that spot. The precision chip stays the uncertainty radius. The form says the pin is public as placed and suggests a less specific spot when privacy matters. Threatened-species generalization (P7) is unchanged |

### Raised in Gate 4 (decided 2026-12-05)

| ID | Question | Decision |
| --- | --- | --- |
| Q3 | Is the quality of BiRefNet general's cut-outs, in sample sheets of all 76 of the owner's unedited photos, good enough for the site? | **Yes**, apart from the reflections and stands the failure checks are for |
| Q4 | When an automatic cut-out is flagged, refuse the photo, always use a rough cut-out, or decide per case? | **Per case, as recommended** (section 6.1): an uncertain outline on a dark background gets the rough edge automatically; extra objects in the cut-out, or an uncertain outline on a light background, ask for a new photo with a specific tip, and the owner can still accept a cut-out. Nothing flagged is published without the owner seeing it |
| Q5 | How should BiRefNet Dynamic, the owner's model for 3D masking, join the benchmark? | **Download it here.** Its pinned weights and a PyTorch environment were downloaded to ignored `.staging/` (section 17) |

### Raised for Gate 5 (2026-12-06)

The owner's feedback on 2026-12-06: photo problems surfaced only after submission, so a contributor might not act on them days later. Contributors should be able to fix every problem while filling in the form, submit, and have nothing more to do.

| ID | Question | Decision |
| --- | --- | --- |
| Q6 | How should contributors learn about photo problems before they submit? Running Dynamic when a photo is added takes about 3–5 minutes a photo on GitHub's free 2-vCPU runners, stores photos before the person decides to submit, and spends the Actions budget on abandoned drafts | **A checking model in the browser** (decided 2026-12-06, as recommended). A small model finds the skull's outline in the form's photo worker, so every photo rule runs before Submit and photos stay on the device. The published cut-out stays in processing. The owner approved downloading u2netp (4.6 MB, Apache-2.0) for the benchmark (section 17) |
| Q7 | The plan made contributors click a confirmation link after submitting, and an unconfirmed submission expired after seven days. Confirm inside the form instead? | **A code in the form** (decided 2026-12-06, as recommended). P4's confirmation before review stands; it moves before Submit, so Submit is final (sections 4.3 and 4.7) |
| Q8 | Trim the automatic cut-out to the checking model's skull, so stands and reflections are removed without a new photo (section 6.1)? | **Yes, trim** (2026-12-06). The owner left the choice to the agent and asked for as much automation as possible. The trim is adopted because it lost no bone or thin bone on any benchmark photo and cut the photos that need a new one from 12 to 5. The owner also approved adding `onnxruntime-web` (MIT) to run the checking model in the browser |

### Raised in Gate 5 (decided 2026-12-07)

| ID | Question | Decision |
| --- | --- | --- |
| Q9 | Gate 5's acceptance asked the owner to submit at least three specimens on production, one revised and one rejected. | **The agent tests instead, the owner once.** The owner prefers the agent to test every path, because the agent can fix what it finds, so the agent runs each path on the preview against the test repository. On 2026-12-07 the owner allowed at most two production submissions; on 2026-12-09 they settled on **one**, because a single real submission covers everything only production has (Gmail, the real bot check, the production repository and a real publication), and the preview already covered reject, changes requested, revision and withdrawal (Gate 5 acceptance) |

## 17. Unmeasured assumptions and evidence log

Assumptions to replace with measurements:

- Upload size per photo after browser normalization; codec choice (Gate 3).
- Photo-rule thresholds and false-warning rates: measured for cut-outs (Gate 3, below); for photos with a background they wait for Gate 4's cut-out mask.
- Cut-out quality, time and model size (Gate 4).
- Blob operations, storage and Actions minutes per submission (Gate 5).
- Availability of Vercel firewall rate limiting on Hobby (Gate 5).
- AVONET licence (later). iNaturalist's API practices were read in Gate 3 (section 17).
- Plausibility tolerances and the share of honest values they warn about (recalibrate as the collection grows).
- The Blob client-upload host name for CSP (Gate 5).

Evidence log:

- **2026-12-06, photo checks before Submit (Q6) and trimming (Q8).** Harness scripts in ignored `.staging/cutout/` (`lowres.ts`, `small.ts`, `combine*.ts`, `islands.ts`, `browser-check.ts`, `trim-sheet.ts`).
  - *Options.* GitHub's runners for private repositories have 2 vCPUs and 8 GB (public: 4 and 16), so Dynamic at upload time would take about 3–5 minutes a photo. Vercel Hobby functions have 1 vCPU, 2 GB and 4 active CPU-hours a month. A paid GPU service would add a processor of unreviewed photos. A browser model avoids all three, if a small one is good enough.
  - *A rough outline is enough.* Dynamic's own mask squeezed to 320 × 320 px and scaled back gave the same cut-out verdict on all 28 pairs, and the photo statistics stayed within 0.033 blur (median 0.012) with no warning changed. BiRefNet lite at full size, a different model, missed 3 of Dynamic's reflections. What decides is how a model sees stands and reflections, not resolution. The colour key missed 13 of 18 reasons.
  - *u2netp.* With the owner's approval, `u2netp.onnx` was downloaded from rembg's GitHub release `v0.0.0` (4,574,861 bytes, SHA-256 `309c8469…f4ddd8`; weights Apache-2.0 from U-2-Net, whose licence was read). Run as the form would (the whole photo stretched to 320 × 320, then the subject's crop with a 22% margin): outline IoU against the owner's cut-outs median 0.984 (worst 0.825, a guillemot whose reflection it partly keeps); blur within 0.018 (median 0.007) and no quality warning changed; skull aspect for MEAS-PHOTO within 12% (median 0.4%). On the owner's cut-outs pasted on nine backgrounds the median IoU was 0.975–0.991; light backgrounds were recognised every time and dark never. One thread of this Mac's CPU (onnxruntime-node) took 0.6 s per pass (worst 1.2 s), so about 1–3 s a photo.
  - *What it misses alone.* u2netp leaves out the stands and reflections Dynamic keeps, so its own outline flagged only 4 of the 12 photos that need attention. That turned into Q8: trim Dynamic to u2netp instead.
  - *Trimming (Q8).* Dynamic cut to within 16 px of u2netp ≥ 0.1, then pieces less than 10% inside u2netp ≥ 0.5 dropped. On the 28 pairs it lost no bone and no thin bone on any photo (bone kept median 0.9994, worst 0.9727, both as before; thin kept median 0.943 as before). Photos with more than 5% background fell from 12 to 3, the median leak from 1.5% to 1.3% and the worst from 25% to 7.9%. The production checks then ask for a new photo on 5 photos instead of 12, all with remaining extras (a stand in the fox dorsal and hare frontal views, guillemot reflections, a thin reflection rim under the cat lateral). A tighter gate (u2netp ≥ 0.5 within 8 px) removed more background but cut 2.3% of a gull's bill, so the looser gate was chosen. Sample sheets of the 12 changed cut-outs: `.staging/cutout/out/trim-sheet-*.jpg`.
  - *The browser check.* Edge and reflection checks on u2netp's broad outline (≥ 0.1, widened 8 px at 2,048) predict the trimmed production verdict on 27 of the 28 pairs (one extra warning, on a hare reflection that keeps 4.9% background) and on 33 of 36 more of the owner's photos with a cached Dynamic map. False warnings on the owner's cut-outs pasted on backgrounds: none of 29 on dark, grey, white, cream, vignette or gravel; 4 of 29 on wood grain, 3 on plaid and 3 on clutter, all patterned backgrounds the photo guide already discourages. On clutter, u2netp's worst outline (IoU 0.19) found the wrong object, which is why the trim has a 30% limit.
  - *Built (ADR 0019).* One pass of u2netp is twice as fast, but its outline was less accurate (median IoU 0.974 against 0.984) and its verdict agreed with processing on 25 of 28 photos instead of 28, so the form keeps two passes. onnxruntime-web's WebAssembly build matched onnxruntime-node's output to within 0.0000008 and took about 2 s per pass on one thread of the owner's Mac. In the in-app Chromium on that Mac, a 6,000 × 4,000 px photo was decoded, normalized, outlined and fully checked in 6–7 s once the checker had loaded; the first photo also downloads about 7 MB (the model, and the runtime at 2.4 MB with Brotli). Four of the owner's photos behaved as the benchmark predicted: the hare lateral on glass warned about its reflection before Submit, the fox dorsal on its stand warned that something touches the frame, the cat oblique on a stand (which the trim removes) and a marten passed. The outline also made the duplicate fingerprint measure the skull: the hare and the cat were recognised as the published SPEC-0007 and SPEC-0003. A real phone has not been measured yet.
  - *A hairline after trimming.* In package-mode ingest the trimmed hare lateral looks clean, but its best mirror band lies on a hairline remnant (0.27% of the cut-out), so the owner is still asked. A minimum share below the mirror line would separate it from the cat lateral (1.59%) on this one example only, and would make the form and processing disagree on two photos, so the rule is unchanged.

- **2026-12-06, photo consistency (section 5.3, item 4).** On the 13 published mammals with the values, (skull width ÷ length) ÷ (the dorsal outline's short side ÷ long side) is 0.84–1.03, and the same for skull height against the lateral outline 0.64–0.95. The lateral band is wider because some lateral photos include the mandible, and skull height may not. Ventral outlines vary more (one hare ventral photo is nearly square), and birds have no skull width or height, so neither is checked. Simulated mistakes on those 13 against bands of 0.75–1.25 (dorsal) and 0.5–1.25 (lateral): swapped length and width 13 of 13 warn, swapped length and height 13 of 13, swapped width and height 11 of 13, width 50% too large or too small 13 of 13, reversed digits in width 11 of 13, height 50% too large 8 of 13, length 30% too large 6 of 13, and no published specimen warns. No other rule catches a swap: no relation joins length with width or height, and the class-level range is too wide. The signal is therefore reliable for gross mistakes only, which is what the warning is for.

- **2026-12-05, BiRefNet Dynamic and the production checks (Gate 4).** With the owner's approval (Q5), BiRefNet Dynamic was downloaded from Hugging Face at the owner's pinned revision `2803060` (`model.safetensors`, 444 MB, MIT, SHA-256 recorded in `scripts/submissions/cutout/models.json`). It ran in a Python 3.11 environment with PyTorch 2.2.2 (CPU), the last release with Intel Mac wheels, so transformers stays at 4.49. Its model code (`birefnet.py`) was read before it ran: it makes no network, file or process calls. Run as in the owner's [`3d_model`](https://github.com/Rasmus-allesoee/3d_model) pipeline (a 768 px pass, a crop with a 22% margin, then up to 2,304 px per side). Same scorer, medians on the 18 aligned pairs (all 28 in brackets):

  | Method | IoU | Bone kept | Thin kept (worst) | Leak | Outline F (2 px) | Edge error | Holes clear | Time |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | BiRefNet general | 0.992 (0.975) | 0.999 | 0.878 (0.70) | 0.008 | 0.961 (0.819) | 0.058 | 0.976 | 22 s |
  | **BiRefNet Dynamic** | **0.995 (0.975)** | **1.000** | **0.961 (0.89)** | **0.005** | 0.955 (0.800) | **0.043** | **0.988** | 136 s |

  - Dynamic keeps far more thin bone (all 28: 0.942 against 0.849) with an equal outline and lower edge error, which matches the owner's priorities, so it makes the cut-outs. Glass reflections and stands are kept as by every model.
  - It is slow on this Mac: 110–310 s per photo while the CPU was thermally limited to 60–65% and swapping (peak memory about 10 GB). Gate 5 measures GitHub's runners.
  - **Second opinion.** With Dynamic first, the production checks (`cutout.ts`) flagged all 12 photos with more than 5% extra background, with either second model. With lite one well-cut frontal view got the rough edge (bone kept 100%); with general nothing else was flagged. Lite is chosen: 224 MB instead of 973 MB, 8 s instead of 22 s, and Dynamic's edge and mirror checks caught every failure on their own. Two frontal views lose 1–3% of bone without a flag (a dark gull bill sheath, and a raccoon dog whose pairing is poor); no check finds those yet.
  - **Reflections.** Requiring a reflection to be dimmer than the skull (as the spike's automatic cut did) missed two glass-plate photos, so the check uses the mirror correlation alone, searched on every row. The strongest match is usually a short band near the bottom of the mask, not the line where the skull meets the glass: a reflection shows the skull's underside, which barely mirrors the visible side (the hare lateral scores 0.51 at its true contact line), but it fades smoothly downwards where bone ends in a crisp edge. That short-band score separates the photos well (every reflection 0.76 or more, every clean lateral or oblique view 0.73 or less), so it is the detector. To locate the cut line, the search requires bands of at least a tenth of the skull's height. Cutting there removed most of the reflection on 7 of 9 reflection photos (cat lateral 25% → 2.5% extra background, hare lateral 18% → 1.2% with 98.9% of bone kept), missed one (fox oblique) and cut bone on one (guillemot lateral: 68% kept). It therefore stays a reviewer's option, shown on the review sheet.
  - The worker, `pnpm submissions:cutout-setup` and the ingest integration ran end to end on this Mac on two unpublished raccoon dog photos (project status 0.54).

- **2026-12-04, cut-out benchmark (Gate 4 spike, section 6.2).** With the owner's approval, four learned candidates were downloaded to ignored `.staging/cutout/models/` (1.7 GB): BiRefNet lite, lite-2K and general from the official GitHub release `v1` (MIT; checksums recorded in the harness), and BEN2 Base from Hugging Face at revision `e48a207` (MIT; SHA-256 matched). They run in `onnxruntime-node` 1.23.2, the last release with an Intel Mac binary (1.24 and later ship macOS arm64 only; Linux x64, as on GitHub's runners, gets the current 1.31.1). Each photo is stretched to the model's input as upstream does, with ImageNet normalization for BiRefNet and plain 0–1 RGB for BEN2. Medians on the 18 aligned pairs (all 28 in brackets), per photo on this 4-core Intel i5:

  | Method | IoU | Bone kept | Thin kept | Leak | Outline F (2 px) | Edge error | Time |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | Colour key | 0.951 (0.949) | 0.960 | 0.733 | 0.000 | 0.563 (0.462) | 0.164 | 7 s |
  | BiRefNet lite | 0.925 (0.967) | 1.000 | 0.908 | 0.085 | 0.835 (0.748) | 0.081 | 8 s |
  | **BiRefNet general** | **0.992 (0.975)** | **0.999** | 0.878 | **0.008** | **0.961 (0.819)** | **0.058** | 21 s |
  | BEN2 Base | 0.983 (0.970) | 0.989 | 0.365 | 0.001 | 0.746 (0.706) | 0.123 | 15 s |

  - The owner's 3D masking pipeline crops to the subject after a coarse pass and runs again at full resolution. Here that doubled the time without improving the 1,024 px models, because the skulls already fill most of the frame. BiRefNet lite-2K took 755 s for one photo and was stopped.
  - BEN2 drops most thin bone. Lite keeps a little more thin bone than general but leaks more background.
  - Every learned model keeps glass-plate reflections under lateral and oblique views and the stands under frontal views, which is why the all-pairs medians are lower (worst photo: 25% extra background). Bone loss is small and local: dark beak sheaths, tooth tips and edges.
  - Hole clearing is close for every model (median 0.95–0.99).
  - None is near the 50 MB limit for a live browser preview (the smallest is 213 MB), so the cut-out appears after processing.
  - **Detecting failures without ground truth.** Three signals together flagged all 12 photos that kept more than 5% background, with one false alarm (a frontal view where only lite kept the stand):
    - foreground touching the frame's edge (a skull itself should not; IMG-FRAMING already warns about it);
    - the general and lite models disagreeing (IoU below 0.95);
    - for lateral and oblique views, a mirror check: the luminance above a horizontal line correlating at 0.75 or more with the flipped band below it.
  - Cutting the mask at the mirror line automatically fixed most reflections (cat lateral IoU 0.80 → 0.98). But it also removed real bone on mandibles and frontal views (one mandible kept 72%), so it can only be offered to a reviewer, never applied silently. With 28 photos this is a first rule, not a calibration.
  - **A safe fallback mask** (the owner's option 2): the union of general and lite, widened by 4 px at 2,048, kept 100% of bone in the median photo (worst 98.5%) and all thin bone in the median photo, for a rim of background of about 10% of the skull's area. Just outside every mask, these photos average a luminance of 5–20 of 255 (black velvet), so on the charcoal canvas such a rim is nearly invisible. On white paper or a light table it would not be.
  - **The owner's BiRefNet Dynamic** ([`3d_model`](https://github.com/Rasmus-allesoee/3d_model), chosen there on agreement between models across 24 turntable frames, without hand-drawn ground truth) is not yet scored here. It is published only as PyTorch weights (`model.safetensors`, 424 MB, MIT), not ONNX. On the 3D turntable photos it was chosen in its crop-then-refine mode at up to 2,304 px.
  - **Recommendation, pending Dynamic and the owner's visual sign-off:** BiRefNet general on the full frame, with lite as the second opinion for the disagreement signal. Six photos take about 2–3 minutes on a 4-core runner, plus a cached 1.2 GB model download. *Superseded on 2026-12-05 by BiRefNet Dynamic (next entry).*

- **2026-12-02, iNaturalist API practices** (`inaturalist.org/pages/api+recommended+practices`, revised 2025-02-27). About one request a second and 10,000 a day, a custom User-Agent "if your development environment allows it" (browsers do not), HTTP 429 when exceeded, and IP blocks for sustained abuse. Each contributor's browser makes its own requests, and the picker waits for 400 ms of no typing and three characters, so a person stays far below the limit. Photo licences vary per photo (`cc-by`, `cc-by-nc`, and `null` for all rights reserved), so the picker shows only Creative Commons photos, with their attribution. Danish names come back with `locale=da` (`ræv` finds *Vulpes vulpes*, "Ræv"); CORS allows any origin.
- **2026-12-02, upload codec.** Encoded with Sharp at the form's normalized sizes (browser encoders differ somewhat): twelve owner cut-outs at 3,200 px, PNG median 2.6 MB (at most 5.0 MB), lossless WebP 1.1 MB, WebP quality 92 0.2 MB; twelve photos with a background at 4,096 px, JPEG quality 92 median 1.2 MB (at most 1.4 MB), JPEG 85 0.7 MB, WebP 92 0.7 MB. Cut-outs stay lossless PNG, because every browser encodes it exactly and a cut-out's alpha edge must not be re-compressed before the master is made; photos with a background are JPEG at 0.92. A six-view package is therefore about 7–30 MB. Gate 5 may switch cut-outs to lossless WebP where browsers encode it.
- **2026-12-02, form journeys.** Playwright on Chromium: a keyboard-only submission through all eight steps with axe checks on each step, whose package the ingest command accepts in a dry run; draft restore after reload, with photos; the error summary focusing and linking to answers; nine blocking rules reached through the form (duplicate photo, small photo, decimals, skull mass above body mass, pathology without description, a future date, a long place name, contradictory degreasing, a photographer without name); a warning acknowledged with a note that travels in the package; GBIF confirmation of a new species with stubbed name services; a 375 px phone without horizontal overflow; and the no-JavaScript message.

- **2026-12-02, photo-quality calibration.** The owner supplied 116 transparent cut-outs (6,000 × 4,000 px focus stacks) and 76 unedited photos with their backgrounds (black velvet, often with stands, glass plates, paper or books in frame) in ignored `agent_context/photo_quality_checks/`. A local harness normalized each like the form (3,200 px for cut-outs, 4,096 px otherwise) and measured the originals and 13 degraded copies of each: Gaussian blur σ 1.5, 3 and 6 px; ±1 to 3 exposure stops; blue, green, magenta and warm casts; a 15% crop into the subject; the subject shrunk to a quarter of the frame; and, for every third cut-out, nine composite backgrounds. For cut-outs, with the chosen thresholds: blur (owner maximum 0.537) flagged 0% of originals, 48% at σ 1.5, 100% at σ 3 and 6; clipped share (owner maximum 3.2%) flagged 96% at +1 stop and 100% at +2; highlight level (owner minimum 173) flagged 100% at −2 and −3 stops; colour distance (owner maximum 8.7) flagged 99–100% of every cast and no originals; edge contact (0 on every original) flagged every cropped copy. `pnpm submissions:photo-report` on the 104 published photographs: blur 0.19–0.55, clipped share at most 3.3%, highlight level at least 174, and no flags from the four rules (the existing IMG-SUBJECT-RES warning flags SPEC-0006's frontal view). About 30 originals were paired with their cut-out on the same canvas by masked pixel difference; they are ground truth for Gate 4's cut-out benchmark. For photos with backgrounds, the estimated outline spanned the whole frame width on most photos, which is why those rules wait for Gate 4.

- **2026-12-01, photo fingerprints.** All 104 published photographs were fingerprinted at 512 px with the Gate 2 algorithm. The closest distinct pair was 25 bits of 256 (two harbour seal mandibles); the closest pair of the same view of the same species was also 25. For 26 photos, copies measured: resized to 37% and re-encoded as WebP, at most 9 bits; mirrored, at most 12; re-padded with transparent margins, at most 19; flattened onto the page colour as JPEG, at most 22; flattened onto white as JPEG, 8–34; shrunk, padded and flattened onto off-white, 9–37. An earlier version without mask weighting failed on white backgrounds (68–166 bits), which is why the background is excluded. Fingerprinting adds about 2 seconds to an uncached content build and 57 ms with the cache.
- **2026-12-01, rules against the published collection.** Each of the 18 published specimens, expressed as form answers with its published photos, passes every blocking rule, and ingest reproduces its canonical file except the fields the form cannot express (public notes, references, a legacy 0 m radius on an exact point, and an 8 km radius that becomes the 10 km choice). Two legacy records without an identification confidence need one in the form.
- **2026-12-01, image transformations.** The owner read the Vercel Usage dashboard: 396 of 5,000 transformations in the current period (the last 30 days), with a daily peak of about 100. The last production warm-up made 1,639 variants for 104 photographs, about 16 each, so the remaining ~4,600 would cover roughly 290 new photographs in a month. That figure is an estimate. Section 2.2 and the risk table use this reading.
- **2026-12-01, GBIF v2 with hints.** A live dry run of `pnpm taxonomy:refresh -- --taxon-id TAX-0006 --dry-run` matched *Larus* as `EXACT` at confidence 100 with the rank, kingdom and class hints. Without hints, v2 returned `HIGHERRANK` at 92 for the same name. Probes on 2026-12-01 covered a species (*Alca torda*, IUCN `LC`), a synonym (*Felis lynx* → *Lynx lynx*), a family (*Laridae*) and an unknown name (`NONE`); trimmed copies are the adapter's test fixtures.
- **2026-12-01, schema 8 migration equivalence.** `scripts/migrations/schema-8-records.ts --from cd05c9f` wrote 15 taxon and 18 specimen files from the v7 CSVs. Every value round-trips: converting each file back gives the original flat fields. A comparison script then checked the artifacts of a content build from the new files against the v1.2.0 build. The collection, media manifest, search documents, public search index and map records were identical, apart from the schema version, the new provenance and identification fields and the three media provenance fields. The comparison also confirmed that each specimen's new confidence equals its old taxon's. The models, Home media, measurement reference, comparison reference and preparation guide artifacts were byte-for-byte identical.

## 18. Documentation and ADR obligations

| When | Update |
| --- | --- |
| Planning (done) | This plan; [plans index](README.md); `AGENTS.md`; `project_status.md`; [ADR 0016](../decisions/0016-reviewed-community-specimen-submissions.md); the "Direct contributions" backlog entry in `implementation_plan.md` |
| Gate 0 (done) | Approval recorded in the same documents; ADR 0016 Accepted |
| Gate 1 | `content_data_model.md` (schema 8), `architecture.md`, new ADR for per-record sources, README commands |
| Gate 2–3 | `design_system.md` (form patterns), `project_overview.md` (routes), README |
| Gate 5 | `architecture.md` (backend boundary, CSP), runbooks. Capacity and security-review evidence goes in section 17 and project status; ADR 0016 stays as accepted, and a measurement that contradicts it needs a new ADR |
| Gate 6 | New ADR superseding ADR 0003 for specimen photographs |
| Gate 7 | `RIGHTS.md`, privacy notice, contributor terms, design system, overview |
| Gate 9 | ADR 0005 amendment for specimen redirects |

Content dependencies from the owner: review of the generated photo examples, terms and privacy text before launch.

## 19. Living-plan update procedure

Keep this plan current during implementation:

1. When a measurement replaces an assumption, record it in section 17 with date, method and numbers, and adjust the affected decision.
2. When the approach changes, edit the decision in place, keep the reason, and add a change-log line below. Do not leave contradictory instructions.
3. Promote agreed behaviour into the canonical documents in the same change (section 18). This plan explains intent and sequence; it does not replace those contracts.
4. Record each gate's verification in `docs/project_status.md` and keep the plans index status current.

### Change log

- 2026-11-30 — Plan created from the owner's brief and four answered decisions (OD1–OD4). Owner amended OD3: minimum identification is family, not genus.
- 2026-12-01 — Owner approved the plan as written with every recommendation in section 16 (P1–P12). ADR 0016 Accepted. Gate 0 complete except the image-transformation reading.
- 2026-12-01 — Gate 1, first part: per-record sources and the schema-8 fields (ADR 0017). Choices made while implementing: omission as the only missing-value form, derived date precision, method-aware preparation durations, optional `specimen_id_raw`, and removal of the taxon-level confidence in favour of the specimen's. The one-off `migration:prepare` tool was retired, because it produced a proposed CSV that no longer has a target.
- 2026-12-01 — Gate 1, second part: family-level taxa. One shared formatter now writes identifications for exhibits, cards, breadcrumbs, the tree drawer, search and the map. Compact italic surfaces moved to Gate 7.
- 2026-12-01 — Gate 1, third part: the GBIF v2 adapter, a pure module that Gate 3's taxon picker can reuse. Gate 1 is complete; Gate 2 (submission domain) is next.
- 2026-12-01 — Gate 0 complete: the owner read 396 of 5,000 image transformations for the last 30 days. Gate 6's timing (before public launch) is unchanged.
- 2026-12-01 — Gate 2 complete: the submission domain, the shared vocabulary, generated ranges and fingerprints, pure ingest and the package CLI. Choices made: a warning band for photos similar to published ones (IMG-SIMILAR-PUBLISHED); only skull mass against body mass blocks among the relations; bird skulls are bounded at 700 mm rather than 500 mm; the ruleset identifier is computed rather than bumped by hand; coordinates are kept to seven decimals; `specimen_id_raw` is omitted unless the person gives a label. Pixel-statistics photo rules and the country check move to Gate 3, P7 generalization to Gate 5. Open questions Q1 and Q2 recorded in section 16.
- 2026-12-02 — Owner decisions Q1 and Q2 (section 16): an incomplete skull records the length of what remains, and the map pin is published as placed. Gate 3 started.
- 2026-12-02 — Gate 3, first part: photo-quality calibration on the owner's photographs. IMG-SHARP, IMG-EXPOSURE, IMG-FRAMING and the IMG-CAST tip apply to cut-outs; photos with a background wait for Gate 4's outline. IMG-BACKGROUND moves to Gate 4. IMG-FRAMING no longer checks "small in frame", which IMG-SUBJECT-RES covers.
- 2026-12-02 — Gate 3, second part: `/contribute/submit` in package mode, with its CSP and journeys. As-built choices in section 4.3; the country-border warning waits for approval to download public-domain border data.
- 2026-12-04 — Gate 3 complete. The owner entered a real specimen (a harbour porpoise) and accepted the gate on its evaluation; a Playwright journey covers a bird identified to family. Owner feedback implemented: distinct question titles and separators, the chosen-animal card, skull thumbnails for collection taxa, aligned photo slots, letterboxed tall photos, tray thumbnails, "Where to measure" diagrams, the Neonate age class, the Standard map, a 100 km precision and cleaning times with units. LOC-OUTSIDE added with Natural Earth borders (section 5.6). The owner accepts the draft answer labels for now and will adjust them as weak points show. New taxon names from iNaturalist follow the collection's sentence case.
- 2026-12-06 — Gate 4 complete: the owner accepted it.
- 2026-12-06 — Owner feedback before Gate 5: contributors must be able to fix photo problems before they submit, with nothing to do afterwards. Decided: a checking model in the browser (Q6) and email verification by code in the form (Q7). Measured: u2netp (4.6 MB) gives an outline good enough for every photo rule, and trimming Dynamic to it removes stands and reflections without losing bone on the benchmark; the trim (Q8) is adopted. The circuit breaker's Actions estimate is flagged as too low for Dynamic (section 9.2).
- 2026-12-06 — Photo consistency evaluated and adopted as the warning MEAS-PHOTO (section 5.3, item 4): skull width ÷ length against the dorsal outline, skull height ÷ length against the lateral outline, on exact outlines only. Every Gate 4 work item is done.
- 2026-12-05 — The owner signed off on the cut-out samples, chose the per-case failure policy and had BiRefNet Dynamic scored (Q3–Q5). Dynamic keeps far more thin bone for an equal outline and becomes the cut-out model, with lite as the second opinion; package-mode ingest now cuts out photos with a background, checks them, re-measures them from the cut-out and stops on a cut-out that needs a new photo ([ADR 0018](../decisions/0018-automatic-cutouts-python-worker.md)). IMG-CUTOUT replaces IMG-BACKGROUND.
- 2026-12-04 — Gate 4 started. The owner's porpoise is the first specimen ingested from a package (`SPEC-0019`). The cut-out benchmark scored the classical baseline and, after the owner approved the downloads, BiRefNet lite, lite-2K and general and BEN2 Base (section 17). Metrics now weight the outline and bone loss most, as the owner asked. BiRefNet general leads; three failure signals and a safe fallback mask are measured; Dynamic, sign-off and the failure policy are next.
- 2026-12-07 — Gate 5: the hosted intake's route handlers, then the form's hosted mode and `/contribute/status` (architecture section 4). Email codes are derived from the website's key instead of stored. Turnstile's always-passing test secret is answered without the network.
- 2026-12-07 — Gate 5 services set up by the agent with the owner's authorization ([setup record](specimen-submission-setup.md)). Two changes from the first guide:
  - The website generates and stores its own signing key, so the owner has none to make.
  - Store connections name their environments explicitly, with Development on the preview store and test repository.

  Auto-merge and the ruleset are deferred until the publisher workflow exists.
- 2026-12-07 — Gate 5: the review repository's workflows, built (section 13, Gate 5). Publication is reported by the public repository, where waiting for a deployment is free (section 8.3, step 7). Retention is enforced by the website in one daily call (section 10.2). A Vercel Trusted Sources rule lets the test repository's `main` workflows reach Preview deployments. Owner decision Q9: the agent tests the beta on the preview, and the owner submits at most two specimens on production.
- 2026-12-07 — Gate 5: the branch builds a Vercel preview with intake open for that branch only. Uploads to the private store, the status page and the dispatch work there. Builds type-check without tests, and functions run in Frankfurt beside the stores. Revisions and withdrawal built; withdrawal ends when publishing starts (section 4.7), and unchanged photos carry into the next revision.
- 2026-12-09 — Gate 5: the security review of the whole intake (section 10.5) and P7's generalization. The server now asks GBIF for the identification and its Red List category instead of trusting the browser; ingest generalizes a threatened species' community point instead of refusing it. Owner decision Q9 amended: one production submission.
- 2026-12-11 — Gate 5 production check: the first real publication pull request failed CI because tests were written against the collection as it stood. Every test now runs on a frozen reference collection (architecture section 17).
- 2026-12-11 — Gate 5 complete: the owner's production submission was published as `SPEC-0020` once the tests no longer depended on the collection's size.
- 2026-12-16 — Owner feedback on the form: the email step explains Send code and asks to confirm the code, map precision is a 14-stop slider, and "Found by someone else?" became "Collected by someone else?".
- 2026-12-16 — Gate 6 built (ADR 0021): specimen photos moved to the free static host `skull-collection-media` as masters plus fixed WebP variants, with a private archive repository, recorded facts in `content/media-files/` and a custom image loader; the 116 existing photos were migrated and verified.
- 2026-12-17 — Gate 6 measured on #62's preview: mobile image budgets hold, desktop pages load the WebP-against-AVIF difference ADR 0021 accepted, and the specimen page no longer downloads its lateral master twice.
- 2026-12-17 — Gate 6 complete: #62 merged as `d7fd16f` and deployed, the production review workflows were reinstalled, and the production review repository can now publish photos (Cloudflare token and the publisher app's access to the photo archive).

## 20. Research references

Checked on 2026-11-30.

- Vercel: [Blob usage and pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing), [Hobby plan](https://vercel.com/docs/plans/hobby), [function limitations](https://vercel.com/docs/functions/limitations), [client uploads](https://vercel.com/docs/vercel-blob/client-upload), [private storage](https://vercel.com/docs/vercel-blob/private-storage), [WAF rate limiting SDK](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting-sdk).
- GitHub: [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [large files](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github), [removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).
- Cloudflare: [Turnstile plans](https://developers.cloudflare.com/turnstile/plans), [R2 pricing](https://developers.cloudflare.com/r2/pricing/).
- Email: [Resend pricing](https://resend.com/pricing), [Resend domains](https://resend.com/docs/dashboard/domains/introduction).
- Taxonomy: GBIF API probes of `/v1/species/suggest`, `/v1/species/search`, `/v2/species/match` and `/v1/species/{key}/vernacularNames`; [GBIF technical documentation](https://techdocs.gbif.org/en/openapi/); iNaturalist API probe of `/v1/taxa/autocomplete`.
- Background removal: [BiRefNet](https://github.com/ZhengPeng7/BiRefNet) (MIT), [transparent-background](https://github.com/plemeri/transparent-background) (MIT code), [RMBG-1.4](https://huggingface.co/briaai/RMBG-1.4) and [RMBG-2.0](https://huggingface.co/briaai/RMBG-2.0) (non-commercial), [background-removal-js](https://github.com/imgly/background-removal-js) (AGPL-3.0).
- Form pattern: GOV.UK Design System [error summary](https://design-system.service.gov.uk/components/error-summary/) and [question pages](https://design-system.service.gov.uk/patterns/question-pages/).
