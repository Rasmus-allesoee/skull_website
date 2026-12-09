# ADR 0019: A checking model in the form, and cut-outs trimmed to it

- **Status:** Accepted. The owner chose photo checks in the browser before Submit (Q6) and approved `onnxruntime-web` on 2026-12-06; the trim (Q8) was left to the agent, who adopted it on the benchmark's evidence (plan section 16).
- **Date:** 2026-12-06.
- **Owners:** Project maintainer.
- **Relates to:** [ADR 0016](0016-reviewed-community-specimen-submissions.md) (reviewed submissions) and [ADR 0018](0018-automatic-cutouts-python-worker.md) (automatic cut-outs), which this extends.

## Context

Most contributors photograph a skull on a background. The form could judge sharpness, exposure, framing and the cut-out only for transparent uploads, because those checks need the skull's outline, and the border-colour estimate also took in stands, glass plates and cloth (plan section 17, 2026-12-02). Problems therefore surfaced in processing, after submission and often days later at review, when a contributor may no longer act on them. The owner asked for contributors to fix everything while filling in the form, then submit with nothing more to do.

BiRefNet Dynamic, which makes the published cut-out, takes minutes per photo on a CPU and is published only as PyTorch weights (ADR 0018). Running it when a photo is added would take about 3–5 minutes a photo on GitHub's free 2-vCPU runners for private repositories, store photos before the person decides to submit, and spend the Actions budget on abandoned drafts. Every BiRefNet model also keeps glass-plate reflections and stands, which caused most requests for a new photo.

## Decision

1. **A checking model.** u2netp (U-2-Net's small variant, 4.6 MB, Apache-2.0 weights converted to ONNX by rembg, MIT) is committed at `content/submissions/checker/u2netp.onnx` and pinned by SHA-256 in `rules-config.json` (`photos.checker`). It runs at 320 × 320 px in two passes: the whole photo, then the subject's crop.
2. **One runtime, one implementation.** `onnxruntime-web` (MIT) runs it in the form's photo worker (WebAssembly, one thread) and in Node for processing. The pure `src/domain/submissions/checker.ts` holds the steps and decisions; the form and `scripts/lib/checker.ts` only supply pixels and run the model.
3. **In the form.** The checker's outline replaces the border-colour estimate, so the photo-quality rules and MEAS-PHOTO run before Submit on photos with a background (`quality.mask` `model`). Its broad outline (probability 0.1, widened 8 px at 2,048) is the most a trimmed cut-out can keep, and the cut-out's edge and reflection checks on it warn before Submit through IMG-CUTOUT. The browser's outline is never published; processing recomputes everything.
4. **Trim in processing.** Both BiRefNet masks are cut to within 16 px of the broad outline, then detached pieces less than 10% inside the checker's core are dropped. A trim that would remove more than 30% of the cut-out is refused (reason `subject`) and a person decides. The method string names the checker: `birefnet-dynamic-u2netp@2803060.309c846`.
5. **Delivery.** The model is copied into `public/submission-checker/` at build time, and webpack emits the runtime's WebAssembly file with a content hash; both load only when a photo with a background is added on `/contribute/submit`. The route's CSP and the photo worker's script (`photo-analysis.<hash>.js`, whose response sets the worker's own policy) gain `'wasm-unsafe-eval'`, as the 3D viewer's decoders do; no other script does.

## Consequences

### Positive

- Contributors see sharpness, exposure, framing, stand and reflection problems within seconds of adding a photo, while they can still retake it.
- On the 28 benchmark pairs the trim lost no bone or thin bone and cut the photos that need a new one from 12 to 5; the form's check agreed with processing's verdict on all 28 (plan section 17).
- Photos stay on the device until Submit, and the checks cost no server time.

### Costs and constraints

- About 7 MB to download once per browser (the model 4.6 MB and the runtime 2.4 MB compressed), and about 2 s per pass on one thread of the owner's Mac, so a few seconds per photo. Phones are slower; the plan's limit is 15 s a photo, to be confirmed on a real phone.
- `onnxruntime-web` adds about 145 MB to `node_modules` (every variant), not to the site.
- The checker sees 320 px, so it is for checks and trimming only. A hairline remnant can still trip the reflection check after trimming (the hare lateral on glass); the owner then decides, as before.
- Agreement between the form and processing relies on the same model and steps; browser and Sharp resizing differ slightly.

## Alternatives considered

- **Dynamic at upload time** on GitHub runners, Vercel functions or a GPU service: too slow on free runners, photos stored before submission, budgets spent on drafts, or a new paid processor of unreviewed photos.
- **BiRefNet lite in the browser** (82–115 MB quantized or half-precision): over the plan's 50 MB limit, and even at full size it disagreed with Dynamic on reflections.
- **One pass of the checker:** half the time, but its outline was less accurate and its verdict agreed with processing on 25 of 28 photos instead of 28.
- **A tighter trim** (core outline within 8 px): removed more background but cut 2.3% of a gull's bill.

## Review triggers

- The checker takes over 15 s a photo on a mid-range phone, or the form's warnings disagree with processing in practice.
- A smaller or faster model matches u2netp's agreement with processing.
- The trim removes bone on a real submission.
