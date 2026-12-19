# ADR 0012: Inline specimen 3D and model discovery

- **Status:** Accepted — implements owner feedback 2, 2026-11-13.
- **Owners:** Project maintainer.
- **Amends:** [ADR 0011](0011-specimen-3d-viewer-and-free-delivery.md), dedicated-only visitor entry; renderer, fidelity, and free-publication boundaries remain unchanged.

## Context

The owner prefers an interactive 3D entry as the final photograph-carousel item, compact specimen headers, direct catalog model links, and a model-only catalog filter. The detailed viewer remains the full inspection workspace. CSP belongs to a document: a renderer directly mounted after ordinary Next.js soft navigation would inherit the source document's decoder restrictions. Broadening WASM/worker/asset-fetch permissions across the museum or coupling every exhibit link to the model manifest is unnecessary.

## Decision

- Reuse the same ModelViewer/Three.js/R3F runtime inside a small same-origin `/species/{taxon}/specimens/{id}/3d/embed` document. Only a deliberately selected eligible gallery model creates that frame. Model files, renderer chunks, and decoders are absent from ordinary photographic browsing.
- Keep full-quality geometry and one logical model. Embedded view has compact texture/reset/expansion controls and a native top-level View in detail link. Fullscreen can expose the existing rich controls. The child posts expansion state only to its own origin; the host verifies source Window/origin, fills the parent viewport, and owns background inertness/scroll restoration. This preserves full-screen fallback on browsers without the native API. Destroying the frame releases its renderer context and workers; no collection-wide cache retains 8K model textures.
- Parent documents permit same-origin frames, while retaining their existing worker/WASM/connect restrictions. Only the model embed permits same-origin ancestors (`SAMEORIGIN` and `frame-ancestors 'self'`); other documents retain anti-framing headers. No third-party frame origin or JavaScript unsafe-eval is introduced. Map policy otherwise stays independent.
- The optional `#load` fragment conveys a prior explicit gallery/detail action to the renderer. The embed is never server-rendered or prefetched as part of the ordinary carousel. Ordinary dedicated viewer entry still presents its explicit load action.
- Keep embedded documents out of the sitemap and indexing, and exclude them from production page-view analytics. They are a presentation surface of the specimen, not a separate catalog exhibit.
- Server adapters attach only eligible model hrefs to typed specimen-card projections. Catalog model-only filtering intersects with the same physical specimen's other filters and search matches. Preserve URL-backed state, history, and lazy search-index loading. A species link chooses its displayed model-capable representative when possible, otherwise a deterministic available specimen; it never assigns another specimen's model to the displayed skull.

## Gallery and responsive refinement (2026-11-19)

The gallery and dedicated page share the full controls. The native gallery heading link opens the dedicated viewer, replacing the inline View in detail link. Selecting the final thumbnail still starts the model in place. At narrow widths, the child reports its toolbar and bottom settings heights so the parent can reserve the photographic stage height for the model. As with fullscreen, the host accepts layout messages only from its selected child Window and its own origin. Height values are bounded before they can affect layout. This extends the existing layout contract without changing frame or asset permissions.

## First-click gallery activation (2026-11-21)

The final thumbnail links to the same specimen page’s `#specimen-3d` fragment. This records the visitor’s choice before the gallery hydrates and retains it across a reload. The gallery consumes the fragment after hydration, then mounts the same isolated `/3d/embed` document. The child starts loading when framed, so its activation survives document navigation without a second fragment. A direct visit to the detailed viewer keeps the load button. Selecting a photograph clears the fragment and removes the frame. The gallery heading keeps its native link to the dedicated viewer.

## Turntable entry after the lateral view (2026-11-28)

The owner found the final thumbnail too easy to miss, and selecting it showed a Load button that the frame then bypassed by loading at once. The 3D entry now directly follows the lateral photograph. Its thumbnail and the stage both show the ADR 0014 turntable, which turns on hover or a horizontal swipe. A brass "Load 3D model" pill sits clear of the skull. Selecting the entry, including through the preserved `#specimen-3d` fragment, no longer mounts the frame. Clicking the turntable or the pill does, and the child still starts loading when framed. A horizontal touch scrub never loads. Once loaded, returning to the 3D view in the same visit shows the frame directly. The sheet is the same-origin WebP the catalog already uses, so documents, permissions and the frame contract are unchanged. Selection without loading downloads nothing heavier than that sheet.

## Consequences and alternatives

An isolated frame has another document/React tree, with a small startup cost and independent transient controls. Its assets share normal browser HTTP caching. That cost is modest beside this model's decode/texture workload and buys clear CSP, input, CSS, fullscreen, and lifecycle ownership. The embedded and dedicated view use one component implementation; future viewer improvements do not fork.

A direct parent-page renderer could be made safe, but would require decoder permissions on more documents plus native navigation enforcement at all entry points. A preview-only tile would miss the owner's preferred direct interaction. A hosted external viewer would abandon the approved renderer/delivery boundary. None is selected.

External asset account/publication, draft promotion, real-device acceptance, and production release retain their existing explicit gates. [ADR 0013](0013-model-catalog-and-independent-scans.md) adds the dedicated catalog and extends the model identity and navigation contracts.

## Home inspection (2026-12-18)

The owner's field brief calls for free rotation in context, including models without specimen records. Add a static noindex `/3d/{modelId}/embed` for eligible models. Use the existing same-origin frame policy and renderer with a transparent stage and no gallery toolbar. Only Load 3D mounts the frame. The parent keeps the identification, link and close action. An Escape request from the frame must match both its Window and the page origin. Exclude these documents from the sitemap and page-view analytics. No renderer or decoder permissions are added to Home.
