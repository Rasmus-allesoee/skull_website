import { startSubmission } from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  outcomeResponse,
  readJsonRequest,
  remoteIp,
} from "@/server/submissions/runtime";

/** Checks the answers again and returns the payload and an upload token. */
export function POST(request: Request) {
  return guarded(async () => {
    const read = await readJsonRequest(request);
    if ("response" in read) return read.response;
    return outcomeResponse(
      await startSubmission(intakeDependencies(), {
        email_token: read.body.email_token,
        turnstile: read.body.turnstile,
        submission: read.body.submission,
        remoteIp: remoteIp(request),
      }),
    );
  });
}
