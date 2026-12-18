import { issueSignedToken } from "@vercel/blob";
import { handleUploadPresigned } from "@vercel/blob/client";
import type { HandleUploadPresignedBody } from "@vercel/blob/client";

import { authorizeUpload } from "@/server/submissions/intake";
import {
  guarded,
  intakeDependencies,
  noStore,
  readJsonRequest,
} from "@/server/submissions/runtime";

/**
 * Presigned upload links for the private Blob store (plan section 10.1).
 * The browser's upload token names each allowed path, size and media type;
 * the link is valid for that one photo for ten minutes. No read-write token is
 * involved: the link is signed with the deployment's OIDC credentials.
 */
export function POST(request: Request) {
  return guarded(async () => {
    const deps = intakeDependencies();
    if (deps.store.kind !== "blob") {
      return Response.json(
        { error: "not-found", message: "Uploads go to the local store." },
        { status: 404, headers: noStore },
      );
    }
    const read = await readJsonRequest(request);
    if ("response" in read) return read.response;
    let refusal: Response | null = null;
    try {
      const result = await handleUploadPresigned({
        body: read.body as unknown as HandleUploadPresignedBody,
        request,
        getSignedToken: async (pathname, clientPayload) => {
          const allowed = await authorizeUpload(deps, {
            upload_token: clientPayload,
            pathname,
          });
          if (!allowed.ok) {
            refusal = Response.json(
              { error: allowed.error, message: allowed.message },
              { status: allowed.status, headers: noStore },
            );
            throw new Error(allowed.message);
          }
          const constraints = {
            allowedContentTypes: [allowed.value.media_type],
            maximumSizeInBytes: allowed.value.bytes,
          };
          return {
            token: await issueSignedToken({
              pathname,
              operations: ["put"],
              ...constraints,
              validUntil: Date.now() + 600_000,
            }),
            urlOptions: {
              ...constraints,
              addRandomSuffix: false,
              // A retried upload replaces the first attempt.
              allowOverwrite: true,
            },
          };
        },
      });
      return Response.json(result, { headers: noStore });
    } catch (error) {
      if (refusal) return refusal;
      throw error;
    }
  });
}
