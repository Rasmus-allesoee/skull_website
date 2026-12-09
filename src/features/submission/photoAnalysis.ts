import type { CanonicalView } from "@/domain/content/types";
import type { RulesConfig } from "@/domain/submissions/config";

import type { PhotoJob, PhotoJobReply } from "./photo.worker";
import type { ProcessResult } from "./photoProcessing";

/**
 * Runs photo analysis in a Web Worker when the browser can draw off the main
 * thread (`OffscreenCanvas`), and on the main thread otherwise (plan
 * section 4.8). Photos are processed one at a time, which bounds memory on
 * phones when several are added at once.
 */

let worker: Worker | null = null;
let workerBroken = false;
let nextId = 0;
const pending = new Map<number, (reply: PhotoJobReply) => void>();
let queue: Promise<unknown> = Promise.resolve();

function canUseWorker() {
  return (
    !workerBroken &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    "convertToBlob" in OffscreenCanvas.prototype
  );
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./photo.worker.ts", import.meta.url), {
      type: "module",
      name: "photo-analysis",
    });
    worker.addEventListener("message", (event: MessageEvent<PhotoJobReply>) => {
      pending.get(event.data.id)?.(event.data);
      pending.delete(event.data.id);
    });
    worker.addEventListener("error", () => {
      workerBroken = true;
      for (const [id, resolve] of pending) {
        resolve({ id, error: "The photo checker stopped." });
      }
      pending.clear();
      worker?.terminate();
      worker = null;
    });
  }
  return worker;
}

async function onMainThread(
  file: Blob,
  view: CanonicalView,
  config: RulesConfig,
): Promise<ProcessResult> {
  const { processPhoto } = await import("./photoProcessing");
  return processPhoto(file, view, config);
}

async function inWorker(
  file: Blob,
  view: CanonicalView,
  config: RulesConfig,
): Promise<ProcessResult> {
  const id = (nextId += 1);
  const reply = await new Promise<PhotoJobReply>((resolve) => {
    pending.set(id, resolve);
    getWorker().postMessage({ id, file, view, config } satisfies PhotoJob);
  });
  if ("result" in reply) return reply.result;
  // A worker failure (for example a decoder the worker lacks) is retried once
  // on the main thread before it reaches the person.
  return onMainThread(file, view, config);
}

export function analysePhoto(
  file: Blob,
  view: CanonicalView,
  config: RulesConfig,
): Promise<ProcessResult> {
  const run = () =>
    canUseWorker()
      ? inWorker(file, view, config)
      : onMainThread(file, view, config);
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
}
