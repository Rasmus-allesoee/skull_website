import { notFound } from "next/navigation";
import { getModels, getSpecimenModel } from "@/data/models";
import { ModelViewer } from "@/features/model-viewer/ModelViewer";
import "../viewer.css";

export const metadata = {
  title: "3D specimen",
  robots: { index: false, follow: false },
};
export function generateStaticParams() {
  return getModels().map((model) => ({
    taxonSlug: model.href.split("/")[2]!,
    specimenId: model.specimenId,
  }));
}
export default async function EmbeddedSpecimenModel({
  params,
}: {
  params: Promise<{ taxonSlug: string; specimenId: string }>;
}) {
  const { taxonSlug, specimenId } = await params;
  const model = getSpecimenModel(specimenId);
  if (!model || model.href.split("/")[2] !== taxonSlug) notFound();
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
