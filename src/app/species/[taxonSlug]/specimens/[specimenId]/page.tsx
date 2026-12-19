import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { createPageMetadata } from "@/config/metadata";
import {
  getSpecimenRoutes,
  getExhibit,
  getSpecimenResolution,
} from "@/data/collection";
import { ExhibitPage } from "@/features/exhibit/ExhibitPage";

interface SpecimenPageProps {
  params: Promise<{ taxonSlug: string; specimenId: string }>;
}

// Every page is pre-rendered; any other address is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getSpecimenRoutes().map(({ taxonSlug, specimenId }) => ({
    taxonSlug,
    specimenId,
  }));
}

export async function generateMetadata({
  params,
}: SpecimenPageProps): Promise<Metadata> {
  const { taxonSlug, specimenId } = await params;
  const resolution = getSpecimenResolution(taxonSlug, specimenId);
  if (!resolution) return {};
  const exhibit = getExhibit(resolution.taxon.slug, specimenId);
  if (!exhibit) return {};
  const name = exhibit.taxon.names.english ?? exhibit.taxon.scientificName;
  const title = `${name} skull · ${specimenId}`;
  const image = exhibit.media.find((asset) => asset.view === "lateral");
  return createPageMetadata({
    title,
    description: `Multi-view photography, measurements, and collection data for exact ${name} skull specimen ${specimenId}.`,
    path: `/species/${exhibit.taxon.slug}/specimens/${specimenId}`,
    image: image?.publicPath,
  });
}

export default async function SpecimenPage({ params }: SpecimenPageProps) {
  const { taxonSlug, specimenId } = await params;
  const resolution = getSpecimenResolution(taxonSlug, specimenId);
  if (!resolution) notFound();
  if (resolution.redirect) {
    permanentRedirect(
      `/species/${resolution.taxon.slug}/specimens/${specimenId}`,
    );
  }
  const exhibit = getExhibit(taxonSlug, specimenId);
  if (!exhibit) notFound();
  return <ExhibitPage exhibit={exhibit} exactSpecimen />;
}
