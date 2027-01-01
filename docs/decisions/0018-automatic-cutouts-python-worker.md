# ADR 0018: Automatic cut-outs in a pinned Python worker

- **Status:** Accepted. The owner approved the model download and the failure policy on 2026-12-05 (Gate 4 of [the specimen submission plan](../plans/specimen-submission-system.md), decisions Q3–Q5).
- **Date:** 2026-12-05.
- **Owners:** Project maintainer.
- **Relates to:** [ADR 0016](0016-reviewed-community-specimen-submissions.md) (reviewed submissions), whose processing step this fills in.

## Context

The site shows every specimen photograph as a transparent cut-out on a charcoal stage. Most contributors cannot make cut-outs, so processing must remove backgrounds automatically (plan section 6.1). The Gate 4 benchmark (plan section 17) scored a classical colour key and five learned models on 28 of the owner's photographs against the owner's own cut-outs. It weighted the outline and removed bone most, as the owner asked.

- BiRefNet Dynamic, the model the owner already uses to mask 3D turntable photos, runs at up to 2,304 px per side with the photo's aspect kept. It is published only as PyTorch weights with model code (MIT), not as ONNX. On the 18 aligned photos it kept 96% of thin bone (worst photo 89%) against 88% (70%) for BiRefNet general, the best ONNX model, for an equal outline and a lower edge error.
- The ONNX exports (BiRefNet general and lite, BEN2) run at 1,024 × 1,024 px with the photo stretched.
- Every model keeps glass-plate reflections and stands as foreground. No model is small enough for a live preview in the browser.

The repository is TypeScript. Its only other runtime is Node.js, and the content build must never depend on processing.

## Decision

