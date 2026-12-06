import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import sharp from "sharp";

import {
  checkerInput,
  findSubject,
} from "../../src/domain/submissions/checker";
import type { CheckerConfig } from "../../src/domain/submissions/checker";
import type { Plane } from "../../src/domain/submissions/cutout";
import { fromRepositoryRoot } from "./paths";

/**
 * The checking model in Node (submission plan section 6.1, owner decision
 * Q8): u2netp through `onnxruntime-web`'s WebAssembly build, the same
 * runtime and the same pure steps (`checker.ts`) as the form's photo
 * worker. Sharp prepares the pixels.
 */

type Runtime = typeof import("onnxruntime-web");
type Session = import("onnxruntime-web").InferenceSession;

let loaded: Promise<{ ort: Runtime; session: Session }> | null = null;

export function checkerModelPath(config: CheckerConfig): string {
  return fromRepositoryRoot("content", "submissions", "checker", config.file);
}

function load(config: CheckerConfig) {
  loaded ??= (async () => {
    const bytes = await readFile(checkerModelPath(config));
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (sha256 !== config.sha256) {
      throw new Error(
        `${config.file} does not match its SHA-256 in rules-config.json (photos.checker).`,
      );
    }
    // Imported on first use, so code that only reads cached planes never
    // loads the runtime.
    const ort = await import("onnxruntime-web");
    ort.env.wasm.numThreads = 1;
    const session = await ort.InferenceSession.create(bytes);
    return { ort, session };
  })();
  return loaded;
}

/**
 * The skull's probability for a photo, at the checker's working size (the
 * photo upright, its long edge `working_long_edge` pixels).
 */
export async function subjectOf(
  bytes: Uint8Array,
  config: CheckerConfig,
): Promise<Plane> {
  const { ort, session } = await load(config);
  const edge = config.working_long_edge;
  const { data, info } = await sharp(bytes, { failOn: "error" })
    .rotate()
    .resize(edge, edge, { fit: "inside" })
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const size = config.input_px;
  return findSubject({
    width: info.width,
    height: info.height,
    config,
    sample: async (region) =>
      checkerInput(
        await sharp(data, {
          raw: { width: info.width, height: info.height, channels: 3 },
        })
          .extract({
            left: region.x,
            top: region.y,
            width: region.width,
            height: region.height,
          })
          .resize(size, size, { fit: "fill", kernel: "lanczos3" })
          .raw()
          .toBuffer(),
        3,
        size,
      ),
    infer: async (tensor) => {
      const outputs = await session.run({
        [session.inputNames[0]!]: new ort.Tensor("float32", tensor, [
          1,
          3,
          size,
          size,
        ]),
      });
      // u2netp lists its fused map first, then its side outputs.
      return outputs[session.outputNames[0]!]!.data as Float32Array;
    },
  });
}
