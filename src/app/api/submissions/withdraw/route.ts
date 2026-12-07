import { withdrawSubmission } from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  outcomeResponse,
  readJsonRequest,
} from "@/server/submissions/runtime";

/**
 * Withdraws a submission with its status token (plan section 4.7). Works
 * while intake is paused, so nobody is stuck with a submission they regret.
 */
export function POST(request: Request) {
  return guarded(async () => {
    const read = await readJsonRequest(request);
    if ("response" in read) return read.response;
    return outcomeResponse(
      await withdrawSubmission(intakeDependencies(), {
        status_token: read.body.status_token,
      }),
    );
  });
}