1. **Models.** BiRefNet Dynamic makes the cut-out. BiRefNet lite is the second opinion whose disagreement flags an uncertain outline. Both are pinned by revision or release and SHA-256 in `scripts/submissions/cutout/models.json`.
2. **A Python worker for inference only.** `scripts/submissions/cutout/worker.py` loads the models and writes one probability plane per photo and model. The checks, the owner's policy and image writing stay in TypeScript: the pure `src/domain/submissions/cutout.ts` and `scripts/lib/cutout.ts`. The hosted workflow will reuse them.
3. **Pinned, ignored environment.** `pnpm submissions:cutout-setup` creates a Python 3.10–3.12 virtual environment in ignored `.staging/cutout-env` from `scripts/submissions/cutout/requirements.txt`. PyTorch comes from CPU-only wheels, and 2.2.2 on macOS, the last version with Intel Mac builds. Models go to ignored `.staging/cutout-models`, verified by checksum, and are downloaded only with `--download`. Nothing of this is a Node dependency, and the build, `pnpm check` and CI never need it.
4. **The owner's policy (2026-12-05).**
   - A clean cut-out is used as is.
   - An uncertain outline on a dark background gets the rough edge automatically: both models' union, widened 4 px at 2,048 px.
   - Extra objects in the cut-out (something at the frame's edge, a reflection), or an uncertain outline on a light background, ask for a new photo with a specific tip. The owner can still accept the cut-out as is, with the rough edge, or cut at the mirror line.
   - Nothing flagged is published without the owner seeing it. In package mode, ingest writes a review sheet and stops on a cut-out that needs a decision.
5. **Provenance.** The media declaration records `cutout_source: "automatic"` and `cutout_method` as `birefnet-dynamic@2803060`, `birefnet-dynamic-rough@2803060` or `birefnet-dynamic-reflection-cut@2803060`.

## Amendment: packages after the Intel Mac (2027-01-01)

Decision 3 pinned PyTorch 2.2.2 on macOS, and with it transformers 4.49 and NumPy below 2, because the owner's Mac was an Intel one. All work now happens on an Apple silicon Mac, so macOS, Linux and Windows share the same versions: PyTorch 2.16.0, torchvision 0.29.2, transformers 5.27.1, NumPy 2.6.0, timm 1.0.32, kornia 0.9.2 and ONNX Runtime 1.32.0. They need Python 3.12–3.14, and an Intel Mac can no longer make cut-outs. The models, the worker and its settings are unchanged.

Results on the owner's M5 Pro, old and new versions on the same Mac:

- **Dynamic** on six photos covering the oblique, lateral, frontal, dorsal and mandible views, and **lite** on all 28 benchmark photos: no pixel's probability differs by more than 1 of 255, and no pixel changes side of the outline.
- The scores against the owner's own cut-outs and the production checks' verdicts are equal to four decimals on the six photos, including two reflections and an uncertain outline.
- The whole ingest path (`cutOutPhotos`, with the trim) gave the same verdict and trim on a fox photo. It ran with network access denied, so the packages need none.
- Dynamic took about 15–20% longer per photo (22 s against 18 s on one photo run alone); lite took the same, about 3 s. Peak memory was 24 GB for both on this Mac.

pip picks the `+cpu` builds on Linux for Python 3.12, 3.13 and 3.14.

### Both models in 8 GB

GitHub's private Linux runner (2 vCPUs, 8 GB) froze on a large photo. Dynamic's detailed pass and the lite model each needed about all of the runner's memory, and both stayed loaded together. The old packages were not run there on a large photo, so they may or may not have needed less. Now:

- **One process per model,** so the second starts with the first one's memory free.
- **Dynamic works in pieces.** The worker takes the attention windows, the deformable convolutions and the last enlargement a part at a time. The largest amount of working data fell from 5.9 to 2.0 GB on a 2,304 × 1,984 px pass. The model and the resolution are unchanged. At full size, at most 2 of 2.8 million pixels differ, by 1 of 255, and no outline changes (four photos).
- **Lite runs without ONNX Runtime's memory arena, memory pattern and graph optimizations.** No pixel differs by more than 1 of 255 on all 28 photos.

On the runner, three photos in one job then took 206, 265 and 245 s with Dynamic and 22 s each with lite, under a limit of 7 GB of memory. One of them was stretched to the largest possible pass, 2,304 × 2,304 px. All three were clean and scored the same as on the Mac. The peak was 6.9 GB with up to 0.4 GB swapped, so there is little room left. Test a change to the worker, the models or these packages on that runner before merging it.

Limiting the detailed pass to 3.7 megapixels was tried first. It was not enough by itself, and it slightly changed 11 of the 28 cut-outs.

The old versions carried 28 of the repository's security notices. The new ones carry one: Pillow's ImageMath (GHSA-rr9w-vmjp-9cg9) has no fixed release, and neither the worker nor its packages call that module.

Upgrade these packages together and repeat this comparison. Dependabot proposes them one at a time and writes `+cpu` for macOS, which has no such build, so its pull requests for `requirements.txt` are not merged.

## Consequences

### Positive

- The cut-out the owner already trusts for 3D masking publishes specimens too, with the thin bone the owner cares most about.
- The weights come straight from the author's pinned revision; nothing derived has to be hosted.
- Policy and checks are unit-tested TypeScript, shared by package mode and the future hosted workflow.

### Costs and constraints

- A second language runtime for one processing step. It is isolated in `scripts/submissions/cutout/`, with exact pins, and never used by the site.
- About 1 GB to set up: PyTorch and the two models (444 MB and 224 MB).
- Dynamic is slow on a CPU: about 2–4 minutes per photo on the owner's 4-core Intel Mac while thermally throttled. Planes are cached per photo, so a re-run after a decision does not run the models again. GitHub's Linux runners are expected to be faster; Gate 5 measures them.
- The model code (`birefnet.py`) runs from the pinned revision with `trust_remote_code`. It was read before first use: no network, file or process access beyond PyTorch. A revision change needs the same review.
- The Linux and Windows requirement pins (PyTorch 2.7.1 CPU wheels) are untested until Gate 5 runs the worker on a GitHub runner.

## Alternatives considered

- **BiRefNet general in `onnxruntime-node`:** one runtime and faster per photo, but it lost more thin bone than Dynamic on the benchmark. The runtime package is 247 MB for every platform, which every install of the repository would carry.
- **Export Dynamic to ONNX:** would need a fixed input size, custom export of its deformable convolutions, and a place to host a derived 444 MB file.
- **A hosted background-removal API:** sends contributors' photos to a third party, costs money per image, and excluded models (BRIA RMBG) have non-commercial licences.
- **Refuse every flagged photo, or always use the rough edge:** the owner chose the per-case policy instead (plan section 16, Q4).

## Review triggers

- Gate 5 measures processing time or memory on GitHub's runners beyond the workflow's limits.
- A model with an ONNX or browser build matches Dynamic's thin-bone and outline scores.
- The checks flag more than the owner accepts in review, or miss failures the owner finds.
