import { readStatus } from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  outcomeResponse,
  readJsonRequest,
} from "@/server/submissions/runtime";

/**
 * A submission's status. The token travels in the body, never in the URL,
 * so it stays out of logs (plan section 4.7).
 */
export function POST(request: Request) {
  return guarded(async () => {
    const read = await readJsonRequest(request);
    if ("response" in read) return read.response;
    return outcomeResponse(
      await readStatus(intakeDependencies(), {
        status_token: read.body.status_token,
      }),
    );
  });
}
