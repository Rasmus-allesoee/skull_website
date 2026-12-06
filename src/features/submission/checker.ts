import { checkerInput, findSubject } from "@/domain/submissions/checker";
import type { CheckerConfig, Region } from "@/domain/submissions/checker";
import type { Plane } from "@/domain/submissions/cutout";

/**
 * The checking model in the browser (ADR 0019, owner decision Q6): u2netp
 * through onnxruntime-web's single-threaded WebAssembly build, in the photo
 * worker (or on the main thread where the browser has no OffscreenCanvas).
 * The model is copied into `public/submission-checker/` at build time
 * (`scripts/copy-submission-checker.mjs`); the bundler emits the runtime's
 * WebAssembly file. Both load on the first photo with a background, and the
 * model is checked against its SHA-256 before use. The steps and decisions
 * are the shared `@/domain/submissions/checker`.
 */

type Runtime = typeof import("onnxruntime-web/wasm");
type Session = import("onnxruntime-web/wasm").InferenceSession;

let loading: Promise<{ ort: Runtime; session: Session }> | null = null;

function origin() {
  // A worker started from a blob: URL reports the page's origin here.
  return globalThis.location.origin;
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function load(config: CheckerConfig) {
  if (!loading) {
    loading = (async () => {
      const ort = await import("onnxruntime-web/wasm");
      // One thread, no proxy worker: the page is not cross-origin isolated,
      // and the photo worker already keeps the work off the main thread.
      // The bundler emits the runtime's WebAssembly file with a content hash.
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      const name = `${config.file.replace(/\.onnx$/, "")}-${config.version}.onnx`;
      const response = await fetch(`${origin()}/submission-checker/${name}`);
      if (!response.ok) {
        throw new Error(
          `The photo checker could not be loaded (HTTP ${response.status}).`,
        );
      }
      const bytes = await response.arrayBuffer();
      if ((await sha256(bytes)) !== config.sha256) {
        throw new Error("The photo checker did not match its checksum.");
      }
      const session = await ort.InferenceSession.create(new Uint8Array(bytes), {
        executionProviders: ["wasm"],
      });
      return { ort, session };
    })();
    // A failed load (for example offline) may be retried with the next photo.
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

/**
 * The skull's probability at `width` × `height`. `sample` draws a region of
 * that image at the model's square input size and returns its RGBA pixels.
 */
export async function findSubjectInBrowser(input: {
  width: number;
  height: number;
  sample: (region: Region, size: number) => Promise<ArrayLike<number>>;
  config: CheckerConfig;
}): Promise<Plane> {
  const { ort, session } = await load(input.config);
  const size = input.config.input_px;
  return findSubject({
    width: input.width,
    height: input.height,
    config: input.config,
    sample: async (region) =>
      checkerInput(await input.sample(region, size), 4, size),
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
