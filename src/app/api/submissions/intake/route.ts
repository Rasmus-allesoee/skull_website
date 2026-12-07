import { availability } from "@/server/submissions/intake";
import { intakeDependencies, noStore } from "@/server/submissions/runtime";

/** Whether hosted intake is open, and the public Turnstile site key. */
export function GET() {
  return Response.json(availability(intakeDependencies()), {
    headers: noStore,
  });
}
