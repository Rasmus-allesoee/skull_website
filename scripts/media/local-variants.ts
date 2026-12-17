import { writeLocalImageVariants } from "../lib/local-image-variants";

/**
 * `pnpm media:variants`: the build-time variants of the site's own images
 * under `public/media/` (ADR 0021). Runs before `next build` and `next dev`.
 */
try {
  const { sources, written } = await writeLocalImageVariants();
  console.log(
    `Image variants: ${sources} images under public/media/, ${written} variant(s) written to public/_img/.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
