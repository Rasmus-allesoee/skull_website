# ADR 0011: Specimen 3D viewer and free static asset delivery

- **Status:** Accepted — approved by the owner on 2026-11-13.
- **Date:** 2026-11-12.
- **Owners:** Project maintainer.
- **Plan:** [Specimen 3D viewer](../plans/3d-specimen-viewer.md).

## Context

The owner has prepared a full-quality photogrammetry model for SPEC-0007 and intends to add models for other skulls. The owner prioritizes preserving reviewed geometry, one active logical model per specimen, flexible inspection controls/postprocessing, agent-handled orientation/scale, and zero paid infrastructure. Source review must not become a new recurring curator repair-documentation task.

The current static-first application has a stable nested specimen URL model, photograph-specific media contracts, route-local client features, and restrictive CSP. ADR 0003 keeps reviewed photographic derivatives in Git and explicitly calls for revisiting storage when 3D enters scope. ADR 0009 records why a feature with route-specific worker/external-fetch policy needs native document entry.

## Decision

1. Use Three.js through stable compatible React Three Fiber, selective helper/effect libraries, and a WebGL2 rendering path. Keep direct scene access for lighting, materials, diagnostics, calibration, and future inspection tools.
2. Add a dedicated `/species/{taxonSlug}/specimens/{specimenId}/3d` route and a prominent ordinary specimen/taxon gallery action. Isolate model/rendering downloads to explicit viewer activation and use native document entry for its scoped CSP.
3. Preserve uploaded geometry by default. Start with the full SPEC-0007 mosaic Draco/JPEG model. Evaluate texture-only KTX2 delivery and packaging after measuring the baseline. Do not automatically add decimated tiers or LODs.
4. Represent each active model revision with a separate typed declaration linked to the canonical specimen. Store positive uniform scale/orientation/landmark calibration without copying specimen measurements into another canonical table. Preserve photograph `MediaAsset` behavior.
5. Deliver reviewed model packages through Cloudflare Workers Static Assets on Workers Free, using asset-only configuration and its included hostname. No Worker script, paid plan, billable object store, purchased domain, or application function proxy is required. Revalidate terms before publication. Exceeding a free limit does not authorize charges or silent quality reduction.
6. Keep large source and delivery binaries out of application Git history; version reviewed declarations, recipes, inventories, and small posters in Git. Retain backed-up immutable packages and every still-referenced release path across asset deployments.
7. Keep the detailed implementation plan current; promote agreed implemented contracts into the existing architecture, data, design, and product documents. Owner-supplied scans do not require a repair/defect inventory.

This decision adds a 3D-specific storage path; it does not replace ADR 0003's existing photograph workflow. It explicitly amends the earlier exclusion of 3D and the closed list of client islands for this feature.

## Amendment: first publication (2026-11-30)

The owner created a Workers Free account and authorized publication. The five model files are served as static assets only from `https://skull-collection-models.skull-collection.workers.dev`. They were verified byte for byte before promotion. `pnpm models:publish` now chains the reviewed prepare, upload, verify and promote steps without changing their checks. The decision itself is unchanged.

## Consequences

- Richer controls require ownership of scene lifecycle, input, colour management, effects, memory, and browser verification.
- The source's three million triangles are an evidence question, not an automatic rejection or decimation trigger.
- A free asset account and explicit authorized publication are needed. No infrastructure has been provisioned during planning.
- Current free-host limits include 25 MiB per resource and 20,000 resources per deployment version. Multi-resource glTF packaging can preserve fidelity where a monolithic GLB exceeds the per-file limit, but it does not solve an oversized individual texture/buffer by itself.
- Free service terms may change. The boundary remains no paid infrastructure; if no suitable free path exists, finish independent work and present the constraint to the owner.
- Model assets are public and retrievable, while content/media rights remain reserved.
- Native viewer entry adds a document navigation and avoids the already demonstrated route-CSP transition failure.

## Alternatives considered

- **`<model-viewer>`:** capable, with no inherent visual inferiority; not chosen because direct scene/effect/inspection extensibility is an explicit owner priority.
- **Direct imperative Three.js everywhere:** viable, but duplicates React lifecycle integration; use direct Three objects within R3F where control is needed.
- **WebGPU/alpha R3F as baseline:** not selected while compatible stable WebGL2 effects meet the need; future backend work must preserve domain boundaries.
- **Standard/High tiers by default:** conflicts with the owner's one-model/fidelity preference before performance evidence exists.
- **Vercel Blob/R2:** not the initial zero-billing baseline; free allowances and future overage paths do not justify introducing usage-billed services here.
- **Store all GLBs in application Git/public:** simple for one model but increases binary history and couples model delivery to application hosting traffic.
- **Hosted third-party viewer embed:** gives up control of interface, postprocessing, delivery, and service constraints.

## Follow-up and review triggers

The owner approved implementation on 2026-11-13. The living plan defines the pilot and verification gates. Revisit with a new/superseding decision if the free delivery terms no longer fit, advanced inspection requires a new runtime boundary, or the renderer/storage strategy materially changes. After acceptance, preserve this ADR's reasoning rather than silently rewriting it.

## Primary evidence

- [Cloudflare static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [limits](https://developers.cloudflare.com/workers/platform/limits/), and [configuration](https://developers.cloudflare.com/workers/static-assets/binding/), checked 2026-11-12.
- [R3F installation/React compatibility](https://r3f.docs.pmnd.rs/getting-started/installation) and [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), checked 2026-11-12.
- The plan's read-only inventory of the owner's three local GLBs; no performance or visual-equivalence claim is made from metadata alone.
