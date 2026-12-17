# ADR 0021: Specimen photographs on a free static host with fixed variants

- **Status:** Accepted
- **Date:** 2026-12-16
- **Owners:** Project maintainer
- **Supersedes:** [ADR 0003](0003-curated-web-media-in-git.md) for specimen photographs only

## Context

ADR 0003 kept every published specimen photograph in Git under `public/media/specimens/` and let Vercel's image optimization resize them on request. The specimen submission system (ADR 0016, plan section 9.4, owner decision P6) changes three things:

1. Approved submissions publish themselves, so the collection can grow by many specimens a month. Git media grows by about 1.4 MB per specimen.
2. Vercel Hobby allows 5,000 image transformations a month and then stops optimizing for 30 days. Every photograph is requested at up to 12 widths in 2 formats and several qualities.
3. A photo committed to the public repository cannot be fully withdrawn. A contributor may ask for one to be taken down.

## Decision

- **Fixed variants.** Publication writes each photograph once as its full-size master (at most 3,200 px, unchanged from ADR 0003) and as WebP variants 320, 480, 640, 800, 1,024 and 1,600 px wide at quality 85, every one below the master's own width. The steps of 1.25–1.6× keep what a browser downloads close to what it displays. Next.js uses a custom image loader (`src/lib/imageLoader.ts`) whose widths are exactly these, so no page ever asks a server to resize an image.
- **Free static host.** The files are static assets of a separate Cloudflare Worker, `skull-collection-media`, on the free account that already serves the 3D models. Requests to static assets are free and unlimited; the Worker has no script and no billable bindings. Each photo lives at `specimens/{SPEC-ID}/{view}-{hash}/{width}.webp`, where the hash covers the master's SHA-256 and the variant widths and quality; a changed photo, or changed variant settings, gets a new folder, so every published path is immutable and cached for a year. The host sends CORS headers so the Compare PNG export can draw the photos.
- **Recorded facts, not files, in the public repository.** `content/media-files/{SPEC-ID}.json` records each photo's host path, bytes, SHA-256, dimensions, subject bounds, hit path, duplicate fingerprint and variants. Only the publication command writes it. The build reads it instead of opening image files, so builds need neither the files nor the host.
- **Private archive.** A private repository, `skull-collection-media`, holds exactly what the host serves. Every deployment is made from it, by the owner's machine or by the review repository's publish workflow, and verified byte for byte on the host before any page refers to the files.
- **Takedown and rollback.** A takedown deletes the photo from the archive, redeploys the host and removes its record through an ordinary pull request. A site rollback keeps working because published paths never change. The host itself can be rolled back to an earlier Worker version.
- **Other images stay in Git.** Home, map, methodology, preparation and comparison-reference images do not grow with the collection. The build writes their fixed variants into ignored `public/_img/`, so they also need no runtime transformation.

## Consequences

### Positive

- Zero runtime image transformations, however large the collection grows.
- The public repository stops growing with photographs, and a photo can be withdrawn from the public site.
- Builds are faster: they no longer decode every photo.

### Costs and constraints

- The free plan allows 20,000 files per Worker version. At six photos and up to seven files each, one host holds about 470 specimens. The publication command refuses to pass 19,000 files; the next host is a second Worker named in the records' `origin`, so existing paths never move.
- The archive repository grows by about 1.8 MB per specimen. Review it at 1 GB.
- Publication needs a Cloudflare token in the review repository and write access to the archive repository.
- The site depends on one more origin for photographs. Its availability is Cloudflare's static-asset network.

## Alternatives considered

- **Keep Vercel optimization and add a paid plan:** removes the cap, not the Git growth or the takedown problem, and costs money.
- **Cloudflare R2 or Images:** R2 needs a payment method on file, and Cloudflare Images is paid.
- **AVIF as well as WebP:** Vercel served AVIF at about half the bytes to browsers that accept it (13.3 KB against 26.5 KB WebP for the raccoon dog's lateral photo at 640 px). A static host cannot choose a format per request, a `<picture>` element for every image would double the files and halve the specimens one host holds, and the WebP variants match Vercel's WebP output in bytes (27.0 KB). Pages that showed AVIF thumbnails load somewhat more bytes; revisit if a page's budget suffers. Measured on 2026-12-17 with the final ladder: on a 1440 × 900 desktop the Species catalog loads 303 → 493 KiB of images and Home 338 → 448 KiB, while above-the-fold images on a 375 px phone stay within the 250 KB budget (11 → 34 KiB and 47 → 59 KiB), and lab LCP under mobile throttling stayed at production's level.
- **Build variants into the Vercel deployment:** removes transformations but keeps photographs in Git.
- **No archive, rebuild from the host:** a lost account would lose every published photograph.

## Review triggers

- The archive repository passes 1 GB, or a host passes 15,000 files.
- Cloudflare changes static-asset pricing or limits.
- A photograph needs a format other than WebP, or a page's image bytes threaten its performance budget.
