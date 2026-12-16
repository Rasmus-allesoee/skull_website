# ADR 0020 — Shareable comparison edits

**Status** Accepted 2026-12-15. Amends [ADR 0010](0010-calibrated-multi-view-comparison-workbench.md) for per-view transforms, opacity and link state.

## Context

The owner needs to align different views independently and share the resulting comparison. The former subject opacity control applied to every view. A preset alone could not reproduce a freehand arrangement.

## Decision

Keep the shared millimetre scale and camera. Each view may translate, stack and rotate rigidly about the centre of its visible subject. Preserve the reviewed span, aspect ratio and original media. Use the same centre for flipped photographs, hit paths, the selection outline and exported pixels. Rotate the visible bounds for layout and fitting. A drag or keyboard move switches to Custom. Later additions preserve existing world positions.

Copy link extends the version 1 query with an optional `field` parameter. Each semicolon-separated entry contains the subject ID plus a colon and view token, then comma-separated world x and y to hundredths and integer stacking order. An optional tail stores opacity, degrees, exposure, white balance, contrast and saturation in that order. Accept one complete validated set for the selected views. Recover a malformed layout with a warning and fit the valid analytical selection. Fit the camera on the receiving device. Older links remain valid.

## Alternatives and consequences

Short links with transient transforms lose alignment. Including the camera would reproduce device-specific clipping. The owner selected longer links that preserve the work while keeping zoom local. Image adjustments are reversible display aids. Exposure and warmth operate on rendered sRGB channels. They have no effect on measurements or CSV. PNG exports apply the same colour matrix and rotation. Review the format before adding transforms or changing the ten-view limit.
