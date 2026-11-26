import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { format, resolveConfig } from "prettier";
import { chromium } from "@playwright/test";

import {
  modelSchema,
  type ModelDeclaration,
  type ModelRecord,
} from "../../src/domain/models/model";
import {
  turntableSpec,
  turntableSpritePath,
} from "../../src/domain/models/turntable";
import { fromRepositoryRoot } from "../lib/paths";
import { sha256 } from "./glb";

const site = "http://127.0.0.1:3000";

/**
 * A dev-server reload during capture disposes textures and silently yields
 * black silhouettes. Reject any frame whose lit surface collapses relative to
 * the sequence median.
 */
async function assertLitFrames(modelId: string, frames: Buffer[]) {
  const lit = await Promise.all(
    frames.map(async (frame) => {
      const pixels = await sharp(frame)
        .resize(250, 145)
        .greyscale()
        .raw()
        .toBuffer();
      let count = 0;
      for (const value of pixels) if (value > 70) count++;
      return count / pixels.length;
    }),
  );
  const median = [...lit].sort((a, b) => a - b)[Math.floor(lit.length / 2)]!;
  const failed = lit.flatMap((share, index) =>
    share < median * 0.25 ? [index] : [],
  );
  if (median < 0.02 || failed.length)
    throw new Error(
      `${modelId}: frames ${failed.join(", ") || "all"} lost their lit surface (was the dev server reloaded during capture?). Nothing was written; rerun.`,
    );
}

/**
 * Render each selected model's poster and turntable sheet from the viewer
 * itself, so card previews match the interactive appearance exactly. Requires
 * the local draft preview (`pnpm models:preview`) to be running.
 */
export async function renderTurntables(
  declarations: ModelDeclaration[],
  options: { headed?: boolean } = {},
) {
  const compiled = JSON.parse(
    await readFile(fromRepositoryRoot(".generated/models-v2.json"), "utf8"),
  ) as ModelRecord[];
  await fetch(site).catch(() => {
    throw new Error(
      "Start the local draft preview first: pnpm models:preview (all drafts)",
    );
  });
  const spec = turntableSpec;
  const browser = await chromium.launch({
    headless: !options.headed,
    args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
  });
  const review = fromRepositoryRoot(".staging/models/turntables");
  // Writing a declaration restarts the watching dev server, so all outputs
  // are written only after every capture has finished.
  const outputs: {
    declaration: ModelDeclaration;
    poster: Buffer;
    sheet: Buffer;
    frame: Buffer;
  }[] = [];
  await mkdir(review, { recursive: true });
  try {
    for (const declaration of declarations) {
      const record = compiled.find((m) => m.modelId === declaration.modelId);
      if (!record?.preview)
        throw new Error(
          `${declaration.modelId} is not in the running draft preview; restart pnpm models:preview without --model`,
        );
      const page = await browser.newPage({
        viewport: { width: 1280, height: 900 },
      });
      page.setDefaultTimeout(240_000);
      await page.goto(site + record.href);
      await page.getByRole("button", { name: /Load 3D model/ }).click();
      await page
        .waitForFunction(() => Boolean(window.__skullTurntable))
        .catch(async (error: Error) => {
          const status = await page
            .locator(".model-stage")
            .first()
            .innerText()
            .catch(() => "");
          throw new Error(
            `${declaration.modelId} did not become ready: ${error.message}\n${status.slice(0, 600)}`,
          );
        });
      const frames: Buffer[] = [];
      for (let index = 0; index < spec.frames; index++) {
        const url = await page.evaluate(
          (i) => window.__skullTurntable!.capture(i),
          index,
        );
        frames.push(Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
        process.stdout.write(
          `\r${declaration.modelId}: frame ${index + 1}/${spec.frames}`,
        );
      }
      process.stdout.write("\n");
      await page.close();

      await assertLitFrames(declaration.modelId, frames);
      const first = await sharp(frames[0]).metadata();
      if (
        first.width !== spec.renderWidth ||
        first.height !== spec.renderHeight
      )
        throw new Error("Capture size differs from the turntable spec");
      const poster = await sharp(frames[0])
        .resize(spec.posterWidth, spec.posterHeight, { kernel: "lanczos3" })
        .webp({ quality: 88 })
        .toBuffer();
      const tiles = await Promise.all(
        frames.map((frame) =>
          sharp(frame)
            .resize(spec.frameWidth, spec.frameHeight, { kernel: "lanczos3" })
            .png()
            .toBuffer(),
        ),
      );
      const sheet = await sharp({
        create: {
          width: spec.columns * spec.frameWidth,
          height: spec.rows * spec.frameHeight,
          channels: 3,
          background: spec.background,
        },
      })
        .composite(
          tiles.map((input, index) => ({
            input,
            left: (index % spec.columns) * spec.frameWidth,
            top: Math.floor(index / spec.columns) * spec.frameHeight,
          })),
        )
        .webp({ quality: 80, effort: 6, smartSubsample: true })
        .toBuffer();
      outputs.push({ declaration, poster, sheet, frame: frames[0]! });
    }
  } finally {
    await browser.close();
  }
  for (const { declaration, poster, sheet, frame } of outputs) {
    const sheetUrl = turntableSpritePath(declaration.modelId);
    await writeFile(
      fromRepositoryRoot("public", declaration.poster.slice(1)),
      poster,
    );
    await writeFile(fromRepositoryRoot("public", sheetUrl.slice(1)), sheet);
    // Keep the lossless frame 0 locally for poster review; ignored by Git.
    await writeFile(
      path.join(review, `${declaration.modelId}-frame-0.png`),
      frame,
    );
    const updated = modelSchema.parse({
      ...declaration,
      turntable: {
        path: sheetUrl,
        frames: spec.frames,
        columns: spec.columns,
        rows: spec.rows,
        frameWidth: spec.frameWidth,
        frameHeight: spec.frameHeight,
        bytes: sheet.length,
        sha256: sha256(sheet),
      },
    });
    const file = fromRepositoryRoot(
      `content/models/${declaration.modelId}.json`,
    );
    await writeFile(
      file,
      await format(JSON.stringify(updated), {
        ...(await resolveConfig(file)),
        parser: "json",
      }),
    );
    console.log(
      `Saved ${declaration.modelId}: poster ${poster.length} bytes; turntable ${sheet.length} bytes (${spec.frames} frames).`,
    );
  }
}
