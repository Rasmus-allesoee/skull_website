import { finishSubmission } from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  outcomeResponse,
  readJsonRequest,
  siteOrigin,
} from "@/server/submissions/runtime";

/** Verifies the uploads, stores the submission and starts processing. */
export function POST(request: Request) {
  return guarded(async () => {
    const read = await readJsonRequest(request);
    if ("response" in read) return read.response;
    return outcomeResponse(
      await finishSubmission(intakeDependencies(), {
        upload_token: read.body.upload_token,
        payload: read.body.payload,
        origin: siteOrigin(request),
      }),
    );
  });
}
