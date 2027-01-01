# Specimen 3D viewer implementation plan

**Status:** Approved by the owner on 2026-11-13 and implemented on `agent/specimen-3d-viewer`. On 2026-11-30 the owner authorized the free Cloudflare host; the first five models were published then (section 17.13). The domestic cat and harbour seal bring the total to seven (section 17.14). Real-device GPU acceptance remains open.

**Created:** 2026-11-12. **Last reviewed:** 2026-11-21.

**Pilot:** European hare, `SPEC-0007`, linked to `TAX-0007`.

**Accepted architecture:** [ADR 0011](../decisions/0011-specimen-3d-viewer-and-free-delivery.md), [ADR 0012](../decisions/0012-inline-specimen-3d-and-model-discovery.md), and [ADR 0013](../decisions/0013-model-catalog-and-independent-scans.md).

## 1. Purpose, authority, and approval boundary

Add a high-quality, extensible 3D inspection experience to Skull Collection. The owner's carefully prepared scans are the exhibits. Website delivery must preserve that work, provide rich inspection controls, remain free to operate, and avoid slowing ordinary photographic browsing.

This plan synthesizes the owner's [3D planning feedback](../../agent_context/3d_model/prompt_3d_planning.md) and the preceding discussion. The prompt is local context; this maintained plan owns the approved implementation and its execution evidence. The owner approved implementation on 2026-11-13. Canonical contracts now describe the feature-branch implementation; public availability remains gated by verified asset publication. The released v1.1.0 does not gain a public model merely because the local viewer is implemented.

The owner sent the initiation prompt on 2026-11-13, authorizing local implementation and checks. It does not itself publish models, create a paid service, authorize charges, land a pull request, or deploy production. The original planning task created documentation only. Implementation activity and current external boundaries are recorded below.

### 1.1 Owner constraints and how they affect the design

| Owner direction | Implementation commitment |
| --- | --- |
| Preserve the quality already selected through extensive Metashape experiments | Keep uploaded geometry unchanged by default. No arbitrary triangle budget, automatic decimation, repair, smoothing, or rebaking |
| Prefer one high-quality model per specimen | One active logical model revision and one published primary geometry; no Standard/High detail switch or automatic LOD in the initial release |
| Obtain evidence before reducing quality | Start with the full mosaic pilot. Benchmark loading/rendering before proposing a quality intervention |
| A modest loading wait is acceptable | Prioritize visual fidelity; do not promise a universal one-second load time |
| Prefer flexible architecture with room for advanced controls | Use Three.js through React Three Fiber, with modular scene, material, lighting, effects, controls, and calibration boundaries |
| Extra controls are valuable | Provide expandable Appearance, Lighting, Effects, and Display settings. Group options for usability; do not use minimalism to justify missing capability |
| Camera presets are optional | Put named views in a compact optional menu, not a persistent strip of large buttons |
| Wheel/trackpad zoom matters | Treat wheel, trackpad scroll/pinch, pointer, and touch as primary controls, with accessible button/keyboard alternatives |
| Operation must be completely free | Use free static asset delivery without a paid subscription, usage-billed storage, purchased domain, or billable runtime |
| Models arrive unscaled and may be misoriented | The maintainer/agent performs orientation and measurement-linked scale calibration through local maintenance tooling |
| Source quality is already reviewed by the owner | Do not introduce a repeated source-anatomy approval exercise or mandatory repair/defect inventory |
| Mosaic texture is now the preferred pilot | Start with the new mosaic GLB; retain natural/EXT exports only as private comparison sources |
| Keep this plan current during implementation | Revise decisions and status as discoveries occur; record alternatives and evidence rather than leaving contradictory instructions |

### 1.2 Scope of the first implementation

Include one reusable viewer, one specimen integration, full-quality pilot delivery, texture switching, freely adjustable lighting, postprocessing controls, optional diagnostic display modes, agent-operated orientation/scale maintenance, free hosting preparation, accessible fallbacks, production-policy verification, and onboarding documentation for future specimens.

Future extensibility includes clipping planes, picking/annotations, measurement tools, multi-model comparisons, additional render backends, and alternative asset hosts. These are architectural extension points, not features implicitly promised in this first implementation. Do not build a generic plugin framework, public admin application, database, or backend to anticipate them.

The owner later added model-only filtering and the 3D catalog. Sections 17.3 and 17.6 record the expanded scope. Public downloads and augmented reality remain deferred. Sections 17.9 and 17.14 cover jaw articulation. Public assets are technically retrievable and existing reserved rights apply.

## 2. Evidence from the supplied files

Read-only inspection on 2026-11-12 parsed the GLB JSON, mesh accessor counts, embedded JPEG headers, and file hashes. It did not decode/render the meshes or measure browser performance.

All three files are under `agent_context/3d_model/models/`. File names below are exact source identifiers, not proposed public URLs.

| Source suffix after `hare_1_3m_high_ultra_ref_high_ref_0.10_smooth_blender_coordinates_` | Bytes | Decimal MB | MiB | Required geometry extension |
| --- | ---: | ---: | ---: | --- |
| `mosaic_tex_rotation.glb` | 19,715,204 | 19.72 | 18.80 | `KHR_draco_mesh_compression` |
| `natural_full_tex_rotation.glb` | 27,036,688 | 27.04 | 25.78 | `KHR_draco_mesh_compression` |
| `natural_full_tex_rotation_meshopt.glb` | 63,286,116 | 63.29 | 60.35 | `EXT_meshopt_compression` |

The mosaic source is approximately 19.7 MB here, rather than the approximately 17 MB mentioned in the brief. This inventory is the reproducible baseline.

All contain one mesh primitive and 2,999,496 triangles, with positions, normals, and UV coordinates. The two Draco files each report 2,137,192 vertices; the EXT export reports 2,126,558. Each has one nonmetallic material, one base-colour JPEG, no normal map, and an existing node rotation.

| Texture | Dimensions | Embedded JPEG bytes |
| --- | --- | ---: |
| Mosaic | 8192 × 8192 | 8,026,391 |
| Natural, both exports | 8192 × 8192 | 15,347,870 |

The mosaic export's saving is overwhelmingly in the JPEG, not a lower image resolution or fewer triangles. Image content/compression can change JPEG size substantially. Its compressed geometry payload is approximately the same size as the natural Draco export. Counts do not prove identical decoded geometry: the compressed payload hashes and stored rotations differ. Do not assert exact mesh equivalence without decoding/comparing it.

Pilot source SHA-256:

```text
87e91f734e73936ac506157fa235d941a112eda19b640b5ce55aa5414de9b5a4
```

Comparison source SHA-256 values:

```text
natural Draco: ba2d7fe076a69e8d9442899f26bdcd12cb4b069cea01c80de6037b2b918f313f
natural EXT:   1b6731419bced84328f2bf26b8baf367cb71d206b6f201dbacabf368352c9c17
```

The canonical specimen record currently provides `skull_length_mm = 98`, status `measured`. This supplies a calibration reference, not evidence that the exported coordinates are already millimetres or that the model is a metrology-grade reconstruction.

## 3. Core decisions and reasons

### 3.1 Three.js with React Three Fiber

Use Three.js as the graphics engine, stable React Three Fiber as its React integration, and `postprocessing` through its compatible React integration. Use the shared centred-orbit and Auto Depth controller and procedural RoomEnvironment. The viewer uses three-mesh-bvh for full-resolution surface picks. The spatial index stays local to the loaded model and adds no transfer to the model package.

`<model-viewer>` is capable and itself uses Three.js. It is not intrinsically lower visual quality. It was a sensible option for a narrower control surface, but the owner's preference for direct lighting, diagnostic modes, postprocessing, and future inspection tools favors owning the scene and rendering pipeline. Three.js gives us direct access to cameras, lights, materials, picking, clipping, and geometry without depending on a higher-level component's exposed API.

React Three Fiber reduces manual lifecycle integration with the existing React site while keeping Three.js objects accessible. Use its stable React-19-compatible line (v9 at research time), not the v10/WebGPU alpha. Pin compatible exact versions after checking the current release metadata and peers. The plan does not authorize unrelated React/Next upgrades or forcing dependency compatibility.

Use WebGL2 for the first supported renderer because the selected controls and postprocessing stack have an established compatible path. WebGPU remains a possible future backend; it is not a condition for viewing a specimen. Keep rendering-specific code out of domain manifests so that changing backend does not require rewriting collection records.

Do not install competing full viewer frameworks or a second independent Three.js version. Import only required helpers; measure the resulting route chunks instead of assuming that package-level tree shaking removes everything.

### 3.2 Dedicated inspection, inline gallery access, and catalog discovery

Create `/species/{taxonSlug}/specimens/{specimenId}/3d` for published specimens with a published model. Pilot URL:

```text
/species/european-hare/specimens/SPEC-0007/3d
```

The specimen gallery places `Explore in 3D` beside the view count and an interactive model thumbnail after the lateral view. Activating its turntable preview creates the shared renderer in an isolated same-origin document, with the full inspection toolbar and on-demand settings. The heading action links natively to the dedicated viewer. Ordinary photo browsing creates no frame. Catalog cards add exact-specimen model links beside Compare. In `models=1`, both result modes use the model render as the card image and a native viewer link as the primary action. The gallery action resolves to the currently selected physical specimen. The [complete 3D catalog](../decisions/0013-model-catalog-and-independent-scans.md) adds independent scans from published taxa with specimen records pending.

The child route keeps specimen identity, breadcrumbs, a return link, and the static poster in server-rendered HTML. Credits/statistics and navigation instructions are available through compact Model Info and help dialogs; the owner rejected permanent caption/instruction rows in feedback 1. Its large interactive stage is the route-local client island. Photo inspection stays photo-only; the model is a distinct gallery entry, and existing measurement data/URLs remain unchanged. Exhibit headings are 30% smaller and sit closer to breadcrumbs per feedback 2.

Use native document navigation across the viewer boundary. Like the existing map route, the 3D document needs its own CSP. A client-side transition can retain the previous document's stricter CSP and block workers/WASM/external assets. Keep entry and return navigation deliberate and test the first click from a freshly loaded ordinary page.

Catalogs and galleries use small rendered WebP posters for discovery. Catalog cards scrub a 36-frame turntable sheet whose frame 0 is the poster (section 17.8, ADR 0014). Home uses a lightweight static composition of two viewer renders that illustrates rotation and close inspection. Model bytes, the renderer, decoders, effects, and the environment remain behind viewer activation.

### 3.3 One logical full-quality model

The first browser benchmark uses the uploaded mosaic GLB with its full triangle count and original JPEG. Preserve this exact baseline as an immutable source. The published version may use an equivalent delivery package and an approved texture conversion; it does not gain automatically decimated geometry.

One logical model can consist of a GLB, or a glTF entry plus external binary/texture resources. Multiple resource files are not separate quality levels. One manifest and one active revision keep onboarding simple.

### 3.4 Free static delivery, separate from the application

Use Cloudflare **Workers Static Assets on Workers Free, in asset-only mode**. Despite the product name, this plan adds no custom request-processing Worker script. Wrangler emits its platform-standard no-op 404 stub internally; valid files use static asset delivery, with no application API or billable binding. Use the included `workers.dev` hostname; buying a domain is unnecessary. Keep the main Next.js application on its existing host.

