import { verifyCode } from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  outcomeResponse,
  readJsonRequest,
} from "@/server/submissions/runtime";

/** The emailed code, for a signed verified-email token. */
export function POST(request: Request) {
  return guarded(async () => {
    const read = await readJsonRequest(request);
    if ("response" in read) return read.response;
    return outcomeResponse(
      await verifyCode(intakeDependencies(), {
        challenge: read.body.challenge,
        code: read.body.code,
      }),
    );
  });
}
