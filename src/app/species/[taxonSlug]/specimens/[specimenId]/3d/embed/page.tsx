import { notFound } from "next/navigation";
import { getSpecimenModel, getSpecimenModelParams } from "@/data/models";
import { ModelViewer } from "@/features/model-viewer/ModelViewer";
import "@/features/model-viewer/viewer.css";

export const metadata = {
  title: "3D specimen",
  robots: { index: false, follow: false },
};
// Every page is pre-rendered; any other address is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getSpecimenModelParams();
}
export default async function EmbeddedSpecimenModel({
  params,
}: {
  params: Promise<{ taxonSlug: string; specimenId: string }>;
}) {
  const { taxonSlug, specimenId } = await params;
  const model = getSpecimenModel(specimenId);
  if (!model || model.taxonSlug !== taxonSlug) notFound();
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
