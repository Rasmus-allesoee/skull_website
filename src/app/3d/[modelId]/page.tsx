import { notFound, permanentRedirect } from "next/navigation";

import { getPublishedTaxa } from "@/data/collection";
import { getModels } from "@/data/models";
import {
  ModelExhibit,
  modelPageMetadata,
} from "@/features/model-viewer/ModelExhibit";

interface Props {
  params: Promise<{ modelId: string }>;
}

function standaloneModels() {
  return getModels().filter(({ modelId }) => modelId.startsWith("MODEL-"));
}

// Every page is pre-rendered; any other address is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return standaloneModels().map(({ modelId }) => ({ modelId }));
}

export async function generateMetadata({ params }: Props) {
  const { modelId } = await params;
  const model = standaloneModels().find(
    (candidate) => candidate.modelId === modelId,
  );
  return model ? modelPageMetadata(model) : {};
}

export default async function StandaloneModelPage({ params }: Props) {
  const { modelId } = await params;
  const model = standaloneModels().find(
    (candidate) => candidate.modelId === modelId,
  );
  if (!model) notFound();
  if (model.specimenId) permanentRedirect(model.href);
  const taxon = getPublishedTaxa().find(
    ({ taxonId }) => taxonId === model.taxonId,
  );
  if (!taxon) notFound();
  return <ModelExhibit model={model} taxon={taxon} />;
}