Official documentation rechecked on 2026-11-13 states that static asset requests are free and unlimited, asset storage has no additional cost, and Workers Free allows 20,000 files per deployment version with a 25 MiB individual-file limit. These are provider terms and limits, not a promise of perpetual unlimited service. Recheck before provisioning and publication. Never enable a paid plan or attach a billable fallback to preserve availability.

The 18.80 MiB mosaic GLB fits the current individual-file limit. The natural 25.78 MiB GLB does not. For future oversized GLBs, first separate geometry and textures into a normal glTF resource package when each resource fits. This preserves quality. Do not arbitrarily split a GLB into nonstandard network chunks. If a single resource remains oversized, record the exact obstacle and propose a compatible packaging or approved texture intervention; do not silently purchase storage or reduce the model.

Vercel Blob and R2 are not the selected baseline. Their free allowances do not provide the same simple assurance against usage-billed storage/transfer paths. A small pilot could live in the application's static directory, but committing every large model to application Git history and increasing application-host traffic is a poorer long-term fit for this collection.

## 4. Visitor experience and visual design

### 4.1 Desktop composition

Use the existing Newsreader/IBM Plex Sans typography, charcoal museum surfaces, bone-colour text, brass interaction accents, and visible focus styles. Avoid copying Sketchfab's branding or interface.

```text
Breadcrumb                                  Back to specimen
European hare · SPEC-0007                    3D model

┌─────────────────────────────────────┬────────────────────┐
│                                     │ Appearance         │
│            Skull viewer             │ Lighting           │
│                                     │ Effects            │
│                                     │ Display            │
├─────────────────────────────────────┴────────────────────┤
│ Texture   Reset   − / +   ⛶   ⚙   Help   Model Info       │
└──────────────────────────────────────────────────────────┘
Help and model facts open on demand; no permanent caption.
```

The sketch describes hierarchy, not a fixed pixel layout. Feedback 1 enlarges the stage, using the vertical space previously lost to a conservative laptop height and permanent caption/help rows. Feedback 5 makes the desktop stage taller still: scrolled to, the stage and toolbar fill the screen below the subtitle line, so the stage is the viewport height minus 8.5rem, kept between 24rem and 65rem. The compact toolbar remains directly below it, and the local calibration inspector may fall below the fold. Settings start closed on both viewer surfaces. Use one continuous viewing surface; controls must not obscure anatomy or require a long page scroll to reach Reset.

### 4.2 Mobile composition

Keep the normal gallery model canvas as tall as the photographic stage, with a separate row of seven labelled icons. On narrow viewers the closed-by-default settings open below the toolbar as a fixed-height tabbed panel: one row of group icon tabs with the close button, a caption naming the selected group beside its reset, and that group's controls in two compact columns (three when space permits). Only the controls scroll. During fullscreen use the same narrow layout with a viewport-relative panel cap. The desktop settings remain a right-side overlay. Respect safe-area insets and preserve a labelled exit control.

Support the browser Fullscreen API where available and an in-page expanded stage where it is unavailable, including affected iOS browsers. Do not promise identical native fullscreen behavior everywhere. Restore prior focus and scroll position on exit.

### 4.3 Loading and failure states

Show a small WebP poster with fixed dimensions immediately. A specimen page starts downloading the model only after the visitor selects the 3D thumbnail or opens its `#specimen-3d` link. On the dedicated route, an explicit `Load 3D model · {size}` action activates the renderer and asset request, making data usage intentional. A shared viewer link lands on that same useful static state. There is no autoplaying network-heavy gallery.

Distinguish downloading, decoding/preparing, and ready. Show byte progress only when the response provides trustworthy totals; do not present download completion as complete rendering. Do not fabricate progress or fail after an arbitrary short loading timeout. A long-load message can offer the photographic record while loading continues.

Provide retryable network/decode errors, missing-asset handling, unsupported-WebGL2 fallback, and context-loss recovery. Context restoration may require reloading the same asset. Keep the poster, names, and specimen link available throughout.

## 5. Controls and inspection capabilities

Extra controls are part of the intended experience. Progressive disclosure organizes them; it must not be used to avoid implementing the agreed capabilities.

| Surface | Initial capabilities | Defaults / semantics |
| --- | --- | --- |
| Primary bar | Original texture toggle (pressed) against the default photographic texture, Reset view, Auto Depth, fullscreen and Settings icons, help icon, Model Info | Accessible names/tooltips remain; keyboard and touch usable |
| Camera | True perspective/orthographic selection, 1–179° vertical FOV, single-tap zoom, Reset camera | Perspective 35° initially; 180° is excluded as a singular projection; changing projection retains apparent scale and target |
| Appearance | Photographic, original texture (unlit), matte surface, matcap diagnostic, normal-direction diagnostic, UV checker; surface colour and roughness | Photographic initially; metalness zero for the skull |
| Lighting | Neutral/studio/raking presets and None (original texture); light azimuth/elevation, key intensity, fill/environment intensity, exposure; Reset lighting | A restrained neutral/studio presentation; no animated lights |
| Effects | Ambient occlusion, contrast, saturation, sharpening, bloom, vignette; individual enable/intensity and Reset effects | Neutral baseline; optional low AO candidate assessed against source; bloom/vignette/sharpening initially off |
| Display | Background colour presets/custom colour, optional wireframe, grid/axes, auto-rotate and speed, drawing resolution | Grid/axes/wireframe/auto-rotate off |
| Views menu | Lateral/opposite lateral, frontal, dorsal, ventral, in the Camera group | Compact and optional; implement only correctly calibrated directions; no permanent large view-button strip |

Diagnostics inspect the existing reconstructed mesh. A matcap is a lookup texture that shades a surface according to its direction, useful for seeing form with consistent shading. Normal-direction colouring maps surface directions to colours. Neither mode creates new geometry or scientific measurements.

Wireframe should show triangle edges, preferably as a selectable material mode rather than a costly double-render overlay. Build any derived edge buffers only when requested, release them when no longer used, and report performance if the 3-million-triangle pilot makes the mode expensive. Grid/axes without calibrated scale remain unnumbered; do not suggest real units where none are verified.

Each group has a reset icon beside its heading, visible whether the group is open or closed, with an explicit accessible name. The icon turns brass while the group differs from its defaults; on narrow panels the group's tab also carries a brass dot. Explanations are not permanent notes: an ⓘ button beside a control opens a popover on hover, click, tap or keyboard. A short line replaces them only where a group is bypassed, for example lighting and effects while Original texture is shown. Group resets affect only that group; Reset display includes drawing resolution and stops rotation. Double-clicking a range, or pressing Delete while it is focused, restores that range to its default. Appearance, Lighting, Effects, and Display keep their names and gain supporting icons. `Reset view` changes only camera position/target, so inspecting a surface does not accidentally erase carefully selected lighting. Preset selection updates its relevant controls together. A modified preset becomes Custom rather than retaining an inaccurate preset label.

Session preferences are local component/session state initially; no account, tracking event, cookie, or server persistence is introduced. Do not serialize arbitrary asset URLs or shader code in shareable state.

### 5.1 Camera, mouse, and touch

- At rotation start use the closest visible triangle beneath the start position. Apply the same rotation to the camera position and orientation to preserve the point’s pixel and avoid recentering on click. Empty-space rotation uses the last surface hit or the specimen centre. Rotation remains free through the underside and small details get finer motion at close range.
- Mouse wheel, trackpad scroll, and pinch zoom toward the cursor or gesture midpoint. Use perspective distance scaling or orthographic magnification with a compensating translation. Background zoom uses a plane at the current inspection depth.
- One finger rotates. Two fingers pinch and pan together. Right-drag and Shift-drag pan with a mouse or trackpad. The canvas owns gesture capture only after activation. Ordinary page scroll and zoom work outside it.
- Capture wheel/pinch only while the activated stage is the deliberate interaction target. Do not install a global wheel preventDefault handler. Preserve ordinary browser shortcuts outside it.
- Keyboard while the stage is focused: arrows rotate, +/− zoom, a documented modifier/action pans, and a reset shortcut returns to the initial camera. Ignore shortcuts in form fields. Tab leaves the canvas normally.
- Camera presets fit the calibrated bounds directly. Auto-rotate is opt-in, pauses on explicit interaction, and stops when hidden or reduced motion requires it.

## 6. Rendering, texture switching, and postprocessing

### 6.1 Preserve source materials

Load glTF physical materials correctly: base-colour textures are colour data, normal/roughness maps are non-colour data. Preserve UVs, texture transforms, mesh normals, sidedness, and colour-space handling. Keep immutable source material settings and scoped runtime material instances so that changing one model's appearance never modifies a cached source or another visit.

The `Original texture (unlit)` mode reuses the source base-colour texture with an unlit material and disables tone mapping, exposure influence, and the composer. This is the source texture on the mesh without added viewer lighting; it cannot remove photographic shadows already baked into it. Settings remain intact for switching back. The UV checker substitutes a small local numbered colour grid, retaining source UV channel/transforms and glTF texture orientation; it bypasses effects and owns/disposes only its temporary texture. Neither mode edits the imported map or geometry.

The `Photographic` mode restores the original base-colour texture and relevant settings. `Surface` mode removes photographic and other appearance maps that could disguise geometry, using a neutral matte material. Future sources with normal/bump maps must have explicit surface-mode semantics; do not accidentally retain baked micro-detail while claiming to show geometry alone. Switching modes reuses loaded geometry and requires no second model download.

### 6.2 Scene illumination

Use an environment map for broad illumination and a controllable directional key light with modest fill. Set the background separately from illumination. Include a neutral reference preset and a stronger side/raking preset; changing preset does not reposition the specimen. Show the light direction only as an optional helper.

No photographic texture is assumed to be fully de-lit. Mosaic is preferred by the owner and may respond better to extra shading, but postprocessing cannot recover hidden geometry or reliably erase shadows baked into photographs. Keep this as maintainer reasoning, not a mandatory per-model warning or curator repair checklist.

### 6.3 Effects pipeline

Use one composer with clearly owned passes and one consistent colour-management/tone-mapping path. Select a neutral tone mapper for the photographic baseline; compare with alternatives rather than assuming cinematic ACES is required. Perform tone mapping/output conversion once; avoid applying gamma or contrast unintentionally twice.

Ambient occlusion adds apparent contact/depth shading using screen-space information. It can aid inspection but also exaggerate cavities or produce edge halos. Use bounded intensity/radius, an explicit off state, and a neutral reset. If the selected SSAO effect needs a normal/depth pass, enable it intentionally and include its cost in profiling. Prefer stable spatial effects initially rather than temporal effects that demand continuous frames.

Contrast, saturation, sharpening, bloom, and vignette are optional display adjustments. They do not alter exported textures. Preserve a zero-effect reference state so the visitor can return to the baseline. Do not claim exact Sketchfab rendering parity: results depend on lighting, tone mapping, material interpretation, and effect implementations.

### 6.4 Resource and frame policy

Use demand rendering: render after loading, control input, camera damping, resize, material/light/effect changes, and active animations. Continue invalidating frames while damping/auto-rotation is active, then stop. Repeated motion/effects do not justify a permanent render loop on an idle static specimen.

Keep high-frequency controls and camera transforms in refs/Three objects; React state owns semantic selections and accessible UI, not per-frame object reconstruction. Share expensive resources only through an explicit bounded lifecycle. Unmount disposes geometry, material instances, textures/image bitmaps, controls, render targets, and decoder workers according to their ownership. Account for Strict Mode remounts, aborted loads, and stale async completion.

