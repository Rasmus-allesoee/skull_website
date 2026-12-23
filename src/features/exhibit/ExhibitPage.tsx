import { InfoHint } from "@/components/InfoHint";
import { siteConfig } from "@/config/site";
import { MuseumShell } from "@/components/MuseumShell";
import { ScientificIdentification } from "@/components/ScientificIdentification";
import { getRelatedTaxa } from "@/data/catalog";
import { getEligibleSkullComparisons } from "@/data/comparison";
import { getSpecimenModel } from "@/data/models";
import { turntableMedia } from "@/domain/models/model";
import type { ExhibitRecord } from "@/data/collection";
import { humanizeToken } from "@/domain/content/display";
import { resolveMeasurementProfile } from "@/domain/content/types";
import { RelatedTaxa } from "@/features/catalog/RelatedTaxa";
import { SkullStatistics } from "@/features/statistics/SkullStatistics";

import { ScaleComparison } from "@/features/comparison/ScaleComparison";
import { ExhibitIcon } from "./ExhibitIcon";
import { LocationPanel } from "./LocationPanel";
import "./exhibit.css";
import { CollectionRecord } from "./CollectionRecord";
import { Gallery } from "./Gallery";
import { MeasurementPanel } from "./MeasurementPanel";
import { PreparationTimeline } from "./PreparationTimeline";
import { SpecimenSelector } from "./SpecimenSelector";
import { TaxonomyBreadcrumb } from "./TaxonomyBreadcrumb";

export function ExhibitPage({
  exhibit,
  exactSpecimen,
}: {
  exhibit: ExhibitRecord;
  exactSpecimen: boolean;
}) {
  const { taxon, specimen, specimens, media } = exhibit;
  const commonName = taxon.names.english ?? taxon.scientificName;
  const model = getSpecimenModel(specimen.specimenId);
  // Only the workbench needs extra views and silhouette paths. Keep them
  // out of the comparison picker sent with every specimen page.
  const comparisonRecords = getEligibleSkullComparisons().map((record) => {
    const image = { ...record.image, hitPath: undefined };
    return { ...record, image, views: [image] };
  });
  const comparisonPrimary =
    comparisonRecords.find(
      (record) => record.specimenId === specimen.specimenId,
    ) ?? null;
  const comparisonOptions = comparisonRecords.filter(
    (record) => record.id !== comparisonPrimary?.id,
  );
  const defaultComparisonId =
    comparisonOptions.find((record) => record.isDefault)?.id ??
    comparisonOptions[0]?.id ??
    null;
  const { confidence } = specimen.identification;
  const rankLabel =
    taxon.rank === "genus" || taxon.rank === "family"
      ? humanizeToken(taxon.rank) + " only"
      : humanizeToken(taxon.rank);
  const qualifier = taxon.identificationQualifier;
  const suggestions = getRelatedTaxa(taxon.taxonId);

  return (
    <MuseumShell
      activePath="/species"
      footerContext={`${taxon.names.english ?? taxon.scientificName} · ${specimen.specimenId}`}
      mainClassName="exhibit-shell"
    >
      <TaxonomyBreadcrumb
        taxon={taxon}
        specimenId={exactSpecimen ? specimen.specimenId : undefined}
      />
      <section className="exhibit-intro" aria-labelledby="exhibit-title">
        <div className="identity-block">
          <h1 id="exhibit-title">{commonName}</h1>
          <div className="species-names">
            <span>
              <ScientificIdentification taxon={taxon} />
            </span>
            {taxon.names.danish && (
              <span lang="da">
                <small lang="en">Danish</small> {taxon.names.danish}
              </span>
            )}
          </div>
          {specimen.recordSource === "community" && (
            <div className="community-credit">
              <span>
                Community specimen · contributed by{" "}
                <bdi>{specimen.contributorCredit}</bdi>
                <InfoHint topic="Community specimen">
                  Measurements and provenance are as reported by the contributor
                  and reviewed for plausibility. The curator has not examined
                  the physical specimen.
                </InfoHint>
              </span>
              <span>
                Identification:{" "}
                {
                  {
                    high: "sure",
                    medium: "probable",
                    low: "uncertain",
                    unassessed: "unassessed",
                  }[confidence]
                }{" "}
                ({specimen.identification.identifiedBy})
              </span>
            </div>
          )}
          <div className="community-credit">
            <a href={`/contribute/submit#correct=${specimen.specimenId}`}>
              Suggest a correction
            </a>
            <a
              href={`mailto:${siteConfig.contactEmail}?subject=${encodeURIComponent("Report a problem with " + specimen.specimenId)}`}
            >
              Report a problem
            </a>
          </div>
          {(taxon.identificationQualifier !== "confirmed" ||
            (specimen.recordSource !== "community" &&
              confidence !== "high")) && (
            <p className="identification-notice">
              {rankLabel}
              {(qualifier === "probable" || qualifier === "uncertain") &&
                " · " + humanizeToken(qualifier)}{" "}
              ·{" "}
              {confidence === "unassessed"
                ? "Confidence unassessed"
                : humanizeToken(confidence) + " confidence"}
            </p>
          )}
        </div>
        <SpecimenSelector
          taxon={taxon}
          specimens={specimens}
          selectedSpecimenId={specimen.specimenId}
          exactSpecimen={exactSpecimen}
        />
      </section>
      <nav className="specimen-jumps" aria-label="On this page">
        <a href="#views">
          <ExhibitIcon name="specimen" />
          Views
        </a>
        <a href="#record">
          <ExhibitIcon name="record" />
          Record
        </a>
        <a href="#measurements">
          <ExhibitIcon name="ruler" />
          Measures
        </a>
        <a href="#statistics">
          <ExhibitIcon name="scaleBar" />
          Stats
        </a>
        <a href="#comparison">
          <ExhibitIcon name="comparison" />
          Compare
        </a>
        <a href="#location">
          <ExhibitIcon name="pin" />
          Location
        </a>
        <a href="#preparation">
          <ExhibitIcon name="preparation" />
          Prep
        </a>
      </nav>
      <div className="specimen-overview" id="views">
        <Gallery
          key={specimen.specimenId}
          assets={media}
          commonName={commonName}
          model={
            model?.poster
              ? {
                  href: model.href,
                  title: model.title,
                  poster: model.poster,
                  turntable: turntableMedia(model),
                  downloadBytes: model.resources.reduce(
                    (total, resource) => total + resource.bytes,
                    0,
                  ),
                }
              : null
          }
        />
        <div className="specimen-facts">
          <CollectionRecord
            specimen={specimen}
            measurementProfile={resolveMeasurementProfile(
              taxon.hierarchy.classSlug,
              taxon.hierarchy.className,
            )}
          />
          <MeasurementPanel taxon={taxon} specimen={specimen} />
        </div>
      </div>
      <SkullStatistics taxon={taxon} specimen={specimen} />
      {comparisonPrimary && defaultComparisonId ? (
        <ScaleComparison
          key={specimen.specimenId}
          primary={comparisonPrimary}
          options={comparisonOptions}
          defaultComparisonId={defaultComparisonId}
        />
      ) : (
        <section
          id="comparison"
          className="spec-panel scale-comparison-unavailable"
        >
          <h2>Size comparison</h2>
          <p>
            True-to-scale comparison requires two skulls with reviewed lateral
            images and maximum lengths.
          </p>
        </section>
      )}
      <div className="record-grid">
        <LocationPanel specimen={specimen} />
        <PreparationTimeline specimen={specimen} />
      </div>
      <RelatedTaxa suggestions={suggestions} />
    </MuseumShell>
  );
}
