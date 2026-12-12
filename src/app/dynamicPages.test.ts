// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dynamicPages = globSync("src/app/**/page.tsx").filter((file) =>
  file.includes("["),
);

describe("dynamic pages", () => {
  it("are found", () => {
    expect(dynamicPages.length).toBeGreaterThanOrEqual(6);
  });

  // On Vercel a page rendered on request cannot read `.generated`, so an
  // unknown address would answer 500 instead of 404. `next start` hides this,
  // because the files are still on disk.
  it.each(dynamicPages)("%s serves only its pre-rendered pages", (file) => {
    const source = readFileSync(file, "utf8");
    expect(source).toContain("export function generateStaticParams()");
    expect(source).toContain("export const dynamicParams = false;");
  });
});