Start with bounded drawing resolution (for example DPR up to 1.5 on constrained screens and 2 on desktop), then measure. A display-resolution setting changes screen pixels, not specimen triangles or the source texture. Any adaptive resolution change must be distinguishable from model reduction and avoid leaving the settled inspection view unnecessarily blurry. Do not silently substitute a lower-detail skull on a slow device.

## 7. Asset processing and fidelity policy

### 7.1 Baseline before intervention

First load the full mosaic source with Draco and JPEG. Measure its cold/warm load, preparation time, frame behavior, and memory indicators on the available desktop and real mobile hardware. Use this evidence to choose delivery changes. The owner has already reviewed source anatomy; browser checks concern successful delivery, correct transforms/materials, and changes introduced by our processing.

The model has about 3 million triangles but only one primitive/drawable mesh. That is a different workload from thousands of objects. Do not infer usability solely from face count or file size.

A 19.7 MB payload alone takes approximately 1.6 seconds at 100 Mbit/s and 7.9 seconds at 20 Mbit/s before latency and processing, under ideal throughput. Report measured device/network conditions. A universally one-second viewer is not an acceptance promise.

### 7.2 Compression selection

Keep `KHR_draco_mesh_compression` for the first pilot and likely first publication. It already works in the source, and retaining its payload avoids unnecessary decode/re-encode quantization. When repackaging only textures/resources, prove preservation of compressed geometry bytes where the tool permits it; otherwise compare decoded attributes before accepting a rewrite. A generic optimize command may simplify, quantize, weld, or rewrite normals without obvious visual warning.

Meshopt EXT and KHR remain supported format choices at the loader boundary, not separate mandatory published copies. Compare only if it can plausibly improve this collection. Use the same decoded geometry precision and textures, examine actual HTTP-transferred bytes with server compression, and include decode time. The provided 63.3 MB EXT file is not proof of a universal codec ranking.

KHR Meshopt is a newer successor with improved attribute encoding; its official specification was Release Candidate at research time. Confirm support in the pinned Three.js loader and decoder before accepting an asset requiring it. EXT support does not imply KHR support. Do not use a codec-name-only rename as a conversion.

### 7.3 KTX2/Basis Universal texture experiment

