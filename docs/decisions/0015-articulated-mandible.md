# ADR 0015: Articulated mandible

- **Status:** Accepted in the 3D feature branch.
- **Date:** 2026-11-27.
- **Plan:** [Specimen 3D viewer](../plans/3d-specimen-viewer.md).
- **Amends:** [ADR 0011](0011-specimen-3d-viewer-and-free-delivery.md) and [ADR 0014](0014-turntable-model-card-previews.md).

## Context

The red fox scan of SPEC-0018 is the first model with separate parts. Its GLB contains two glTF nodes: the cranium (node 0, 750,000 triangles) and the paired mandibles (node 1, 756,432 triangles). Each has its own 8192 × 8192 JPEG texture, and the mandible is stored articulated, in occlusion. The owner asked for visibility toggles and a realistic way to open the jaw.

A canid temporomandibular joint behaves essentially as a transverse hinge. Rotating the mandible about the axis through both condyle centres is therefore an anatomically faithful approximation. The two meshes can be animated without changing any geometry.

## Decision

- A model may declare `articulation`: the skull and mandible glTF node indices, the two condyle centres (`hinge`) in source scene-root space, the maximum opening in degrees, and a provenance note. The schema rejects identical nodes and coincident condyles. Models without it are unchanged.
- At load, the viewer reparents the mandible under a pivot at the hinge midpoint. The source transform is preserved exactly at 0°. The opening direction is derived from the geometry: positive rotation moves the mandible ventrally, whatever order the condyles are listed in.
- Settings gain a **Skull parts** group, shown only for articulated models. It holds Show skull, Show mandible, and a Jaw opening slider from 0° up to the declared maximum (the owner chose 45°). The slider is disabled while the mandible is hidden, and the group resets as a unit. Surface picking ignores hidden parts. Posters and turntables use the closed, complete default.
- The fox's values were derived from the geometry and are marked for owner review:
  - **Orientation:** −90° about Y plus a 2.6° principal-axis symmetry correction.
  - **Condyle centres:** the condylar heads where the mandible meets each glenoid fossa. They are symmetric, 0.735 units (about 49 mm) apart.
  - **Scale:** the recorded 164 mm skull length across the cranium's anterior–posterior extremes. The mandible's own extent gives a scale within 0.6% of the recorded 120.77 mm mandible length.

## Consequences

Visitors can inspect the cranium and mandible separately and see occlusion and gape without a second asset. Opening is a single-hinge approximation. It does not model condylar translation or the asymmetric movement of the two hemimandibles. A future model with differently segmented parts needs its own declaration and review, not inferred node roles.

## Bird amendment (2027-01-01)

The northern gannet of SPEC-0011 is the first bird with separate parts. A bird's lower jaw has no condyles. It hangs from the quadrate, a separate bone on each side of the skull, whose condyles sit in a hollow of the mandible. The declaration keeps the same fields, and `hinge` names the two quadrate joints.

- **Hinge.** Candidate axes were tested on the meshes from 5° to 45°. The chosen one lies in the rear part of each quadrate foot. The bones stay within 0.2 mm of contact and never overlap more than the 1.0 mm they already overlap in the scanned, closed pose. An axis in the middle of the joint pushes them up to 2 mm into each other.
- **Limit.** The 45° maximum is shared with the mammals. It is a display setting, not a measured gape.
- **Not modelled.** A living bird also lifts its upper bill slightly and swings the quadrate. The scan is one rigid cranium, so only the mandible moves.
- **Wording.** The jaw hint names both jaw joints, which is true for both classes.
