import { loadRevision } from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  outcomeResponse,
  readJsonRequest,
} from "@/server/submissions/runtime";

/**
 * The latest revision's answers, for the form to open when the curator has
 * asked for changes. The status token travels in the body, never the URL.
 */
export function POST(request: Request) {
  return guarded(async () => {
    const read = await readJsonRequest(request);
    if ("response" in read) return read.response;
    return outcomeResponse(
      await loadRevision(intakeDependencies(), {
        status_token: read.body.status_token,
      }),
    );
  });
}
