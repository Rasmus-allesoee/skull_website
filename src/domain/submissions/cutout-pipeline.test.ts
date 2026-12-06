import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { cutOutPhotos } from "../../../scripts/lib/cutout";
import { rulesConfig } from "../../../tests/fixtures/submissions/repository";

/**
 * The package-mode cut-out pipeline (scripts/lib/cutout.ts) with the models'
 * planes already cached, so neither the Python worker nor the checking model
 * runs: the trim to the checker's skull, checks, the owner's policy, the
 * cut-out image and the review sheet.
 */

const width = 900;
const height = 600;
const ellipse = `<ellipse cx="450" cy="280" rx="260" ry="150" fill="#fff"/>`;
let directory: string;

beforeAll(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "cutout-"));
});
afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

const svg = (body: string, background = "#000") =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${background}"/>${body}</svg>`,
  );

async function photo(body: string) {
  const bytes = new Uint8Array(
    await sharp(svg(body, "#0c0c0c")).jpeg({ quality: 92 }).toBuffer(),
  );
  return {
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

async function cachePlanes(
  view: string,
  sha256: string,
  primary: string,
  second: string,
  /** What the checking model (u2netp) finds; the primary by default. */
  checker = primary,
) {
  const prefix = path.join(directory, `${view}-${sha256.slice(0, 16)}`);
  for (const [model, body] of [
    ["birefnet-dynamic", primary],
    ["birefnet-lite", second],
    ["u2netp", checker],
  ] as const) {
    await sharp(svg(body)).greyscale().png().toFile(`${prefix}.${model}.png`);
  }
}

async function alphaAt(png: Uint8Array, x: number, y: number) {
  const { data, info } = await sharp(png)
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(info.channels).toBe(4);
  return data[(y * info.width + x) * 4 + 3]!;
}

// Real image processing: several seconds on a busy machine.
describe("cutOutPhotos", { timeout: 30_000 }, () => {
  it("uses a clean cut-out as is and writes a review sheet", async () => {
    const { bytes, sha256 } = await photo(ellipse);
    await cachePlanes("dorsal", sha256, ellipse, ellipse);
    const [result] = await cutOutPhotos([{ view: "dorsal", bytes, sha256 }], {
      workDirectory: directory,
      config: rulesConfig.photos.cutout,
      checker: rulesConfig.photos.checker,
      log: () => undefined,
    });
    expect(result!.assessment.outcome).toBe("clean");
    expect(result!.choice).toBe("as-is");
    expect(result!.method).toBe("birefnet-dynamic@2803060");
    expect(await alphaAt(result!.png, 450, 280)).toBe(255);
    expect(await alphaAt(result!.png, 20, 20)).toBe(0);
    expect(existsSync(path.join(directory, "review.jpg"))).toBe(true);
  });

  it("widens the outline when the models disagree on a dark background", async () => {
    const { bytes, sha256 } = await photo(ellipse);
    const extra = `${ellipse}<rect x="700" y="230" width="120" height="100" fill="#fff"/>`;
    // The checker sees the extra area too, so the trim keeps it.
    await cachePlanes("frontal", sha256, ellipse, extra, extra);
    const [result] = await cutOutPhotos([{ view: "frontal", bytes, sha256 }], {
      workDirectory: directory,
      config: rulesConfig.photos.cutout,
      checker: rulesConfig.photos.checker,
      log: () => undefined,
    });
    expect(result!.assessment.outcome).toBe("rough-edge");
    expect(result!.choice).toBe("rough-edge");
    expect(result!.method).toBe("birefnet-dynamic-rough@2803060");
    // Kept: the second model's extra area and a margin outside the ellipse.
    expect(await alphaAt(result!.png, 760, 280)).toBe(255);
    expect(await alphaAt(result!.png, 450, 128)).toBeGreaterThan(200);
  });

  it("waits for the owner when a new photo is needed, then applies the choice", async () => {
    const stand = `${ellipse}<rect x="430" y="400" width="40" height="200" fill="#fff"/>`;
    const { bytes, sha256 } = await photo(stand);
    // The checker sees the stand too, so the trim cannot remove it.
    await cachePlanes("ventral", sha256, stand, stand);
    const options = {
      workDirectory: directory,
      config: rulesConfig.photos.cutout,
      checker: rulesConfig.photos.checker,
      log: () => undefined,
    };
    const [undecided] = await cutOutPhotos(
      [{ view: "ventral", bytes, sha256 }],
      options,
    );
    expect(undecided!.assessment.outcome).toBe("retake");
    expect(undecided!.assessment.reasons).toEqual(["edge"]);
    expect(undecided!.choice).toBeNull();

    const [accepted] = await cutOutPhotos(
      [{ view: "ventral", bytes, sha256 }],
      { ...options, choices: { ventral: "as-is" } },
    );
    expect(accepted!.choice).toBe("as-is");
    await expect(
      cutOutPhotos([{ view: "ventral", bytes, sha256 }], {
        ...options,
        choices: { ventral: "reflection-cut" },
      }),
    ).rejects.toThrow("no mirror line");
  });
  it("trims a stand that the checker leaves out", async () => {
    const stand = `${ellipse}<rect x="430" y="400" width="40" height="200" fill="#fff"/>`;
    const { bytes, sha256 } = await photo(stand);
    await cachePlanes("dorsal", sha256, stand, stand, ellipse);
    const [result] = await cutOutPhotos([{ view: "dorsal", bytes, sha256 }], {
      workDirectory: directory,
      config: rulesConfig.photos.cutout,
      checker: rulesConfig.photos.checker,
      log: () => undefined,
    });
    expect(result!.trim.status).toBe("trimmed");
    expect(result!.assessment.outcome).toBe("clean");
    expect(result!.choice).toBe("as-is");
    expect(result!.method).toBe(
      `birefnet-dynamic-u2netp@2803060.${rulesConfig.photos.checker.version}`,
    );
    expect(await alphaAt(result!.png, 450, 280)).toBe(255);
    expect(await alphaAt(result!.png, 450, 590)).toBe(0);
  });

  it("does not trim when the checker found something else", async () => {
    const { bytes, sha256 } = await photo(ellipse);
    await cachePlanes(
      "oblique",
      sha256,
      ellipse,
      ellipse,
      `<circle cx="100" cy="100" r="30" fill="#fff"/>`,
    );
    const [result] = await cutOutPhotos([{ view: "oblique", bytes, sha256 }], {
      workDirectory: directory,
      config: rulesConfig.photos.cutout,
      checker: rulesConfig.photos.checker,
      log: () => undefined,
    });
    expect(result!.trim.status).toBe("refused");
    expect(result!.assessment.reasons).toEqual(["subject"]);
    expect(result!.choice).toBeNull();
    expect(result!.method).toBe("birefnet-dynamic@2803060");
    expect(await alphaAt(result!.png, 450, 280)).toBe(255);
  });
});
