import {
  authorizeUpload,
  maximumPhotoBytes,
} from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  noStore,
} from "@/server/submissions/runtime";
import { writeLocalUpload } from "@/server/submissions/store";

/**
 * Uploads into the local stand-in store, for testing hosted mode without an
 * account (plan section 9.3). Refused on Vercel and whenever a Blob store
 * is connected.
 */
export function PUT(request: Request) {
  return guarded(async () => {
    const deps = intakeDependencies();
    const refuse = (status: number, message: string) =>
      Response.json(
        { error: "invalid", message },
        { status, headers: noStore },
      );
    if (deps.store.kind !== "local" || deps.environment.stage !== "local") {
      return refuse(404, "Not available.");
    }
    const origin = request.headers.get("origin");
    if (origin !== null && origin !== new URL(request.url).origin) {
      return refuse(403, "This request came from another site.");
    }
    const url = new URL(request.url);
    const pathname = url.searchParams.get("pathname") ?? "";
    const allowed = await authorizeUpload(deps, {
      upload_token: request.headers.get("x-upload-token"),
      pathname,
    });
    if (!allowed.ok) return refuse(allowed.status, allowed.message);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (
      bytes.length > maximumPhotoBytes ||
      bytes.length !== allowed.value.bytes
    ) {
      return refuse(413, "The photo is not the declared size.");
    }
    if (
      request.headers.get("content-type")?.split(";")[0]?.trim() !==
      allowed.value.media_type
    ) {
      return refuse(415, "The photo is not the declared type.");
    }
    await writeLocalUpload(pathname, bytes);
    return Response.json({ pathname }, { headers: noStore });
  });
}
