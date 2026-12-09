import { availability } from "@/server/submissions/intake";
import { intakeDependencies, noStore } from "@/server/submissions/runtime";

/** Whether hosted intake is open, and the public Turnstile site key. */
export async function GET() {
  return Response.json(await availability(intakeDependencies()), {
    headers: noStore,
  });
}
