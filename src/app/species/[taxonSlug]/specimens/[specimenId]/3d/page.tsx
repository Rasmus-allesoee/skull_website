import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { getExhibit, getTaxonSlugResolution } from "@/data/collection";
import { getSpecimenModel, getSpecimenModelParams } from "@/data/models";
import {
  ModelExhibit,
  modelPageMetadata,
} from "@/features/model-viewer/ModelExhibit";

interface Props {
  params: Promise<{ taxonSlug: string; specimenId: string }>;
}

export function generateStaticParams() {
  return getSpecimenModelParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { specimenId } = await params;
  const model = getSpecimenModel(specimenId);
  return model ? modelPageMetadata(model) : {};
}

export default async function SpecimenModelPage({ params }: Props) {
  const { taxonSlug, specimenId } = await params;
  const resolution = getTaxonSlugResolution(taxonSlug);
  if (!resolution) notFound();
  const model = getSpecimenModel(specimenId);
  if (!model || model.taxonSlug !== resolution.taxon.slug) notFound();
  if (resolution.redirect) permanentRedirect(model.href);
  const exhibit = getExhibit(taxonSlug, specimenId);
  if (!exhibit) notFound();
  return <ModelExhibit model={model} taxon={exhibit.taxon} />;
}
