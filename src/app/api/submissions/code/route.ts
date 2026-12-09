import { requestCode } from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  outcomeResponse,
  readJsonRequest,
  remoteIp,
} from "@/server/submissions/runtime";

/** "Send code": Turnstile, then a six-digit code by email (owner decision Q7). */
export function POST(request: Request) {
  return guarded(async () => {
    const read = await readJsonRequest(request);
    if ("response" in read) return read.response;
    return outcomeResponse(
      await requestCode(intakeDependencies(), {
        email: read.body.email,
        turnstile: read.body.turnstile,
        remoteIp: remoteIp(request),
      }),
    );
  });
}
