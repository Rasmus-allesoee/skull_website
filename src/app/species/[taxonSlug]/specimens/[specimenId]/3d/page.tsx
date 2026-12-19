import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { getExhibit, getSpecimenResolution } from "@/data/collection";
import { getSpecimenModel, getSpecimenModelPageParams } from "@/data/models";
import {
  ModelExhibit,
  modelPageMetadata,
} from "@/features/model-viewer/ModelExhibit";

interface Props {
  params: Promise<{ taxonSlug: string; specimenId: string }>;
}

// Every page is pre-rendered; any other address is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getSpecimenModelPageParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { specimenId } = await params;
  const model = getSpecimenModel(specimenId);
  return model ? modelPageMetadata(model) : {};
}

export default async function SpecimenModelPage({ params }: Props) {
  const { taxonSlug, specimenId } = await params;
  const resolution = getSpecimenResolution(taxonSlug, specimenId);
  if (!resolution) notFound();
  const model = getSpecimenModel(specimenId);
  if (!model || model.taxonSlug !== resolution.taxon.slug) notFound();
  if (resolution.redirect) permanentRedirect(model.href);
  const exhibit = getExhibit(taxonSlug, specimenId);
  if (!exhibit) notFound();
  return <ModelExhibit model={model} taxon={exhibit.taxon} />;
}
