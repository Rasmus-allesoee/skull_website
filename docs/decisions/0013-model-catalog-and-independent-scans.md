# ADR 0013: Model catalog and independent scans

- **Status:** Accepted in the 3D feature branch.
- **Date:** 2026-11-21.
- **Plan:** [Specimen 3D viewer](../plans/3d-specimen-viewer.md).
- **Amends:** [ADR 0011](0011-specimen-3d-viewer-and-free-delivery.md) and [ADR 0012](0012-inline-specimen-3d-and-model-discovery.md).

## Context

The owner supplied three scans. The beech marten is the same skull as SPEC-0008. The European badger and raccoon dog scans depict different individuals from the photographed specimens already in the collection. Their specimen records will be prepared later. The owner wants visitors to discover both kinds of scan from the main navigation and Home, while the Species catalog continues to support specimen-first browsing.

## Decision

- Each model declaration has an immutable model ID and a published taxon ID. The nullable specimen ID can be filled only when a published specimen of that taxon is confirmed. Existing specimen-keyed model IDs and asset paths stay valid. Independent model IDs use a separate `MODEL-####` sequence.
- Keep one active logical revision per model and one active model per linked specimen. The asset path uses the model ID and revision. A model-only viewer lives at `/3d/{modelId}`. After linkage, that URL permanently redirects to the canonical specimen's nested viewer and the binary URL stays the same.
- `/3d` lists every eligible model with a small WebP rendered from the actual scan, searchable names and aliases, and a filter for specimen record availability. It uses the specimen card layout and canonical facts. Pending records display “Not recorded” for specimen facts. Comparison, photo galleries, and reference scale require independently eligible specimen data.
- `/species?models=1` remains a specimen-based view. It shows the same poster cards for exact matching specimens and provides a link to the complete 3D catalog. Taxon mode still picks one eligible representative per taxon. All visible facts and actions come from that card's modeled specimen.
- Both types of dedicated viewer use the same workspace, explicit load action, and native document navigation. Only viewer documents receive the existing decoder and asset CSP. Home, catalog cards, and no-JavaScript viewers can show the poster without fetching a GLB.
- Eligibility stays tied to the existing approval process. Local review includes prepared drafts. Public discovery and sitemap entries require published, live-verified assets. Cloudflare Workers Free, geometry preservation, and release approval remain the active delivery constraints.

## Amendment: catalog controls (2026-11-30)

The owner removed the specimen-record availability filter from `/3d` as a curator diagnostic. `/3d` instead shares the Species catalog's search field, physical-skull filter panel and sort controls and their URL parameters. The filters read the linked specimen record, so a scan whose record is pending is shown only while no filter is active. Cards keep the “Specimen record pending” note.

## Consequences

The model record can be created before its eventual specimen record, with no dependency on another individual's photos or measurements. Adding the confirmed specimen link later changes the current discovery URL and preserves the original inbound link and asset bytes. The lightweight catalog gives model-first visitors a short path from Home while keeping the specimen filters precise.
