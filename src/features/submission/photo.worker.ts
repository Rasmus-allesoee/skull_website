/// <reference lib="webworker" />
import type { CanonicalView } from "@/domain/content/types";
import type { RulesConfig } from "@/domain/submissions/config";

import { processPhoto } from "./photoProcessing";
import type { ProcessResult } from "./photoProcessing";

/** Photo analysis off the main thread; see `photoProcessing.ts`. */
export interface PhotoJob {
  id: number;
  file: Blob;
  view: CanonicalView;
  config: RulesConfig;
}

export type PhotoJobReply =
  { id: number; result: ProcessResult } | { id: number; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.addEventListener("message", async (event: MessageEvent<PhotoJob>) => {
  const { id, file, view, config } = event.data;
  try {
    const result = await processPhoto(file, view, config);
    const transfer = result.ok ? [result.photo.bytes.buffer] : [];
    scope.postMessage({ id, result } satisfies PhotoJobReply, transfer);
  } catch (error) {
    scope.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
    } satisfies PhotoJobReply);
  }
});
