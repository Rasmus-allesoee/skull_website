# ADR 0014: Turntable model card previews

- **Status:** Accepted in the 3D feature branch.
- **Date:** 2026-11-26.
- **Plan:** [Specimen 3D viewer](../plans/3d-specimen-viewer.md).
- **Amends:** [ADR 0013](0013-model-catalog-and-independent-scans.md).

## Context

The owner asked for Sketchfab's hover preview on 3D cards. Moving the cursor across a thumbnail turns the skull without opening the viewer. We inspected Sketchfab's production bundle and API on 2026-11-26.

Sketchfab shows a staged progress bar at 10%, 50%, and 100% rather than real progress. It debounces the first pointer movement for 500 ms. It then calls an API to choose a horizontal JPEG strip, accepted only within ±25% of a 400 px target height. Each strip has 15 frames at 24° steps, for example 9600 × 360 and 249 KB. The frame is the pose at entry plus `floor(15 × Δx / width)`, and CSS `background-position` wraps it.

The weaknesses we found:

- 24° steps feel coarse.
- The strip framing differs from the thumbnail, so the preview fades in over a different image.
- The skull fills only a small part of the frame.
- Each hover needs an extra API call.
- Strips can be up to 19,200 px wide.
- Touch, keyboard, and data-saving preferences are not handled.

We also considered a live WebGL mini-viewer for each card. We rejected it because it would ship the renderer and a model download to catalog pages. That breaks ADR 0011's geometry fidelity and ADR 0012's viewer-only decoder CSP. Video scrubbing was also rejected, because seeking compressed video is unreliable and every frame would need to be a keyframe.

## Decision

- Each model may declare one `turntable` sheet beside its poster. The sheet is a 6 × 6 WebP grid of 36 frames at 10°, each 600 × 348. Its path is `/media/models/{modelId}-turntable.webp`. The declaration records the layout, byte count, and SHA-256. Content builds verify those values and check that metadata has been stripped.
- `pnpm models:turntable` renders every frame from the real viewer scene with its default appearance. It uses one shared camera for every model: 20° anterior-oblique of lateral, 12° elevation, and the viewer's 35° lens. The skull turns about the vertical axis through its centre. Lights stay fixed, as on a physical turntable. The camera distance comes from surface samples across all 36 angles, so the skull never changes size and the combined silhouettes stay centred. Frame 0 also becomes the poster, so every model poster uses the same view. Captures fail if any frame loses its lit surface.
- The capture hook exists only for local draft-preview records. The build rejects draft preview on Vercel.
- Cards use one small client island to scrub the sheet. The server-rendered poster stays visible until the pointer has moved half a frame, so the swap is seamless. Frames are drawn on a canvas from the exact sheet region, which avoids bleed from neighbouring frames. The URL is same-origin and versioned by hash, so no API call or CSP change is needed.
- Interaction:
  - Mouse and pen hovers wait 140 ms before downloading.
  - The progress bar shows real byte progress, or an indeterminate state when the size is unknown.
  - A horizontal touch swipe turns the skull, suppresses navigation, and leaves vertical scrolling intact through `touch-action: pan-y`.
  - Arrow keys turn a focused card, and Escape or blur restores the poster.
  - Hover loading is skipped when Save-Data is requested.
- The compressed sheet is cached for the page. The decoded bitmap is released 10 seconds after its last use.

## Consequences

Catalog browsing still downloads no model bytes, renderer, or decoder. A hover costs about 200–320 KB once per page. A new or re-oriented model needs another `models:turntable` run against the local preview, and nothing may edit files during the capture, because a reload would dispose the textures. The command replaces the manual `models:poster` step, which could no longer keep the poster identical to frame 0.

## Home amendment (2026-12-18)

Home uses a transparent still and a separate 72-frame full-turn sheet. The focused scan uses this sheet with the catalog turntable controls. For automatic motion, fading between views 5° apart produced double edges and visible jumps. As of 2026-12-19, render each half of the 120° sweep separately at 0.5° intervals. Decode the first half on demand and preload the opposite half on the return trip. Blend adjacent views on each animation frame. Mesh and decoder downloads begin with Load 3D. Vary the resting yaw so that models face into the composition.

## Home amendment (2026-12-28)

The owner saw WindowServer use 70–100% of a processor core while Home was open, falling when the field was paused. Measurements in Chrome on that Mac (Intel, integrated graphics, Retina display) showed that WindowServer pays for each screen update, however little of the picture changed. One moving skull at 60 updates a second cost as much as all sixteen. Removing the filters, the drift or the turning scans one at a time changed nothing there. The filters did cost the graphics chip, because they ran again for every frame at full screen size.

- One clock moves the turning scans and the drift in the same frames, 30 times a second. The nearest skull moves less than half a CSS pixel per frame. Smaller scans redraw less often, and the drift moves every second frame.
- The drift is written straight to each layer's transform. Moving paused CSS animations instead made Chrome rebuild its layer list on every frame.
- Photographs are filtered once, inside their moving layer. A turning scan applies the filter once to each small view.
- The sweep has four AVIF sheets of 30° instead of two WebP sheets of 60°. Quality 55 is slightly closer to the lossless render than the earlier WebP was, at about two thirds of the size. A sheet loads about three seconds before it is needed. Browsers without AVIF keep the still image.

| In the foreground, share of one core | Before | After | Paused |
|---|---:|---:|---:|
| WindowServer | 62% | 42% | 17% |
| Chrome's graphics process | 34% | 18% | 4% |
| The page | 14% | 11% | 5% |

At 20 updates a second WindowServer used about 10 points less than at 30, and 15 gave nothing further.
