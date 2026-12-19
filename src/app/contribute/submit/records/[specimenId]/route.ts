import { getCorrectionBases } from "@/data/submissions";
export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(getCorrectionBases()).map((specimenId) => ({
    specimenId,
  }));
}
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ specimenId: string }> },
) {
  const { specimenId } = await params;
  const bases = getCorrectionBases();
  return Object.hasOwn(bases, specimenId)
    ? Response.json(bases[specimenId], {
        headers: { "X-Robots-Tag": "noindex" },
      })
    : new Response(null, { status: 404 });
}
