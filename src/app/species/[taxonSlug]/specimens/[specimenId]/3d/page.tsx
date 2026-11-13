import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { MuseumShell } from "@/components/MuseumShell";
import { ScientificIdentification } from "@/components/ScientificIdentification";
import { createPageMetadata } from "@/config/metadata";
import { getExhibit, getTaxonSlugResolution } from "@/data/collection";
import { getModels, getSpecimenModel } from "@/data/models";
import { TaxonomyBreadcrumb } from "@/features/exhibit/TaxonomyBreadcrumb";
import { ModelViewer } from "@/features/model-viewer/ModelViewer";

import "./viewer.css";

interface Props {
  params: Promise<{ taxonSlug: string; specimenId: string }>;
}

export function generateStaticParams() {
  return getModels().map((model) => ({
    taxonSlug: model.href.split("/")[2]!,
    specimenId: model.specimenId,
  }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { taxonSlug, specimenId } = await params;
  const model = getSpecimenModel(specimenId);
  if (!model) return {};
  return {
    ...createPageMetadata({
      title: `${model.title} · ${specimenId} · 3D`,
      description: model.description,
      path: `/species/${taxonSlug}/specimens/${specimenId}/3d`,
      image: model.poster,
    }),
    ...(model.preview ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function SpecimenModelPage({ params }: Props) {
  const { taxonSlug, specimenId } = await params;
  const resolution = getTaxonSlugResolution(taxonSlug);
  if (!resolution) notFound();
  const model = getSpecimenModel(specimenId);
  if (!model) notFound();
  if (resolution.redirect)
    permanentRedirect(
      `/species/${resolution.taxon.slug}/specimens/${specimenId}/3d`,
    );
  const exhibit = getExhibit(taxonSlug, specimenId);
  if (!exhibit) notFound();
  return (
    <MuseumShell
      activePath="/species"
      footerContext={`${model.title} · ${specimenId}`}
      mainClassName="model-page"
      documentNavigation
    >
      <TaxonomyBreadcrumb
        taxon={exhibit.taxon}
        specimenId={specimenId}
        documentNavigation
      />
      <header className="model-intro">
        <div>
          <p className="eyebrow">3D specimen</p>
          <h1>{exhibit.taxon.names.english ?? exhibit.taxon.scientificName}</h1>
          <p>
            <ScientificIdentification taxon={exhibit.taxon} />{" "}
            <span>· {specimenId}</span>
          </p>
        </div>
        <a href={`/species/${taxonSlug}/specimens/${specimenId}`}>
          ← Back to specimen
        </a>
      </header>
      <ModelViewer
        model={model}
        maintenance={
          process.env.MODEL_CALIBRATION === "1" &&
          process.env.MODEL_PREVIEW === "1" &&
          !process.env.VERCEL
        }
      />
      <div className="model-caption">
        <p>Model: {model.credit} · All rights reserved.</p>
        <p>
          {model.scaleStatus === "unverified"
            ? "Model scale is not verified."
            : `Scaled to the specimen’s ${model.referenceLengthMm} mm recorded skull length${model.scaleStatus === "approximate-reference" ? " (approximate reference)" : ""}.`}
        </p>
      </div>
      <p className="model-description">
        {model.description}{" "}
        <a href={`/species/${taxonSlug}/specimens/${specimenId}`}>
          View photographs and recorded measurements.
        </a>
      </p>
      <noscript>
        <p>
          Enable JavaScript for interactive 3D, or explore the specimen
          photographs and measurements using the link above.
        </p>
      </noscript>
    </MuseumShell>
  );
}
