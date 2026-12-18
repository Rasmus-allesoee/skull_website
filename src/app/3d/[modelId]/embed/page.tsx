import { notFound } from "next/navigation";
import { getModels } from "@/data/models";
import { ModelViewer } from "@/features/model-viewer/ModelViewer";
import "@/features/model-viewer/viewer.css";

export const metadata = {
  title: "3D inspection",
  robots: { index: false, follow: false },
};
export const dynamicParams = false;
export function generateStaticParams() {
  return getModels().map(({ modelId }) => ({ modelId }));
}
export default async function FieldModel({
  params,
}: {
  params: Promise<{ modelId: string }>;
}) {
  const { modelId } = await params;
  const model = getModels().find((m) => m.modelId === modelId);
  if (!model) notFound();
  return (
    <main className="model-embed-document field-document" id="main-content">
      <ModelViewer model={model} embedded field />
    </main>
  );
}
