// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { subjectOf } from "../../../scripts/lib/checker";
import { rulesConfig } from "../../../tests/fixtures/submissions/repository";

/**
 * The checking model itself (u2netp through onnxruntime-web's WebAssembly
 * build, `scripts/lib/checker.ts`), on a synthetic photo: a pale, textured
 * oval on a dark cloth. The model file's checksum is verified on load.
 */

const width = 1200;
const height = 800;

async function photo() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><radialGradient id="bone"><stop offset="0" stop-color="#f2e8d0"/><stop offset="1" stop-color="#c9b48c"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="#141414"/>
    <ellipse cx="600" cy="400" rx="330" ry="190" fill="url(#bone)"/>
    <circle cx="460" cy="360" r="55" fill="#2a2418"/>
  </svg>`;
  return new Uint8Array(
    await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer(),
  );
}

describe("subjectOf", { timeout: 60_000 }, () => {
  it("finds the skull-like subject and not the background", async () => {
    const subject = await subjectOf(await photo(), rulesConfig.photos.checker);
    expect(subject.width).toBe(rulesConfig.photos.checker.working_long_edge);
    expect(subject.height).toBe(683);
    const at = (x: number, y: number) =>
      subject.data[
        Math.round((y * subject.height) / height) * subject.width +
          Math.round((x * subject.width) / width)
      ]!;
    expect(at(700, 400)).toBeGreaterThan(0.5);
    expect(at(40, 40)).toBeLessThan(0.1);
    expect(at(1160, 760)).toBeLessThan(0.1);
    // Most of the oval, and little else, is subject.
    let inside = 0;
    let found = 0;
    let both = 0;
    for (let y = 0; y < subject.height; y++) {
      for (let x = 0; x < subject.width; x++) {
        const px = (x * width) / subject.width;
        const py = (y * height) / subject.height;
        const oval = ((px - 600) / 330) ** 2 + ((py - 400) / 190) ** 2 <= 1;
        const yes = subject.data[y * subject.width + x]! >= 0.5;
        if (oval) inside++;
        if (yes) found++;
        if (oval && yes) both++;
      }
    }
    expect(both / (inside + found - both)).toBeGreaterThan(0.8);
  });
});