**Pilot decision:** retain the original 8192 × 8192 JPEG. Same-resolution UASTC exceeded the host's individual-file limit; the comparison 4K package increased transfer size and reduced resolution. Neither was promoted. The actual browser experiment additionally reproduced the upstream Basis transcoder's `unsafe-eval` requirement under production CSP. KTX2 publication is rejected and local candidate viewing fails clearly until a CSP-compatible upstream build is pinned and tested. Do not maintain an unreviewed minified patch or relax CSP to make this experiment load. [Three.js issue 34389](https://github.com/mrdoob/three.js/issues/34389) documents the bundled build; [Basis Universal PR 474](https://github.com/BinomialLLC/basis_universal/pull/474) adds an opt-in CSP-safe build, without changing the distributed default binaries. This is an explicit deferred optimization, not a silent visual downgrade or a completed GPU-format benchmark.

The maintenance experiment starts with high-quality UASTC plus appropriate supercompression and mipmaps at the same resolution. Compare an ETC1S candidate later only if device/size evidence justifies further investigation and the transcoder gate has been resolved; these encodings have different quality and size tradeoffs. Do not assume KTX2 is lossless, always smaller over the network, or always below the hosting limit.

KTX2 can transcode into a supported GPU-compressed format. At 8K, typical 4/8-bits-per-pixel GPU blocks with mipmaps use roughly 43/85 MiB, compared with roughly 341 MiB for an RGBA8 texture with mipmaps. Actual supported formats and allocations vary. Measure the selected device path, texture detail, seams, and colour rather than presenting these estimates as observed savings.

If same-resolution KTX2 improves GPU memory and appearance is preserved, publish that candidate as the sole primary texture after owner review of the conversion. A 4K candidate is permitted for comparison because the owner explicitly identified texture resolution as negotiable, but it is not silently promoted. Keep the original backed up and record the candidate's exact transform settings.

If a KTX2 image exceeds 25 MiB, separating it from the GLB does not make that image fit. Compare a compatible encoding or reviewed resolution candidate, or retain the original JPEG package if device evidence supports it. Do not embed both giant JPEG and KTX2 fallbacks and make every visitor download both. Unsupported GPU texture capabilities receive a truthful photographic fallback unless a separately justified delivery fallback is added to the plan.

### 7.4 Geometry decimation is an evidence-triggered fallback

Decimation does not necessarily destroy texturing: texture-aware tools can preserve and interpolate UV coordinates. Thin bone, seams, small openings, and silhouettes may still change. Rebaking a texture onto a simplified mesh can improve the match; Metashape is one possible route, not an automatic requirement.

Do not ask the owner to regenerate the hare now. If loading/rendering remains unacceptable after packaging, texture, effect, and draw-resolution work, document the bottleneck and propose a bounded texture-aware simplification trial. Preserve the original. Compare introduced differences, then obtain the owner's choice before replacing the primary geometry. Never choose a smaller model merely to meet an invented triangle target. Future owner targets around 0.5–1.5 million faces are guidance, not an upload validator hard limit.

## 8. Orientation, centering, and scale maintenance

### 8.1 Agent-operated local calibration

The maintenance-only inspector reuses the viewer/scene with an explicitly local server flag, bound to loopback. Its orientation-number inputs, landmark picking, confirmation, and calibration download are absent from the public UI; Vercel rejects local preview flags. Filesystem writes, source access, and asset publication stay in CLI tooling. The local UI exports a source-hash-linked JSON download consumed by the CLI; no public admin/authentication service or write API is introduced.

The agent handles model preparation. Owner involvement is needed only if specimen identity, anatomical orientation, or reference landmarks cannot be resolved from source and existing photographs/measurement definitions. Do not add a recurring manual orientation/defect form to the owner's model-making process.

### 8.2 Coordinate contract

Use right-handed Three.js coordinates, Y up. Define the neutral anatomical frame with anterior toward +X, dorsal toward +Y, and +Z the remaining right-handed axis. The pilot uses Lateral/Opposite lateral labels; do not add anatomical left/right labels without a verified side mapping. Never mirror a skull to force agreement.

Preserve all glTF node transforms on import. Add one presentation/calibration root above them. Store a normalized quaternion, translation, and positive uniform scale for that root. Quaternion rotation avoids confusing sequences of angle rotations; UI may show angles, but the stored contract is unambiguous. Document matrix order and coordinate spaces explicitly in executable types/tests.

Landmark coordinates are recorded in the source scene-root space after existing glTF node transforms and before the new calibration root. Geometry local-space picks must be transformed into that space before storage. Never apply the original Blender rotation twice. Reject NaNs, zero/negative scale, nonuniform calibration scale, and quaternion values that cannot be normalized.

### 8.3 Scale formula and evidence

For a usable canonical reference measurement, identify its actual defined endpoints on the model. For pilot skull length, use the reviewed methodology definition and the `98 mm` specimen value. Do not blindly equate maximum bounding-box extent, diagonal, or loose-jaw extent with the same measurement.

```text
d = distance between picked reference landmarks in source scene units
s = (canonical reference length in millimetres / 1000) / d
```

Apply `s` uniformly so the calibrated scene uses metres. Centering changes position, not length. Store the reference measurement key, landmark coordinates, calculated factor, and an agent calibration note/status in machine-readable maintenance data. The canonical measured number stays in the specimen record; the compiler recomputes/validates scale rather than creating a second independently editable measurement value in a model JSON.

If the reference measurement changes, invalidate/review calibration and regenerate the model's derived manifest. If landmarks are ambiguous, keep scale unverified rather than manufacturing precision. The viewer can still show the model. A measured physical reference does not prove that all reconstructed surface distances are exact.

Numeric grid labels require verified calibration. The first release has no distance-measurement tool, automatic morphology extraction, or claim that a skull on a monitor is physically life-sized. Future measurement tools must use this same coordinate contract.

## 9. Source, manifest, and module boundaries

### 9.1 Repository map

These responsibilities are implemented in the feature branch. Keep this map current if modules move.

```text
content/models/SPEC-0007.json       reviewed model declaration and calibration
src/domain/models/                 schemas, linking, transform/scale math
src/data/models.ts                 server-side compiled-model adapter
src/features/model-viewer/         public client scene, controls, materials, effects
src/app/species/[taxonSlug]/specimens/[specimenId]/3d/page.tsx
scripts/models/                    inspect, package, verify, local calibration
scripts/models/publication.ts     reviewed asset-only publication/promotion gate
public/media/models/               reviewed lightweight WebP posters only
public/model-decoders/             generated self-hosted Draco/Meshopt decoder copies
.staging/models/                   ignored prepared packages and maintenance reports
.generated/                       ignored typed model manifest
docs/plans/                        this maintained plan and future feature plans
docs/decisions/                    material architectural decision history
```

Do not move the raw `agent_context` input files. Protect the entire `agent_context/3d_model/` tree from Git. Public binaries are explicit reviewed derivatives delivered separately; do not add a blanket exception allowing source GLBs into `public/` or Git.

### 9.2 Model declaration

Use a separate typed `ModelDeclaration`/compiled `ModelRecord` linked by immutable specimen ID. Do not force a 3D file into the current photo `MediaAsset` fields requiring width, alpha bounds, and canonical photographic view. The server exhibit adapter looks up the optional model through `src/data/models.ts`; it preserves the existing exhibit record and photograph arrays.

The declaration should contain:

- Schema version, specimen ID, publication state, human-readable title/alt description, credit, and existing reserved-rights declaration.
- Optional validated `statistics`: source format, triangle/vertex/mesh/material counts, UV sets, vertex-colour presence, animations, embedded texture dimensions/formats, and nullable capture-image count. Preparation extracts GLB facts into this reviewed declaration so opening Model Info never downloads the model. Unknown capture counts remain Not recorded. On 2026-11-13 the owner explicitly confirmed 214 source photographs for this SPEC-0007 mosaic model; that number is curated evidence rather than inferred GLB metadata.
- One active revision identifier and approved source hash; maintenance input map links the hash to a local source path without exposing private absolute paths publicly.
- A versioned entry path, format, required extensions, package file inventory with bytes/checksums, and poster declaration. Inventory is generated/verified from the package, not hand-maintained file sizes.
- Orientation root, optional validated three-point midline-plane evidence, independent scale landmark/reference key, and derived calibration status in the documented coordinate spaces. Framing fits precise transformed bounds for both viewport dimensions, with depth-appropriate near/far planes; camera presets use the calibrated anatomical frame.
- Lighting/appearance defaults remain in shared viewer configuration; no per-model overrides were needed for the pilot. Add explicit overrides only for a demonstrated requirement.
- Processing recipe/tool versions and source fingerprint in maintenance evidence. Only public-safe technical fields enter the browser manifest.

No required repair inventory, missing-anatomy notes, capture diary, or reconstruction-quality grading is added. Existing specimen records and rights remain canonical; do not infer new biological data or licensing terms from a filename.

Allow a model declaration to exist as draft without exposing its public route/action. The pilot is one active revision; version history supports replacement/rollback, not a visitor quality selector. Normal builds never fetch a model or call the asset host. Asset URL resolution uses one validated configured origin plus safe versioned paths; forbid user-controlled external URLs, directory traversal, and undeclared external glTF resources.

### 9.3 Loader and state boundaries

Use a small typed state model for camera, material mode, lighting, effects, display, and loading. Keep network/renderer lifecycle separate from toolbar presentation. A single asset loader configures Draco and Meshopt when required. KTX2 remains gated as described in section 7.3; it is not advertised as supported merely because a texture candidate can be encoded. Load decoder assets only when needed, from generated same-origin paths with retained license notices.

Do not couple the manifest to React component names, GLSL shader text, or arbitrary JavaScript. Future clipping/picking panels should consume a scene/controller interface rather than rewriting the domain compiler.

## 10. Free-host publication, caching, and security

### 10.1 Preparation and atomic publication

Build a reproducible static asset directory from approved packages. Large derivatives and backups live outside ordinary Git history, with hashes/recipes/release inventory committed. Keep backed-up approved web packages; a clean machine needs these or the original sources for an asset publication, while an ordinary site build only needs committed manifests.

The asset host uses a separate asset-only deployment configuration: an assets directory, no `main` script, no `run_worker_first`, no bindings to R2/KV/D1, no functions, and no paid plan. Missing files return real 404 responses, not an SPA HTML fallback.

Before any live action, prepare and inspect the exact upload directory and configuration, verify free account terms, and request the one remaining external publication/account action if session authorization does not already cover it. Do not request repeated permission for already authorized local preparation. Do not store provider credentials in the manifest or client bundle.

Publish assets before the site commit that references them becomes public. Verify actual bytes/checksums/headers at the final URL, then publish the referring manifest through the ordinary code/release process. Rollback switches the manifest to a retained revision. New asset deployments must include every version still referenced by production, previews, and supported rollback checkpoints: a new static deployment otherwise removes old paths. Do not assume cached copies are a backup.

### 10.2 Delivery headers

- Configure correct MIME types for `.glb`, `.gltf`, `.bin`, `.ktx2`, and any environment resources. Do not let a missing asset return HTML with status 200.
- Use content-hashed/versioned paths and long-lived immutable browser caching, with ETags. Never overwrite a published path with different bytes.
- Permit public cross-origin GET/HEAD for these deliberately public assets using a static CORS policy, including preview origins without a credentialed server. `Access-Control-Allow-Origin: *` is suitable here; it grants fetch access, not copyright permission.
- Expose only needed response metadata such as length where progress uses it; test requests with actual browser CORS behavior.
- Check actual content encoding rather than assuming gzip/Brotli is enabled for binary GLBs. Correctness must not depend on HTTP compression. Meshopt comparisons must record the observed response encoding.
- Use `_headers` for these static responses. Verify that rules actually apply on the free `workers.dev` domain. No custom worker code is introduced just to set headers.

### 10.3 Application security policy

Add narrowly scoped 3D-document and decoder-worker policy rules. Permit only the configured asset origin for required fetches; keep third-party script execution disallowed. Allow same-origin decoder resources and the worker/blob/WASM execution requirements of the selected pinned decoders, verified in production. `wasm-unsafe-eval`, where required, must not become a blanket production `unsafe-eval` allowance.

Decoder workers receive the policy they require on their own response path. Avoid importing CDN decoder scripts at runtime. Apply the same first-document navigation reasoning as ADR 0009. Test direct entry, reload, fresh entry from specimen/taxon pages, back navigation, and fullscreen. Keep map policies independent and preserve the existing automatic-page-view-only analytics boundary.

## 11. Accessibility and resilient behavior

The canvas is not an accessible substitute for the specimen record. Server-render identity, a useful poster, and the photographic-record link. Keep credit/rights in the Model Info dialog and metadata; the owner rejected permanent explanatory captions. Give the stage a descriptive accessible label, with detailed pointer/touch/keyboard instructions in the help dialog. Native modal dialogs stay descendants of the fullscreen root, scroll internally, close with Escape, and return focus to their triggers. Use real labelled buttons/ranges, expose current mode and numeric values, and avoid announcing every camera frame or slider tick to a screen reader.

All agreed controls have keyboard equivalents. Focus remains visible against the dark stage; a controls drawer restores focus and does not trap users in the canvas. Fullscreen/in-page expansion handles Escape and focus restoration without swallowing ordinary browser behavior. Touch targets meet the site's accessibility contract, and layouts reflow under browser zoom and forced colours.

Without JavaScript or WebGL2, visitors still get the static page and photographs, with an honest explanation that interactive viewing is unavailable. A hidden/inactive viewer stops animations. Losing network access after a completed load need not destroy an already usable scene. Avoid hover-only controls, device-fingerprint feature guesses, or silent model substitutions.

## 12. Performance evidence and acceptance criteria

Measure before reducing geometry. Suggested operational targets guide investigation rather than automatically approving a destructive optimization:

| Area | Acceptance / evidence |
| --- | --- |
| Ordinary pages | Zero model/renderer/decoder/effect/environment requests until the dedicated viewer is activated; no gallery/comparison layout regression |
| Pilot fidelity | Baseline retains full source geometry and normals/UVs; packaging changes preserve decoded attributes within documented codec precision; any new lossy conversion is reviewed |
| Cold loading | Separate asset transfer, decode/transcode, GPU preparation, and first usable frame; report source bytes and actual network conditions |
| Interaction | Aim for about 60 fps on the available desktop and at least about 30 fps during sustained interaction on the tested phone; report actual results and heavy-option costs |
| Idle | Demand loop settles; no permanent animation loop when auto-rotate is off and camera/effects are settled |
| Memory | Repeated enter/exit, mode changes, and resizing do not cause unbounded retained scenes/textures/workers; do not claim precise GPU memory from unavailable browser APIs |
| Mobile | Real device evidence, including iOS Safari if available and Android Chrome where available; emulation is not represented as real GPU evidence |
| Loading failure | Retry, missing-file, decoder failure, unsupported WebGL2, and context loss retain a working path to photographs |
| Free delivery | Published files satisfy the exact provider limits, no custom Worker/billable product is deployed, and real URL headers/CORS/cache behavior pass |

Source anatomy has already been reviewed by the owner. Do not make the owner repeat that review to accept a byte-preserving package. Visual comparison is necessary for changes we introduce: KTX2 artefacts, resized texture detail/seams, geometry conversion precision, colour-management differences, orientation, scale, and postprocessing. Keep it focused on those changes.

If real-phone access is unavailable, finish safe local work and record the exact unverified device gate. Do not claim broad mobile support from headless/software WebGL. If the full pilot fails a target, record the effect-off/draw-resolution/texture experiments before considering decimation. A low frame rate does not authorize an automatic lower-detail copy.

## 13. Implementation gates and sequence

These are dependency/acceptance gates; GitHub issues and milestones remain the work tracker. Gate A is complete. Local viewer, calibration, package preparation, and desktop evidence satisfy the local parts of B–D. Gate E's exact checks are recorded below; live asset delivery, real devices, and release approval remain explicit outstanding acceptance work. Rejected KTX2 experiments satisfy the investigation requirement, not a KTX2 runtime acceptance claim.

### Gate A — approval and checkout admission

1. Obtain owner approval of this plan through the initiation prompt or equivalent instruction.
2. Re-read `AGENTS.md`, current status, this plan, relevant canonical documents, and current accepted ADRs. Inspect the live branch/worktrees and remote integration state; the release status inherited by this planning task is dated and not a live GitHub audit.
3. Start a focused `agent/specimen-3d-viewer` branch from current integrated `main` according to the repository workflow. Preserve existing unrelated modifications and owner staging files. If work is isolated in another checkout, make sure this reviewed plan accompanies it.
4. Read the installed Next.js guidance before implementing route/client boundaries. Verify the pinned Node/pnpm toolchain; do not silently upgrade the web framework.
5. Finalize the Proposed ADR after approval, preserving the original media decision for photographs and explicitly amending the 3D storage/client-island boundary.

Exit: approved scope and a safe implementation checkout, with no binary source staged.

### Gate B — full-quality local pilot and browser baseline

1. Add model inspection/validation and source mapping with the exact mosaic fingerprint. Create a draft declaration and loader boundary.
2. Introduce compatible pinned Three/R3F dependencies and the minimum local route/scene needed to load the original full mosaic model. Keep it draft/local until its manifest and delivery are ready.
3. Configure self-hosted Draco, production-policy-compatible local asset resolution, and baseline wheel/touch/camera handling.
4. Record cold/warm loading, rendering, and capability evidence with effects initially neutral/off. No decimation or texture resizing.

Exit: a working full-quality local pilot and measured bottlenecks; update sections 2, 7, 12, and 17 with actual evidence.

### Gate C — calibration and delivery candidates

1. Implement the agent-operated local calibration inspector and verified coordinate math.
2. Correct orientation/centering, pick the canonical reference landmarks, and derive scale from the specimen measurement. Keep an explicit unresolved calibration state if matching endpoints is uncertain.
3. Prepare texture-only KTX2 candidates and compare introduced appearance/performance changes. Preserve the original geometry payload or prove decoded equivalence if a tool rewrites it.
4. Select one primary package. Leave rejected experiments in ignored maintenance evidence, not a public quality selector.
5. Prepare and locally verify an asset-only free-host release directory, headers, size/file-count limits, retained-version inventory, and rollback instructions. Complete local preparation before requesting the remaining account/publication action.

Exit: one selected fidelity-reviewed package and calibration record; external publication state is explicit.

### Gate D — complete viewer and specimen discovery

1. Build the dedicated static route, poster/loading/fallback shell, specimen/taxon entry action, correct redirects/metadata, and unavailable-model behavior.
2. Implement all initial control groups in section 5, materials/lights/effects in section 6, and the optional compact Views menu.
3. Integrate keyboard/touch/trackpad behavior, responsive settings, fullscreen fallback, reduced motion, lifecycle cancellation/disposal, and route CSP.
4. Expose the pilot only after its model declaration is published and the referenced approved assets are reachable. Future draft manifests must not create dead public routes.

Exit: complete local/preview feature with no initial or unselected-photograph model downloads; explicit gallery selection and detailed-page activation remain intentional.

### Gate E — verification, documentation, and reviewable checkpoint

1. Run focused unit tests for manifest validation, scale/transform coordinate spaces, safe paths, state reset, and publication eligibility.
2. Run browser checks for route entry/CSP, activation/network boundaries, texture restoration, lighting/effects reset, gestures, keyboard, expansion/focus, no-JS/error fallback, and disposal/re-entry. Use actual decoded/rendered pilot evidence, not a fake canvas test alone.
3. Run repository-pinned `pnpm check`, `pnpm build`, proportionate end-to-end/regression checks, and focused real-device evidence. Keep raw benchmark/model outputs ignored. Test against the production build because development policy can mask CSP failures.
4. Verify the free live asset responses when publication is authorized; distinguish local completion from external-delivery verification and production deployment.
5. Update all affected canonical documents, this plan, ADR status, command descriptions, and project status. Add exact evidence and remaining gates. Create focused verified commits/PRs only within the existing Git authorization/workflow; no raw models or unrelated changes enter them.
6. Present the concrete implementation and evidence for owner review. Production landing/deployment follows the repository's release approval rules.

Exit: reviewable, verified implementation with honest outstanding device/external gates; no paid infrastructure.

## 14. Maintenance commands

These commands are implemented. Conversion, asset preparation, publication, and network verification remain explicit maintenance actions; ordinary builds are offline.

| Command | Responsibility |
| --- | --- |
| `pnpm models:inspect --model SPEC-0007` | Read source/extension/texture/geometry metadata and hashes |
| `pnpm models:calibrate --model SPEC-0007` | Start the local orientation and landmark inspector |
| `pnpm models:prepare --model SPEC-0007` | Produce a delivery package in ignored staging from the approved recipe |
| `pnpm models:turntable --all` (or `--model SPEC-0007`) | With `pnpm models:preview` running, render each poster and 36-frame turntable sheet from the viewer with the shared camera, then update the declaration (ADR 0014) |
| `pnpm validate:models` | Validate committed declarations/posters, collection links, safe paths, and calibration consistency offline; large package/source checks belong to explicit preparation |
| `pnpm models:assets:prepare --all` | Assemble all current draft candidates, published models, and retained versions for review |
| `pnpm models:assets:publish` | Explicit credentialed asset publication, available only after review of the prepared release and authorization |
| `pnpm models:texture-candidate -- --specimen SPEC-0007 --encoder /path/to/toktx [--size 4096]` | Create an ignored experiment, preserve non-image buffer bytes, and produce GLB/multi-resource glTF candidates; never promote automatically |
| `pnpm models:assets:publish -- --dry-run` | Validate the exact reviewed upload/configuration through pinned Wrangler without publishing |
| `pnpm models:assets:promote -- --specimen SPEC-0007` | Promote a declaration only after its current revision is in the live verified inventory; retain its paths for rollback |
| `pnpm models:apply-calibration -- --specimen SPEC-0007 --file /path/export.json` | Apply a source-hash-matching local inspector export |
| `pnpm models:preview` | Verify the prepared packages and start both loopback servers on ports 3000 and 4317. Includes all drafts unless selected with `--model`. |
| `pnpm models:serve` | Serve only allowlisted prepared/experimental model resources on loopback port 4317 |
| `pnpm models:assets:verify` | Explicit network check of published paths, sizes, hashes, MIME, CORS, and caching; separate from ordinary builds |

Content compilation and `pnpm check` include deterministic model declaration/poster validation. Large asset inspection/conversion remains explicit maintenance. CI validates the committed hashes/inventories and schemas offline; large binary integration runs need an explicit source fixture/package rather than fetching mutable URLs during normal builds. Generated decoder copying is deterministic and retains license files, like the existing self-hosted map worker preparation.

## 15. Adding later skulls

1. The owner supplies the reviewed model, names its taxon, and confirms any existing specimen match. Use the owner confirmation and collection records to establish identity.
2. Inspect the file, add its source hash to the allowlist, and declare a draft. Give an independent scan a `MODEL-####` ID and null specimen link when the corresponding record is pending.
3. Prepare orientation and centring. Use the exact confirmed specimen's recorded length for scale. A pending record can be oriented and rendered with unverified scale.
4. Preserve geometry. Prepare a suitable texture/package only where evidence supports it; review changes introduced by processing, rather than reopening the owner's source review.
5. Agent prepares a poster, package inventory, and free asset release. After authorized publication and verification, promote the declaration to published.
6. The compiler adds the model to the catalog and enables any linked gallery entry. To connect an independent scan later, publish the confirmed specimen, fill in the declaration's `specimenId`, and calibrate from its measurement. The previous model URL redirects to the specimen viewer and the asset path carries forward.

Replacing a model follows the same steps with a new immutable revision. Existing published paths remain available for supported rollback. No recurring source-repair notes are required.

## 16. Documentation ownership and repository organization

- `docs/plans/README.md`: index, status, and rules for living implementation plans.
- This file: feature intent, proposed/current implementation approach, evidence, gates, and update log.
- `docs/decisions/0011-specimen-3d-viewer-and-free-delivery.md`: accepted material viewer, route, and storage decision (approved 2026-11-13).
- `docs/implementation_plan.md`: overall sequencing and link to this feature; 3D implementation is approved; external asset publication and production release remain separate gates.
- `docs/project_status.md`: actual planning/implementation checkpoint and next action; do not rewrite unrelated release history as if newly verified.
- `docs/project_overview.md`: visitor routes/journeys when implemented.
- `docs/architecture.md`: accepted runtime, loader, asset-delivery, and CSP boundaries when implemented.
- `docs/content_data_model.md`: executable model manifest and its relationship to specimen/photos when implemented.
- `docs/design_system.md`: accepted control groups, responsive/gesture behavior, and states when implemented.
- `README.md`, `AGENTS.md`, relevant license notices: entrypoints, actual commands, rules, and model context boundaries.

Keep existing ADRs in `docs/decisions/`. Creating `docs/plans/` does not authorize relocating old owner prompts or creating competing decision directories. Historical context stays discoverable by links.

## 17. Decisions requiring implementation evidence

| Item | Current plan | Evidence needed / response |
| --- | --- | --- |
| Full 3-million-triangle mobile performance | Preserve full pilot | Actual device result; adjust effects/drawing resolution/textures before proposing geometry changes |
| KTX2 encoding and resolution | Original JPEG selected; KTX2 deferred | Same-resolution UASTC exceeds host limit, 4K increases transfer/reduces resolution, bundled decoder violates CSP; resolve transcoder gate before further GPU/appearance claims |
| Codec beyond source Draco | Draco baseline | Fair equivalent-geometry benchmark if alternative can materially help |
| Initial studio/AO profile | Neutral baseline with adjustable richer effects | Rendered comparison; avoid making dark cavities or colour shifts the only default representation |
| Correct anatomical frame and landmark picks | Agent handles local calibration | Inspect source against photographs and canonical definitions; keep unresolved if uncertain |
| Free account and final asset URL | Asset-only Workers Free on included domain | Recheck provider terms/setup without billing; no deployment has occurred |
| Optional Views menu | Compact menu | Keep if it helps keyboard/recovery without taking stage space; no invented directions |
| Exact dependency versions | Stable compatible stack, WebGL2 | Pin checked releases/peers during implementation; no alpha renderer migration |
| Device matrix coverage | Real devices when available | Record precise gaps; finish independent work without pretending emulation is a phone |

Routine technical decisions within these constraints do not need repeated permission. A geometry reduction, material change with meaningful visual loss, paid-service proposal, or material scope/architecture change must be presented with evidence and options for the owner's decision.

## 17.1 Implementation evidence and decisions (2026-11-13)

- Planning checkpoint committed as `c610a2a`; branch `agent/specimen-3d-viewer` starts from current integrated main `ddbdc65`. Comparison already owns ADR 0010, so 3D uses accepted ADR 0011.
- Pinned runtime: Three.js 0.187.0, React Three Fiber 9.8.2, React Postprocessing 3.2.2, postprocessing 6.39.6. No second viewer engine or unused Drei helper dependency remains.
- The untouched source remains 19,715,204 bytes with the source SHA-256 above. Its publication-safe `87e91f734e73-web1` package is 19,715,188 bytes, SHA-256 `f8fb66982ec2377df4afc3c1bcb5ee4089b4f1b63bf4aa149fee3178c81fd904`. Preparation removes a small embedded JPEG EXIF segment without recompressing the image: decoded-pixel SHA-256 `e53d1116c3c219dd2873d694f2257e7b73d00402f1b9f2dc7fc1d21f85108a67` is identical before/after, and every non-image buffer view is copied verbatim (compressed geometry SHA-256 `15c3f986b32de75be14aee6cb2b7c1be8a2bdc258d9e13f4aeeb678b3c18115b`). The browser decodes all 2,999,496 triangles. No mesh decimation, texture resizing, or lossy texture conversion was promoted.
- A clean headed Chrome run on this Intel Mac (ANGLE Metal/Intel Iris Plus; 1440 × 1000 viewport, DPR 1, 920 × 640 canvas, effects off) loaded/prepared the publication-safe primary in 4001 ms. Loopback transfer accounted for 199 ms and 19,715,188 body bytes, with no HTTP content compression of the GLB. This is local transfer plus decode/preparation, not a public-network or first-GPU-frame promise. Rotation rendered 288 frames in 5006 ms, approximately 57.5 fps; idle remained at nine frames across a one-second settled sample. These measurements justify retaining full geometry on the tested desktop. They do not establish phone/Retina GPU performance, exact VRAM, or public cold-network latency. The earlier 53.1 fps sample overlapped texture encoding and is superseded by this clean sample.
- Production CSP initially blocked ImageBitmap's blob fetch for the embedded JPEG. The 3D/decoder policy now includes blob in connect-src as well as the scoped WASM/worker allowances. Loading-manager errors now prevent silently accepting a model whose texture failed to load. Ordinary routes retain their stricter policy.
- Fresh native entry exposed an early-click hydration race: the server-rendered Load button could be clicked before its React handler was ready, leaving the viewer idle. Load/expand/settings actions now use the repository's `useSyncExternalStore` hydration-readiness pattern and remain disabled until usable. The browser gate exercises ordinary-specimen entry and native return, not only a direct hydrated viewer load.
- Calibration was performed in the local inspector against the Prosthion/Akrokranion definition: landmarks `[-0.6926622157069278,-0.2903781938590549,-0.03554993898412426]` and `[0.5874124199870641,0.18407315675740477,0.07275412321552309]`, source span 1.3694615463523734. The canonical 98 mm measurement yields 0.07156097245740686 metres/source-unit. The initial additional Y rotation was -175.164 degrees; feedback 1 composes a further +2° anterior/world-X roll (section 17.2). The current unit quaternion lives in the model declaration; original glTF node transforms remain intact. This is a manually selected reference calibration, not a new measurement of reconstruction accuracy.
- Same-resolution UASTC KTX2 (toktx 4.4.2, quality 3, Zstd 18, mipmaps) produced a 60,419,887-byte 8K texture and a 72,108,784-byte GLB, preserving the compressed geometry hash. The texture alone exceeds 25 MiB; this candidate was not selected.
- The comparison-only 4K UASTC texture is 16,901,340 bytes; combined GLB is 28,590,236 bytes, also above 25 MiB. A valid external-resource package keeps the geometry at 11,687,392 bytes and texture at 16,901,340 bytes, each within the limit. It changes texture resolution and increases total transfer versus the original; it remains an ignored experiment, not the primary model or a visitor quality tier. Local `MODEL_CANDIDATE=4096` preview is isolated from publication preparation.
- The candidate browser run reproduced `EvalError` from Basis embind's runtime `Function` construction under production CSP. The stock decoder does not return a normal load rejection, so retaining it would leave a stalled Preparing state. The unused Basis runtime copy/loader was removed, explicit failure replaces that hang, and declaration validation blocks KTX2 publication. A future opt-in upstream `NO_DYNAMIC_EXECUTION` build must be pinned, licensed, and tested through the actual worker/loader path before this gate is removed.
- Texture encoding uses a hash-verified official KTX-Software package extracted entirely under ignored staging; no system package installation. Source/candidate geometry buffer SHA-256 equality is checked in the preparation tool.
- Asset preparation publishes only declared candidates/published resources plus the explicit retained inventory in `content/model-assets.json`. It does not upload arbitrary staged experiments. Revision rollback requires the archived packages; no cached-copy-as-backup assumption.
- Wrangler 4.155.0 is pinned instead of the newly published latest version, avoiding new-release policy exceptions. Its exact workerd runtime build is allowlisted. Compatibility date `2026-10-28` is within that pinned runtime's supported range; newer dates are unnecessary for static delivery. Local dry runs use a staging-local config directory and disable CLI metrics. The asset-only dry run passes with no bindings and no upload. Wrangler internally emits its standard no-op 404 stub; there is no custom application Worker or billable binding. Valid assets use the static delivery path; Free remains the required account tier. The local workerd host returned `200 model/gltf-binary`, wildcard CORS, one-year immutable caching, ETag/nosniff/noindex headers, and a real missing-file 404. That is local preparation evidence, not live `workers.dev` verification.
- Prepared release fingerprint: `5ce8da2acc9abff1a09bd2b0130d247c2b82e7c624ed798da542482ebb830e16`. It contains only `models/SPEC-0007/87e91f734e73-web1/model.glb` plus `_headers`; no source photographs, private context, alternate models, or experiments. Review `.staging/models/release.json`, `wrangler.json`, and `asset-host/` before authorizing the external publication step.
- The final `pnpm check` passed formatting, ESLint, media/content/model validation, strict TypeScript, **134 tests in 30 files**, and **six expected invalid-fixture failures**. The existing four optional-frontal-view warnings remain unchanged. Production/default and explicit-preview browser evidence is recorded at the final implementation checkpoint.
- Normal production build generated **79 routes** with an empty public model manifest. The complete Chromium regression rerun passed **103 tests**, with **five draft-only pilot journeys deliberately skipped**. Its initial run had a five-second map-popup timeout; the popup appeared in the failure screenshot, and the unchanged clean rerun passed. No map code or assertion was changed. Final control refinements passed focused lint/TypeScript and **22 tests in four files**; the latest explicit-preview production build generates **80 routes**.
- All **six pilot browser journeys are verified** across the focused runs. Five navigation-boundary/recovery/mobile/no-JavaScript journeys passed together. The comprehensive inspection journey passed its final focused rerun in **3.3 minutes**, covering the complete control surface, native entry/exit policies, preserved decoded geometry, fullscreen/focus, and zero automated workspace accessibility violations. Its six-minute functional-test budget accommodates software WebGL and teardown; the previous four-minute trace completed every assertion but timed out during cleanup. This test budget is not a desktop/phone performance acceptance target. Hardware performance uses the separate headed-Chrome evidence above. The laptop screenshot is ignored evidence at `output/playwright/hare-full-quality-laptop.png`.
- External host account creation/publication, live HTTPS verification, declaration promotion, real-phone GPU evidence, PR landing, and production deployment have not been completed or implicitly authorized. Authorized local implementation and checks are complete; obtain the remaining account/publication authorization before the external step. No claim of full production or device acceptance follows from the local evidence above.

## 17.2 Owner feedback 1 refinement (2026-11-13)

The binding input is ignored `agent_context/3d_model/feedback_1_3d_specimen_page.md` and its four screenshots. The owner selected a **right-side drawer** for fullscreen and explicitly confirmed **214 source photographs** for this mosaic model. These refinements preserve the asset/publication boundaries above.

- Corrected concatenated workspace state classes: missing separators prevented fullscreen/hidden-settings CSS from applying. An explicit array join survives formatting. Native fullscreen and the fixed fallback use the same bounded stage/drawer structure; fullscreen settings start hidden on each entry, and closing them returns focus to Settings.
- Enlarged the stage, replaced Settings/fullscreen text with accessible icons, added group icons, and moved help/technical facts into native modal dialogs. Removed permanent description/credit/scale captions; credit/rights/reference scale remain available in Model Info.
- Group resets sit beside their headings and have independent scopes. Double-clicking a range or pressing Delete restores that range's default. Unlit original texture bypasses lighting, exposure, tone mapping, and effects while preserving other settings for switching back. A temporary numbered UV checker retains the source UV channel/transform/flipY. It owns a fresh texture Source: Three.js texture clones share Source, so replacing clone.image is forbidden here.
- `models:prepare` extracts source statistics into the validated declaration for offline Model Info. The supplied GLB yields 2,999,496 triangles, 2,137,192 vertices, one mesh/material/UV set/8192-square JPEG, no vertex colours, and no animations. The capture-image count comes from the owner's confirmation, and preparation preserves it.
- Applied a small +2° roll about the world/anterior X axis through the existing source-hash-linked maintenance calibration workflow, retaining both scale landmarks and the original asset bytes. This is an orientation refinement, not mesh modification.
- Verification: `pnpm check` passed all 135 tests in 30 files and six expected invalid-fixture failures; the final production-preview build passed with 80 routes; all six viewer Chromium journeys passed together in 5.3 minutes. Open Model Info and the workspace have zero automated accessibility violations. The dialog check caught a missing keyboard scroll target, fixed with a named/focusable region and visible focus. Headed Chrome checks also verified the full numbered UV grid, photographic restoration, slider double-click/Delete reset, native fullscreen drawer scrolling, and the 390 × 844 fixed fallback. These are local functional checks, not new phone GPU evidence. External publication and real-phone acceptance remain separate. See project status for the checkpoint.

## 17.3 Owner feedback 2 (2026-11-13)

The owner approved interactive 3D as the final gallery item, catalog discovery/filtering, camera FOV, a proper orientation correction, and compact exhibit headings. Source input and screenshots stay ignored under `agent_context/3d_model/`.

- **Discovery:** Eligible model hrefs are overlaid by server adapters on typed specimen-card projections. Both catalog modes expose native exact-specimen 3D links; `models=1` composes with the existing query/filter state, reload, history, and clear actions. A single physical specimen must satisfy the full intersection. Filtered taxon model actions cannot come from an excluded specimen; prefer a matching model-capable representative rather than displaying the wrong skull.
- **Inline architecture:** Reuse the complete renderer through `/3d/embed`, only mounted after gallery selection. The parent keeps its ordinary worker/WASM/connect restrictions and permits only same-origin frames. Only the embed allows same-origin ancestors. It is excluded from indexing, sitemap, and analytics. The detailed viewer remains a native top-level link, with `#load` conveying the explicit prior interaction. No model/decoder/renderer request starts merely because photographs or catalog cards are viewed.
- **Embedded controls/fallback:** Texture, reset, expansion, and View in detail stay compact. Fullscreen exposes the rich controls. Origin-and-source-validated child/host messages expand the parent wrapper when native fullscreen is unavailable; parent inertness/scroll restoration and child focus/dialog controls have separate owners. Returning to photographs removes the context. Gallery identity is keyed to the physical specimen to prevent automatic model activation on another specimen's route.
- **Camera:** True perspective and orthographic cameras share one loaded mesh. Perspective FOV is 1–179° with 35° default and individual/group reset. Camera swaps retain target/magnification and do not replay stale commands or download geometry again. Corner-based fitting covers narrow/wide viewports and anatomical views; resize preserves zoom relative to the exact bounds fit for the current direction. Near/far clipping follows camera depth, avoiding poor depth precision when a narrow FOV moves the camera far away. Neutral lights/materials and full source detail are preserved.
- **Orientation:** Replaced the earlier visual roll adjustment with a source-linked plane from three widely spaced visible median landmarks (nasal/frontal roof, nasal tip, premaxillary suture). The new quaternion is `[0.0018308527196444068,-0.9996842468749985,-0.02495475534586508,-0.0023053663297700755]`, a 5.1729° correction from feedback 1. All three rotated source points have Z ≈ 0.0129782613; the frontal camera targets that plane rather than the asymmetric bounds centre. Validation rejects collinear evidence or a quaternion that breaks plane alignment. The two scale endpoints, 98 mm reference, geometry, texture pixels, and asset inventory stay unchanged.
- **Compact layout:** The gallery entry action shares the photography-heading row, the final thumbnail clearly identifies 3D, and the exhibit title uses 70% of the former responsive size with substantially reduced top spacing. No separate model-action paragraph remains.
- **Scope at this checkpoint:** The model catalog was added later in section 17.6. Free-host account/publication, live verification before promotion, real-phone GPU acceptance, and production release remain separate gates.
- **Verification:** Final checks pass 143 tests in 31 files; the ordinary production build has 79 routes and 103 passing browser journeys, with six draft-only skips. The final preview build has 81 routes. All seven full-model journeys are verified across the broad run and focused inline rerun, including complete phone fullscreen bounds. The software-rendered host-collapse transition has a trace-supported 15-second test budget; expected behavior/assertions are unchanged. See project status for exact evidence and remaining device/publication gates.

## 17.4 Local draft review and gallery control parity (2026-11-18)

Ordinary content compilation skips drafts. The owner's standard Next.js startup reproduced the empty 3D catalog and a 404 at the hare's dedicated model URL. The local review command `pnpm models:preview` verifies the prepared model against the declaration, then starts the asset server and preview-enabled development together. Both listeners bind to loopback. The existing production publication gates still apply.

The gallery and dedicated page now share all visitor tools and settings in normal and fullscreen views. The gear opens the same bounded right drawer without changing the canvas dimensions. Close or Escape returns focus to the gear. The gallery keeps its View in detail link. This replaces the compact-only gallery toolbar from feedback 2. See project status for verification.

## 17.5 Owner feedback 3 (2026-11-19)

The owner supplied `feedback_3_3d_model.md` and narrow-screen screenshots. Replacing the fixed orbit target required preserving both the world-space pivot and the camera's orientation. Calling `lookAt(pivot)` on pointer-down would move the inspected detail toward the canvas centre. Applying a rigid rotation around the picked point preserves its screen position. Lens/FOV changes preserve pose and magnification at the active inspection point. Reset and anatomical presets still fit the calibrated bounds.

Raycast only at input boundaries and reuse an anchored point during a scroll burst. A same-origin worker builds an indirect bounding volume hierarchy from copies of large static triangle meshes' positions and indices after the viewer first displays. This adds a search structure without modifying the model's triangles, UVs, or original index order. It runs under the existing model document worker policy and is cancelled with the scene. Before the index is ready or when a worker cannot build one, exact Three.js picking remains available.

Both viewer surfaces keep the full control set. On narrow screens the settings go below the icon toolbar so the complete stage stays visible. The mobile gallery iframe reports its controls' height to the parent, which adds it to the existing photographic stage height. Wide right drawers, fullscreen fallback and escape/focus behavior still use the shared viewer. The `3D` heading link enters the dedicated document; the final thumbnail starts inline inspection. The inline View in detail link is retired. See project status for measured and verified evidence.

## 17.6 Model catalog and three more scans (2026-11-21)

The owner's `prompt_add_new_models.md` asks for short discovery paths for all scans and support for scanned skulls with records still pending. [ADR 0013](../decisions/0013-model-catalog-and-independent-scans.md) records the model identity, linking, and route decisions. The **3D models** navigation and Home preview open `/3d`. It reuses the specimen card design, adds URL-backed search, filters and sorting matching the Species catalog (section 17.12), and lists one card per eligible model. The Species 3D switch keeps the full specimen filter context and opens the precise model from its card. A link to the full model catalog lets visitors find independent scans.

| Scan | Model ID | Taxon and specimen link | Preparation |
| --- | --- | --- | --- |
| European hare | SPEC-0007 | TAX-0007, SPEC-0007 | Existing 98 mm calibration and package, rendered poster |
| Beech marten | SPEC-0008 | TAX-0008, SPEC-0008 | 180° Y rotation so the anterior side faces +X, separate 82 mm landmark calibration |
| European badger | MODEL-0001 | TAX-0009, specimen pending | Checked exported orientation, scale unverified |
| Raccoon dog | MODEL-0002 | TAX-0001, specimen pending | Checked exported orientation, scale unverified |
| Red fox (added 2026-11-27) | SPEC-0018 | TAX-0015, SPEC-0018 | Separate skull and mandible nodes. Derived orientation, 164 mm calibration and condylar hinge (section 17.9) |
| Domestic cat | SPEC-0003 | TAX-0003, SPEC-0003 | 93 mm calibration, cranium node 1 and mandible node 0 |
| Harbour seal | SPEC-0015 | TAX-0012, SPEC-0015 | 205 mm calibration, cranium node 0 and mandible node 1 |

The three additional packages preserve their 8K JPEG pixels and all 1,500,000, 1,505,126, and 1,500,308 source triangles respectively. Cover renders are captured with the same inspected geometry. New source-photo counts remain “Not recorded”. Package and browser evidence live in project status. Official Cloudflare documentation still lists free static asset storage and delivery with a 25 MiB file limit and a 20,000-file limit on Workers Free. [Static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [Platform limits](https://developers.cloudflare.com/workers/platform/limits/#static-assets)

## 17.7 Home preview and simpler default navigation (2026-11-21)

The owner’s fourth 3D review asks for a Home card that communicates inspection, an unmistakable hare render, working roughness on the marten, and first-click gallery activation. It prioritizes a predictable full-skull orbit and keeps surface-centred navigation for details.

- **Discovery.** The Home directory uses an icon, a single title and an arrow action. Its 1200 × 720 WebP combines a rotated render and a detail render of SPEC-0007 with concise rotation and zoom cues. The catalog, gallery, and viewer posters are now frame 0 of each turntable (section 17.8); the earlier dorsal-oblique hare poster was replaced by the shared lateral-oblique view. Serve these small model posters directly so a replacement can revalidate at the stable path.
- **Navigation.** The default camera orbits the model centre. It keeps the vertical direction stable through repeated drags and keeps the model centred around its own projected position even after a pan. Auto Depth retains exact surface picks, background fallback, and pointer-anchored zoom. The toolbar toggle switches modes in place. Wheel, pinch, and keyboard zoom remain available. Camera settings holds the two single-tap zoom controls.
- **Gallery.** The original disabled thumbnail was visible before its event handlers were ready. A native `#specimen-3d` link records the click during that interval. After hydration the gallery creates the same isolated document, which starts loading inside the selected frame. Photo selection removes the fragment and frame.
- **Materials.** The marten’s `KHR_materials_specular` factor of zero removed its dielectric highlights. For a nonmetallic photographic display material with completely disabled, unmapped specular intensity, restore the standard highlight on the renderer’s material clone. Roughness then controls its spread. Original Texture still uses the source pixels without viewer lighting. The source and delivery files retain their checked hashes.

See project status for verification. The model asset release (five files since 2026-11-27) retains its publication and device review gates.

## 17.8 Turntable card previews (2026-11-26)

The owner asked for Sketchfab-style hover rotation on 3D cards and invited a stronger approach. [ADR 0014](../decisions/0014-turntable-model-card-previews.md) records the inspection of Sketchfab's implementation and the rejected alternatives.

- **Assets.** `pnpm models:turntable` loads each model in the running local draft preview and captures 36 frames at 2000 × 1160 from the viewer's own scene and default appearance. The skull turns 10° per frame about its vertical axis while the camera and lights stay fixed. All models share one camera: 20° anterior-oblique of lateral, 12° elevation, 35° lens. Owner direction: every poster uses the same view, so the hare's dorsal-oblique poster was a flaw. One distance is fitted over surface samples from every angle, and the shared silhouette is centred. Frame 0 becomes the 1000 × 580 poster. The other frames are downscaled into a 6 × 6, 3600 × 2088 WebP sheet of 200–320 KB. Declaration writes are deferred until all captures finish, because a dev-server reload would dispose textures. A guard rejects any capture where a frame loses its lit surface. Rendering is deterministic: two clean runs produced byte-identical sheets.
- **Cards.** `ModelTurntablePreview` keeps the server-rendered poster as frame 0 and draws other frames on a canvas from the exact sheet region. The turn is relative to the entry point: one card width is one full turn, it wraps, and half a frame of travel is needed before it changes. Hover waits 140 ms before downloading and shows real byte progress. A horizontal swipe turns the skull without following the link, and vertical scrolling is preserved. Arrow keys turn a focused card, and Escape or blur restores the poster. Save-Data disables hover loading. Sheets are cached as compressed blobs, and decoded bitmaps are released 10 seconds after use.

## 17.9 Red fox and the articulated mandible (2026-11-27)

The owner supplied `ræv_5_full_set_color_match_8K_draco.glb` for SPEC-0018, a published adult male red fox with a full set of recorded measurements. The package preserves all 1,506,432 triangles and both 8192 × 8192 JPEG textures, with metadata stripped. It is 16,802,512 bytes.

- **Parts.** Node 0 is the cranium and node 1 the paired mandibles, stored articulated in occlusion. [ADR 0015](../decisions/0015-articulated-mandible.md) adds the `articulation` declaration and the **Skull parts** settings: skull and mandible visibility, and jaw opening up to the owner-chosen 45° about the bicondylar hinge.
- **Derived maintenance values.** Each value is recorded in the declaration with its method, for owner review.
  - **Orientation:** −90° about Y, plus a 2.6° roll/yaw correction from the cranium's principal lateral axis.
  - **Calibration:** the cranium's anterior–posterior extreme points (incisor tips included) against the recorded 164 mm, giving 66.4 mm per unit. The mandible's extent gives 66.0 against its recorded 120.77 mm.
  - **Hinge:** the condylar-head centroids where the mandible contacts each glenoid fossa.
  - **Check:** renders at 22° and 45° keep the condyles seated while the coronoid process swings under the zygomatic arch.
- **Release.** The fox joins the local asset release, which now has five files, 74,140,356 bytes, and fingerprint `7fd1aabb37fea0c44eb75fbd85f9b2583fc18f84eed4466b5d00dbf90c084d71`. The same publication and live-verification gates apply.

## 17.10 Owner feedback 5: compact settings and a taller stage (2026-11-28)

The owner found the settings panel space-inefficient, especially on phones, and group titles hard to tell from settings. The desktop stage was too wide, and "Texture off" only showed an over-exposed matte surface. Evidence: ignored `agent_context/3d_model/3d_model_settings_panel_group_titles.png` and `3d_model_viewing_area_too_wide.png`.

- **Wide panels.** An accordion of groups. Each heading is a band with a brass icon and small uppercase brass title, an always-visible reset and a chevron. Settings sit in single rows: a fixed 7.25rem label column, the slider and a fixed value column that shows units (`35°`, `1.50×`). Rows are about 30px instead of 76px, and every group's sliders align. Appearance and, for articulated models, Skull parts open by default; the order is Appearance, Skull parts, Camera, Lighting, Effects, Display. Anatomical views moved from Display to Camera.
- **Narrow panels.** Tabs instead of an accordion: six groups and their resets never fit a phone-height panel. Text labels for six tabs do not fit a 375px phone beside the close button, so the tabs are icons and a caption row names the selected group. The panel is 12.5rem tall.
- **Explanations.** The notes for surface display, projection, jaw opening, drawing resolution and reduced-motion rotation moved into ⓘ popovers (native Popover API). The effects note moved into the Viewer help dialog. Escape closes an open explanation before the settings panel or expanded view. A popover closes when its button scrolls, but not on scroll events queued before it opened.
- **Original texture.** The toolbar's Texture on/off became an **Original texture** toggle with a constant name and `aria-pressed`. Off is the default lit Photographic display; on is the unlit original texture, the true capture. Matte surface stays available in Appearance. The owner preferred this over a matcap/photographic toggle.
- **Stage.** Viewport height minus 8.5rem (24–65rem), so the stage and toolbar fill the screen below the subtitle line. At 1440 × 800 the stage grew from 528 to 664 px.

## 17.11 Owner feedback 6: 3D found in the gallery, turntable before loading (2026-11-28)

The owner found the gallery's 3D entry hidden as the last thumbnail. Selecting it showed a Load button that the embedded viewer immediately bypassed.

- **Position.** The 3D entry directly follows the lateral photograph in the rail, the count and keyboard order.
- **Preview.** The thumbnail and the stage reuse `ModelTurntablePreview`. Its root became a `span` so it is valid inside the stage's load button. Posters sit on the viewer's own background colour, so their baked background shows no box. Clicking the turntable or the "▶ Load 3D model · size" pill mounts the frame, and the viewer starts at once. A horizontal touch scrub turns the skull without loading. ADR 0012 records the amended entry.
- **Heading link.** The boxed `3D ↗` button looked detached above the rail (`agent_context/3d_model/specimen_page_3d_button_poor.png`). It became a brass "Explore in 3D ↗" text link with a cube icon, on the heading's baseline beside the view count.
- **Resolution.** On a wide stage the 600 px turntable frames are softer than frame 0, the 1000 px poster. That is acceptable for a preview the visitor turns before loading. A larger stage sheet would be a separate rendering change.

## 17.12 Owner feedback 7: catalog controls match the Species page (2026-11-30)

The December 13 follow-up shares the Species toolbar, three-size slider, compact cards, class controls and taxonomy drawer. The model list keeps its live count and direct viewer links, including suggestions for independent scans. Turntables and the viewer-only loading boundary remain unchanged.

The owner asked for the 3D catalog's search to match the Species catalog and for the diagnostic "Specimen record" select to go.

- **Controls.** The search field reuses the Species markup and styles, including the ⌕ icon. Filters is the shared live panel; Sort offers common name, scientific name, skull length and skull mass, with the shared direction toggle. Chips, the count and Clear all follow the Species layout.
- **Filtering.** Model cards now carry each linked specimen's defleshing methods as well as its other card facts. A scan whose specimen record is pending has no recorded facts, so it matches only while no filter is active; the panel's ⓘ says so. Facet counts are models that also match the query and other choices.
- **Sorting.** Measurement sorts keep scans without a recorded value last in either direction. Name sorts reverse fully.
- **URL.** `/3d` reads and writes the Species parameters (`q`, the facet lists, `lengthMin`/`lengthMax`/`massMin`/`massMax`, `sort`, `direction`). The default name sort is not written. The draft-only `record` parameter and `sort=scientific` were dropped.
- **Removed.** The "Specimen record" select (All, Linked, Pending) was a curator diagnostic. Cards still say "Specimen record pending".

## 17.13 Publication and review of the foundation (2026-11-30)

The owner asked what "draft" meant and asked for a review of the foundation Codex built (commits `c610a2a`–`44fd5f6`) before release.

- **What draft means.** `publicationStatus: "draft"` only records that a model's file is not on the public host yet. Production builds compile drafts out, so the live site never links to a missing file. Nothing about the scans themselves was provisional.
- **Publication.** The owner created a Workers Free account and authorized Wrangler. The prepared release `7fd1aabb37fea0c44eb75fbd85f9b2583fc18f84eed4466b5d00dbf90c084d71` (five GLBs, 74,140,356 bytes) was uploaded as static assets only to `https://skull-collection-models.skull-collection.workers.dev`. Every file's size, SHA-256, MIME type, CORS, immutable caching and the host's real 404 were verified, and all five declarations were promoted to `published`. `content/model-assets.json` now retains those paths.
- **Simplified workflow.** Publishing took four commands per model. `pnpm models:publish --confirm-free-account` now rebuilds the upload folder, uploads, verifies (retrying while a new address resolves) and promotes every draft in one step. It takes the host from already-published models and refuses drafts without a poster and turntable. The four underlying commands remain.
- **Review verdict.** The core decisions hold up and were kept:
  - Model files stay out of Git on a free static host, under revision-named immutable paths that are byte-verified before promotion and retained for rollbacks.
  - Unpublished models are compiled out, and the header, Home, `/3d` and sitemap hide 3D when nothing is published.
  - The relaxed CSP (WebAssembly, workers, the model host) applies only to viewer documents. The viewer runs in a same-origin frame whose messages are checked by origin and window. The upload configuration refuses Worker scripts and billable bindings.
  - Full geometry and 8K textures are preserved, and KTX2 was rejected on evidence (per-file limit and a transcoder that needs `unsafe-eval`).
  - Three.js through React Three Fiber with direct scene access suits the inspection tools.
- **Risks noted, not changed.**
  - Each 8K RGBA texture with mipmaps needs roughly 341 MiB of GPU memory. The owner's phone checks work, but older phones may struggle. A CSP-safe KTX2 transcoder would cut this roughly four- to eightfold.
  - The maintenance-only KTX2 experiment paths remain in the model tooling, gated away from production.
  - Full-viewer browser tests now download models from the host in CI.
  - Host verification probes CORS with the production origin, which must change if the domain does.

## 17.14 Domestic cat and harbour seal (2026-12-11)

Both scans use the red fox controls from ADR 0015. The closed pose preserves each node's original transform. Each hinge joins the estimated centres of the two mandibular condyles after applying those transforms. The 45° limit is a shared display setting, not a measured maximum gape. The orientation aligns the cranium's transverse principal axis with Z. Calibration uses the anterior and posterior extremes of the aligned cranium and the recorded specimen length.

## 17.15 Wider inspection on the specimen page (2026-12-12)

Wide view moves the facts below the gallery without replacing the embedded viewer. The existing stage-width breakpoint selects the right drawer automatically. Compact settings use aligned label and control rows and matching type sizes. The turntable keeps the same dark backdrop on hover. The lateral thumbnail and previous/next controls replace the separate Photographs action.

## 17.16 Northern gannet, the first bird (2027-01-01)

The owner supplied `sule_2_both_draco.glb` for SPEC-0011: node 1 is the cranium (753,886 triangles), node 0 the mandible (216,904), each with an 8192 × 8192 JPEG texture. The 13,143,940-byte file needed no metadata stripping.

- **Orientation.** −90° about Y plus a 0.6° roll that brings the cranium's fitted symmetry plane upright. The mirrored halves then agree to about 0.2 mm.
- **Scale.** The bird definition of skull length is a caliper span along the skull's long axis, and the rearmost bone is a paired process beside the midline. The rear landmark is therefore that bone's position projected onto the axis through the bill tip. The mandible measures 169.4 mm against its recorded 170 mm, and the postorbital width 57.0 mm against 56 mm.
- **Jaw.** See the bird amendment in [ADR 0015](../decisions/0015-articulated-mandible.md).
- **Catalog.** `/3d` shows a class button for every class that has a scan, so Aves appeared with this model and needed no code.
- **Local preview.** A new model has no poster yet, and only `models:calibrate` accepts that, so its first poster is rendered there. The preview's security policy now also allows the public model host, because published scans load from it.

## Home field follow-up (2026-12-18)

Serve a transparent still and full-turn sheet of mesh renders in the field. Resting scans use two additional sheets sampled every half degree for steady travel through 120° with gentle reversals. Focused scans use the full-turn sheet for mouse, swipe and keyboard rotation. The local capture mode verifies the packaged assets, including those already published. Use the paired `--field` commands in README. Eligible independent models keep their own identity. The dedicated Load 3D action mounts one transparent inspection document and exposes orbit and zoom. Advanced controls remain on the full viewer. Preserve ordinary gallery and catalog turntables.

## 18. Living-plan update procedure and change log

During implementation, update this file in the same coherent change as any deviation. Do not leave abandoned instructions in the active sections and rely on chat history to correct them.

1. Change the active recommendation/sequence so a future agent can execute it without reconciling contradictory old instructions.
2. Add a dated short entry below stating what changed, why, evidence, and impact on scope/fidelity/cost.
3. Update related canonical documents as their implemented contracts change. Link material decisions to an ADR; after an ADR is Accepted, supersede it explicitly for a changed decision rather than rewriting its history.
4. Distinguish completed, measured, proposed, and blocked external states. Replace targets with observed results where appropriate, preserving the original acceptance meaning.
5. Record the next action in project status and keep GitHub issue status authoritative for task tracking.

| Date | Change | Evidence / state |
| --- | --- | --- |
| 2027-01-01 | Added the SPEC-0011 northern gannet, the first bird, with an articulated mandible | Section 17.16, ADR 0015 bird amendment. Upload awaits the owner's Cloudflare sign-in |
| 2026-12-18 | Added transparent Home previews and on-demand inspection | Seven scan previews, local fox rotation checked. ADRs 0012 and 0014. Same geometry and hosting. |
| 2026-12-11 | Published the articulated domestic cat and harbour seal scans | Section 17.14, ADR 0015 |
| 2026-11-30 | Published all five models to the free Cloudflare host, added the one-step `models:publish` command, and recorded the foundation review | Owner authorization, section 17.13, ADR 0011 amendment |
| 2026-11-30 | Gave `/3d` the Species search field, shared filter panel and sort controls, and removed the Specimen record select | Owner feedback 7, section 17.12, ADR 0013 amendment |
| 2026-11-28 | Moved the gallery 3D entry after the lateral view, with a turntable thumbnail and stage that load the viewer only on click | Owner feedback 6, section 17.11, ADR 0012 amendment |
| 2026-11-28 | Compacted the settings into an accordion (wide) and tabs (narrow), moved explanations into ⓘ popovers, made the desktop stage taller and replaced the texture toggle with Original texture | Owner feedback 5, section 17.10 |
| 2026-11-27 | Added the SPEC-0018 red fox with an articulated mandible, part toggles and a jaw hinge | ADR 0015, section 17.9; derived orientation, scale and hinge await owner review |
| 2026-11-26 | Added turntable card previews and re-rendered all posters from one shared camera | ADR 0014, section 17.8; `models:turntable` replaces `models:poster` |
| 2026-11-21 | Refined Home discovery and adopted centred orbit with opt-in Auto Depth | Section 17.7 records the gallery and material fixes. The checked GLB packages are unchanged. |
| 2026-11-21 | Added the model catalog, independent scan identity and specimen-linked poster cards | ADR 0013, four draft packages and rendered posters, local review and asset approval remain separate |
| 2026-11-19 | Switched to surface-centred navigation, compact bottom settings, and native gallery 3D links | Section 17.5 and project status record local verification |
| 2026-11-18 | Added a single local draft-preview command and shared all inspection controls with the gallery | Loopback only, verified prepared asset, and settings closed on entry |
| 2026-11-13 | Implemented owner feedback 2: inline selected-model document/host, catalog discovery/filtering, camera controls/framing, reviewed midline plane, compact headings | ADR 0012; local checks and remaining publication/device gates are recorded in project status |
| 2026-11-13 | Applied owner feedback 1: larger stage, hidden right-side fullscreen settings, on-demand help/stats, individual/group resets, unlit and UV inspection, small roll correction | Owner selected drawer and confirmed 214 photos; see section 17.2 and current project status |
| 2026-11-13 | Completed local verification, corrected first-click hydration readiness, and prepared the implementation commit | 134 unit/component tests; 103 normal browser regressions; six full-model journeys verified across focused runs; no external publication or production release |
| 2026-11-13 | Implemented the local viewer/tooling and preserved original geometry; tested KTX2 packaging, recorded calibration, corrected blob-fetch CSP, and prepared a free asset-only release | See section 17.1; external publication remains pending |
| 2026-11-13 | Owner approved implementation; carried the plan from the stale preparation checkout onto current main and renumbered the 3D ADR to 0011 because comparison already owns 0010 | Branch `agent/specimen-3d-viewer`, base `ddbdc65`; unrelated owner edits retained |
| 2026-11-12 | Initial owner-review draft; replaces the earlier smaller-model/model-viewer/usage-billed-storage proposal with a full-quality custom Three.js viewer and free static delivery | Read-only three-file inventory and primary-source documentation; no renderer benchmark, conversion, infrastructure, or implementation yet |

## 19. Implementation initiation prompt (approved 2026-11-13)

```text
I approve docs/plans/3d-specimen-viewer.md. Begin implementing the specimen 3D viewer according to that plan and the repository's AGENTS.md.

Use the full-quality SPEC-0007 mosaic model first. Preserve its geometry and use one active logical model per specimen. Use the planned Three.js/React Three Fiber architecture and free asset-only hosting; do not enable paid services. Handle orientation and measurement-linked scaling through the maintenance workflow. Implement the agreed inspection controls, lighting, postprocessing, and accessible fallbacks.

Actively maintain the plan and canonical documentation as you discover evidence, make implementation decisions, or abandon an approach. Measure browser performance before proposing geometry reduction. Present any meaningful visual-quality tradeoff with evidence before promoting it. Complete authorized local implementation, preparation, and checks; prepare any external asset publication for concrete review before asking for the remaining account/publication authorization. Do not merge or deploy production without the normal release approval.
```

## 20. Research references

Primary sources checked on 2026-11-12; recheck unstable versions/limits at implementation time.

- [Sketchfab Model Inspector and UV-checker reference](https://sketchfab.com/blogs/community/inspect-models-and-textures-like-never-before/); owner screenshot supplies the Model Info reference. No claim of copied rendering or branding.
- [Three.js raycasting](https://threejs.org/docs/pages/Raycaster) and [three-mesh-bvh API](https://github.com/gkjohnson/three-mesh-bvh/blob/master/API.md), checked 2026-11-19.
- [Three.js unlit material](https://threejs.org/docs/pages/MeshBasicMaterial.html) and [material tone mapping](https://threejs.org/docs/pages/Material.html).
- [React Three Fiber installation and React major compatibility](https://r3f.docs.pmnd.rs/getting-started/installation).
- [React Three Fiber performance and demand rendering](https://r3f.docs.pmnd.rs/advanced/scaling-performance).
- [R3F v10 migration guide: alpha status and renderer/postprocessing compatibility](https://r3f.docs.pmnd.rs/next/migration/v10).
- [Three.js GLTFLoader: compression extensions and image-bitmap lifecycle](https://threejs.org/docs/pages/GLTFLoader.html).
- [Three.js KTX2Loader: transcoding into supported GPU formats](https://threejs.org/docs/pages/KTX2Loader.html).
- [Three.js TransformControls](https://threejs.org/docs/pages/TransformControls.html).
- [React Postprocessing EffectComposer](https://react-postprocessing.docs.pmnd.rs/effect-composer) and [SSAO](https://react-postprocessing.docs.pmnd.rs/effects/ssao).
- [Khronos KHR_texture_basisu](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_texture_basisu/README.md).
- [Khronos KHR_meshopt_compression and differences from EXT](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_meshopt_compression/README.md).
- [Meshoptimizer gltfpack: packaging, quantization, texture compression, and delivery](https://meshoptimizer.org/gltf/).
- [Cloudflare static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
- [Cloudflare Workers static asset limits](https://developers.cloudflare.com/workers/platform/limits/).
- [Cloudflare static asset setup and included hostname](https://developers.cloudflare.com/workers/static-assets/get-started/).
- [Cloudflare asset-only configuration](https://developers.cloudflare.com/workers/static-assets/binding/) and [routing](https://developers.cloudflare.com/workers/static-assets/).
- [Cloudflare static response headers, CORS, and immutable caching](https://developers.cloudflare.com/workers/static-assets/headers/).
