import { getSpecimenResolution } from "@/data/collection";
import { notFound, permanentRedirect } from "next/navigation";
import { getSpecimenModel, getSpecimenModelPageParams } from "@/data/models";
import { ModelViewer } from "@/features/model-viewer/ModelViewer";
import "@/features/model-viewer/viewer.css";

export const metadata = {
  title: "3D specimen",
  robots: { index: false, follow: false },
};
// Every page is pre-rendered; any other address is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getSpecimenModelPageParams();
}
export default async function EmbeddedSpecimenModel({
  params,
}: {
  params: Promise<{ taxonSlug: string; specimenId: string }>;
}) {
  const { taxonSlug, specimenId } = await params;
  const model = getSpecimenModel(specimenId);
  const route = getSpecimenResolution(taxonSlug, specimenId);
  if (!model || !route || model.taxonSlug !== route.taxon.slug) notFound();
  if (route.redirect) permanentRedirect(model.href + "/embed");
  return (
    <main id="main-content" className="model-embed-document">
      <ModelViewer model={model} embedded />
      <noscript>
        <a href={model.href} target="_top">
          Open the specimen 3D page
        </a>
      </noscript>
    </main>
  );
}
