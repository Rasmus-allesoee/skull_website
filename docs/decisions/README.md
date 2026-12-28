# Architecture decision records

This directory records decisions that materially affect system boundaries, public URLs, identity, ownership, security, or long-term technology. It is not a diary of small implementation choices.

## Status vocabulary

- **Proposed:** under active review; not an implementation contract.
- **Accepted:** current contract.
- **Superseded:** replaced by a newer ADR; retained for history.
- **Deprecated:** still present but should not be used for new work.

## Format

Each ADR contains context, decision, consequences, considered alternatives, and follow-up/review triggers. Accepted records are immutable except for typo/link repairs and status/supersession metadata. A changed decision receives a new ADR that links to the old one.

## Index

- [0001 — Static-first Next.js App Router](0001-static-first-nextjs.md)
- [0002 — CSV and MDX content compilation](0002-csv-mdx-content-compilation.md) — source format superseded by ADR 0017.
- [0003 — Curated web media in Git](0003-curated-web-media-in-git.md) — superseded for specimen photographs by ADR 0021.
- [0004 — Build-generated client search and route-lazy map](0004-client-search-and-route-lazy-map.md)
- [0005 — Species-first pages with stable specimen URLs](0005-species-and-specimen-url-model.md)
- [0006 — Curator-facing specimen crosswalk in the canonical CSV](0006-curator-facing-specimen-crosswalk.md)
- [0007 — Production-only Web Analytics](0007-production-only-web-analytics.md)
- [0008 — Production dependency advisory remediation](0008-production-dependency-advisory-remediation.md)
- [0009 — MapLibre first-navigation and worker CSP boundary](0009-maplibre-first-navigation-and-worker-csp.md)
- [0010 — Calibrated multi-view comparison workbench](0010-calibrated-multi-view-comparison-workbench.md)

- [0011 — Specimen 3D viewer and free static asset delivery](0011-specimen-3d-viewer-and-free-delivery.md) — approved 2026-11-13; implementation follows [the maintained plan](../plans/3d-specimen-viewer.md).
- [0012 — Inline specimen 3D and model discovery](0012-inline-specimen-3d-and-model-discovery.md) — owner feedback 2 adds the isolated gallery renderer and catalog discovery; external publication and production gates remain unchanged.
- [0013 — Model catalog and independent scans](0013-model-catalog-and-independent-scans.md) — separates model identity from an optional specimen link and adds the 3D catalog.
- [0015 — Articulated mandible](0015-articulated-mandible.md) — declares separate skull/mandible nodes and a condylar hinge so the viewer can hide parts and open the jaw.
- [0014 — Turntable model card previews](0014-turntable-model-card-previews.md) — renders a 36-frame turntable sheet per model from the viewer, makes frame 0 the shared-view poster, and scrubs it on catalog cards.
- [0016 — Reviewed community specimen submissions](0016-reviewed-community-specimen-submissions.md) — approved 2026-12-01. A narrow hosted intake, private transient storage, a private review repository and automatic public pull requests after the owner's one-click approval; see [the submission plan](../plans/specimen-submission-system.md).
- [0017 — Per-record canonical sources](0017-per-record-canonical-sources.md) — one JSON file per taxon and specimen with omission-as-missing semantics; supersedes ADR 0002's source format.
- [0018 — Automatic cut-outs in a pinned Python worker](0018-automatic-cutouts-python-worker.md) — BiRefNet Dynamic with BiRefNet lite as second opinion, inference only in Python, checks and the owner's failure policy in TypeScript.
- [0019 — A checking model in the form, and cut-outs trimmed to it](0019-checking-model-in-the-form-and-trimmed-cutouts.md) — u2netp through onnxruntime-web runs every photo check before Submit and trims BiRefNet's cut-out to the skull, removing stands and reflections.

- [0020 — Shareable comparison edits](0020-shareable-comparison-edits.md) — amends ADR 0010 for per-view adjustments and optional saved field geometry.

## Most recent decision audit

ADRs 0011–0012 govern the approved specimen 3D feature and its local implementation: full-quality source preservation, free asset-only delivery, and explicit gallery activation within an isolated same-origin document. ADR 0010 accepts the bounded multi-view comparison workbench and explicit per-image calibration boundary. Phase 6 accepted ADR 0006 so the canonical specimen sheet can retain the owner's per-taxon labels without weakening collection-wide `SPEC-####` identity or URL stability. v1.0.1 accepted ADR 0007 for the production-only Web Analytics boundary and ADR 0008 for the patched production dependency baseline. Earlier Phase 3.1 implementation choices remain extensions of ADRs 0001–0005.
- [0021 — Specimen photographs on a free static host](0021-specimen-photos-on-a-free-static-host.md) — Gate 6 of the submission plan: fixed WebP variants, a custom image loader and the free Cloudflare static host, with a private archive repository; supersedes ADR 0003 for specimen photographs.
- [0022 — Published skull reference measurements](0022-published-skull-references.md) — one validated file per source, no pooling, nearest population first, both sexes always shown.
- [0023 — Collection statistics page](0023-collection-statistics-page.md) — one position per skull, weight compared within the collection, visitor values never stored.
