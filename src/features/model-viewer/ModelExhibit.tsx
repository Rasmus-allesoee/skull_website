import { MuseumShell } from "@/components/MuseumShell";
import { ScientificIdentification } from "@/components/ScientificIdentification";
import { createPageMetadata } from "@/config/metadata";
import type { TaxonRecord } from "@/domain/content/types";
import type { ModelRecord } from "@/domain/models/model";
import { TaxonomyBreadcrumb } from "@/features/exhibit/TaxonomyBreadcrumb";

import { ModelViewer } from "./ModelViewer";
import "./viewer.css";

// A document navigation replaces the viewer's graphics-specific CSP.
const DocumentLink = "a";

export function modelPageMetadata(model: ModelRecord) {
  return {
    ...createPageMetadata({
      title: `${model.title} · ${model.specimenId ?? model.modelId} · 3D`,
      description: model.description,
      path: model.href,
      image: model.poster ?? undefined,
    }),
    ...(model.preview ? { robots: { index: false, follow: false } } : {}),
  };
}

export function ModelExhibit({
  model,
  taxon,
}: {
  model: ModelRecord;
  taxon: TaxonRecord;
}) {
  const specimenPath = model.specimenId
    ? `/species/${taxon.slug}/specimens/${model.specimenId}`
    : null;
  return (
    <MuseumShell
      activePath={specimenPath ? "/species" : "/3d"}
      footerContext={`${model.title} · ${model.specimenId ?? model.modelId}`}
      mainClassName="model-page"
      documentNavigation
    >
      <TaxonomyBreadcrumb
        taxon={taxon}
        specimenId={model.specimenId ?? undefined}
        documentNavigation
      />
      <header className="model-intro">
        <div>
          <p className="eyebrow">3D model</p>
          <h1>{taxon.names.english ?? taxon.scientificName}</h1>
          <p>
            <ScientificIdentification taxon={taxon} />{" "}
            <span>· {model.specimenId ?? "Specimen record pending"}</span>
          </p>
        </div>
        <div className="model-intro-links">
          {specimenPath && <a href={specimenPath}>← Back to specimen</a>}
          <DocumentLink href="/3d">
            {specimenPath ? "Browse 3D models" : "← Back to 3D models"}
          </DocumentLink>
        </div>
      </header>
      <ModelViewer
        model={model}
        maintenance={
          model.preview &&
          process.env.MODEL_CALIBRATION === "1" &&
          !process.env.VERCEL
        }
      />
      <noscript>
        <p>
          Enable JavaScript for interactive 3D.{" "}
          {specimenPath && (
            <a href={specimenPath}>
              View photographs and recorded measurements.
            </a>
          )}
        </p>
      </noscript>
    </MuseumShell>
  );
}
