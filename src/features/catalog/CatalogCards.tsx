import "./cards.css";
import { CommunityMark } from "./CommunityMark";
import Link from "next/link";

import { ScientificIdentification } from "@/components/ScientificIdentification";
import { SubjectImage } from "@/components/SubjectImage";
import { buildComparisonHref } from "@/domain/comparison/link";
import type {
  ClassEntry,
  SpecimenCardRecord,
  TaxonCardRecord,
} from "@/domain/catalog/queries";
import {
  formatMeasurement,
  formatPartialDate,
  humanizeToken,
} from "@/domain/content/display";
import {
  canonicalViewLabels,
  type CanonicalView,
  type MediaAsset,
  type SpecimenRecord,
  type TaxonRecord,
} from "@/domain/content/types";
import type { ModelCardMedia } from "@/domain/models/model";

import { AlternatePhoto } from "./AlternatePhoto";
import { FacetIcon, ModelControlIcon } from "./CatalogControlIcons";
import { ModelTurntablePreview } from "./ModelTurntablePreview";
import { SpecimenQuickView } from "./SpecimenQuickView";
import {
  selectLargestTaxonSpecimenForMeasurement,
  type SpeciesMatchSummary,
  type TaxonMetricSpecimens,
} from "./catalogFiltering";
import type { CatalogViewSort } from "./catalogState";

type MeasurementSort = Extract<CatalogViewSort, "skull-length" | "skull-mass">;

export type CatalogPhotography = {
  view: CanonicalView;
  photos?: Record<string, MediaAsset>;
  sizes: string;
};

function CardImage({
  image,
  photography,
}: {
  image: MediaAsset | null;
  photography?: CatalogPhotography;
}) {
  const view = photography?.view ?? "lateral";
  const alternate = image && photography?.photos?.[image.specimenId];
  if (alternate && photography) {
    return (
      <AlternatePhoto
        key={alternate.publicPath}
        asset={alternate}
        sizes={photography.sizes}
      />
    );
  }
  return (
    <div className="collection-card-image">
      {image ? (
        <SubjectImage
          asset={image}
          sizes={
            photography?.sizes ??
            "(max-width: 48rem) 92vw, (max-width: 80rem) 45vw, 30vw"
          }
        />
      ) : (
        <span className="media-placeholder">Lateral view not available</span>
      )}
      {image && image.view !== view && (
        <span className="card-view-fallback">
          {canonicalViewLabels[view]} unavailable · Lateral shown
        </span>
      )}
    </div>
  );
}

export function TaxonCardGrid({
  cards,
  matchSummaries,
  showMatchSummary = false,
  representatives,
  metricSpecimens,
  measurementSort,
  modelSpecimens,
  photography,
  modelsOnly = false,
}: {
  cards: TaxonCardRecord[];
  matchSummaries?: Record<string, SpeciesMatchSummary>;
  showMatchSummary?: boolean;
  representatives?: Record<string, SpecimenCardRecord>;
  metricSpecimens?: Record<string, TaxonMetricSpecimens>;
  measurementSort?: MeasurementSort;
  modelSpecimens?: Record<string, SpecimenCardRecord | null>;
  photography?: CatalogPhotography;
  modelsOnly?: boolean;
}) {
  return (
    <div className="catalog-grid">
      {cards.map((card) => (
        <TaxonCard
          key={card.taxon.taxonId}
          card={card}
          matchSummary={matchSummaries?.[card.taxon.taxonId]}
          showMatchSummary={showMatchSummary}
          representative={representatives?.[card.taxon.taxonId]}
          metricSpecimens={metricSpecimens?.[card.taxon.taxonId]}
          measurementSort={measurementSort}
          modelSpecimen={modelSpecimens?.[card.taxon.taxonId]}
          photography={photography}
          modelsOnly={modelsOnly}
        />
      ))}
    </div>
  );
}

export function TaxonCard({
  card,
  matchSummary,
  showMatchSummary = false,
  representative,
  metricSpecimens,
  measurementSort,
  modelSpecimen: matchedModelSpecimen,
  photography,
  modelsOnly = false,
}: {
  card: TaxonCardRecord;
  matchSummary?: SpeciesMatchSummary;
  showMatchSummary?: boolean;
  representative?: SpecimenCardRecord;
  metricSpecimens?: TaxonMetricSpecimens;
  measurementSort?: MeasurementSort;
  modelSpecimen?: SpecimenCardRecord | null;
  photography?: CatalogPhotography;
  modelsOnly?: boolean;
}) {
  const { taxon } = card;
  const displayImage = representative ? representative.image : card.image;
  const displayHref =
    measurementSort ||
    (representative &&
      representative.specimen.specimenId !== card.defaultSpecimen.specimenId)
      ? representative?.href
      : card.href;
  const commonName = taxon.names.english ?? taxon.scientificName;
  const metricLengthSpecimen =
    metricSpecimens !== undefined
      ? metricSpecimens.skullLength
      : selectLargestTaxonSpecimenForMeasurement(card.specimens, "skullLength");
  const metricMassSpecimen =
    metricSpecimens !== undefined
      ? metricSpecimens.skullMass
      : selectLargestTaxonSpecimenForMeasurement(card.specimens, "skullMass");
  const metricLength = metricLengthSpecimen?.specimen.measurements.skullLength;
  const metricMass = metricMassSpecimen?.specimen.measurements.skullMass;
  const cardHref = displayHref ?? card.href;
  const comparisonSpecimen = representative?.specimen ?? card.defaultSpecimen;
  const modelSpecimen =
    matchedModelSpecimen !== undefined
      ? matchedModelSpecimen
      : (card.specimens.find(
          (item) =>
            item.specimen.specimenId === comparisonSpecimen.specimenId &&
            item.model,
        ) ?? card.specimens.find((item) => item.model));
  if (modelsOnly && modelSpecimen?.model)
    return (
      <ModelCatalogCard
        taxon={taxon}
        specimen={modelSpecimen.specimen}
        model={modelSpecimen.model}
        matchSummary={showMatchSummary ? matchSummary : undefined}
      />
    );
  return (
    <article
      className={[
        "collection-card",
        "taxon-card",
        card.specimenCount > 1 && "taxon-card-has-chooser",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Link
        href={cardHref}
        className="collection-card-link"
        prefetch={photography ? false : null}
      >
        <CardImage image={displayImage} photography={photography} />
        <div className="collection-card-copy">
          <div className="card-overline card-overline-split">
            <span>
              {taxon.hierarchy.className} ·{" "}
              {taxon.hierarchy.familyName ?? taxon.rank}
            </span>
            {card.specimenCount === 1 ? (
              <span className="card-overline-count">
                1 skull
                {card.defaultSpecimen.recordSource === "community" && (
                  <CommunityMark />
                )}
              </span>
            ) : null}
          </div>
          <h3>{commonName}</h3>
          <p className="card-scientific-name">
            <ScientificIdentification taxon={taxon} />
            {taxon.names.danish ? (
              <span className="card-danish-name"> · {taxon.names.danish}</span>
            ) : null}
          </p>
          {showMatchSummary && matchSummary ? (
            <p className="card-match-summary">
              {formatSpeciesMatchSummary(matchSummary)}
            </p>
          ) : null}
        </div>
      </Link>
      <div className="collection-card-actions">
        <dl className="card-facts taxon-card-facts">
          <CardFact
            label="Skull length"
            value={
              metricLength ? formatMeasurement(metricLength) : "Not recorded"
            }
            tooltip={metricLengthSpecimen?.specimen.specimenId}
            tooltipId={`${taxon.taxonId}-skull-length-specimen`}
          />
          <CardFact
            label="Skull mass"
            value={metricMass ? formatMeasurement(metricMass) : "Not recorded"}
            tooltip={metricMassSpecimen?.specimen.specimenId}
            tooltipId={`${taxon.taxonId}-skull-mass-specimen`}
          />
        </dl>
        <SpecimenCompareLink specimenId={comparisonSpecimen.specimenId} />
        {modelSpecimen?.model && (
          <ModelLink
            specimenId={modelSpecimen.specimen.specimenId}
            href={modelSpecimen.model.href}
          />
        )}
      </div>
      {card.specimenCount > 1 ? (
        <SpecimenQuickView
          specimens={card.specimens}
          defaultSpecimenId={card.defaultSpecimen.specimenId}
        />
      ) : null}
    </article>
  );
}

function formatSpeciesMatchSummary(summary: SpeciesMatchSummary): string {
  const parts = [
    `${summary.matchedCount} of ${summary.totalCount} ${summary.totalCount === 1 ? "specimen" : "specimens"} match`,
  ];
  if (summary.lengthRange) {
    parts.push(`length ${formatRange(summary.lengthRange)} mm`);
  }
  if (summary.massRange) {
    parts.push(`mass ${formatRange(summary.massRange)} g`);
  }
  return parts.join(" · ");
}

function formatRange([minimum, maximum]: [number, number]): string {
  const format = (value: number) =>
    new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value);
  return minimum === maximum
    ? format(minimum)
    : `${format(minimum)}–${format(maximum)}`;
}

export function SpecimenCard({
  card,
  children,
  photography,
  modelsOnly = false,
}: {
  card: SpecimenCardRecord;
  children?: React.ReactNode;
  photography?: CatalogPhotography;
  modelsOnly?: boolean;
}) {
  if (modelsOnly && card.model)
    return (
      <ModelCatalogCard
        taxon={card.taxon}
        specimen={card.specimen}
        model={card.model}
      />
    );
  const commonName = card.taxon.names.english ?? card.taxon.scientificName;
  return (
    <article className="collection-card specimen-card">
      <Link
        href={card.href}
        className="collection-card-link"
        prefetch={photography ? false : null}
      >
        <CardImage image={card.image} photography={photography} />
        <div className="collection-card-copy">
          <p className="card-overline card-overline-split">
            <span>
              {card.taxon.hierarchy.className} ·{" "}
              {card.taxon.hierarchy.familyName ?? card.taxon.rank}
            </span>
            <span>
              {card.specimen.specimenId}
              {card.specimen.recordSource === "community" && <CommunityMark />}
            </span>
          </p>
          <h3>{commonName}</h3>
          <p className="card-scientific-name">
            <ScientificIdentification taxon={card.taxon} />
            {card.taxon.names.danish ? (
              <span className="card-danish-name">
                {" "}
                · {card.taxon.names.danish}
              </span>
            ) : null}
          </p>
          {children}
          <SpecimenCardFacts specimen={card.specimen} />
        </div>
      </Link>
      <div className="collection-card-actions">
        <SpecimenMeasurements specimen={card.specimen} />
        <SpecimenCompareLink specimenId={card.specimen.specimenId} />
        {card.model && (
          <ModelLink
            specimenId={card.specimen.specimenId}
            href={card.model.href}
          />
        )}
      </div>
    </article>
  );
}

type CardSpecimen = Pick<
  SpecimenRecord,
  | "specimenId"
  | "recordSource"
  | "ageClass"
  | "sex"
  | "condition"
  | "acquisitionDate"
> & {
  measurements: Pick<
    SpecimenRecord["measurements"],
    "skullLength" | "skullMass"
  >;
  preparation: { defleshing: { method: string[] } };
};

export interface ModelCatalogCardRecord {
  model: ModelCardMedia;
  taxon: TaxonRecord;
  specimen: CardSpecimen | null;
}

export function ModelCatalogCard({
  model,
  taxon,
  specimen,
  matchSummary,
}: ModelCatalogCardRecord & { matchSummary?: SpeciesMatchSummary }) {
  const commonName = taxon.names.english ?? taxon.scientificName;
  return (
    <article className="collection-card specimen-card model-catalog-card">
      <a href={model.href} className="collection-card-link">
        <div className="collection-card-image model-catalog-image">
          <ModelTurntablePreview
            poster={model.poster}
            turntable={model.turntable}
          />
        </div>
        <div className="collection-card-copy">
          <p className="card-overline card-overline-split">
            <span>
              {taxon.hierarchy.className} ·{" "}
              {taxon.hierarchy.familyName ?? taxon.rank}
            </span>
            <span>
              {specimen?.specimenId ?? model.modelId}
              {specimen?.recordSource === "community" && <CommunityMark />}
            </span>
          </p>
          <h3>{commonName}</h3>
          <p className="card-scientific-name">
            <ScientificIdentification taxon={taxon} />
            {taxon.names.danish && (
              <span className="card-danish-name"> · {taxon.names.danish}</span>
            )}
          </p>
          {matchSummary && (
            <p className="card-match-summary">
              {formatSpeciesMatchSummary(matchSummary)}
            </p>
          )}
          <SpecimenCardFacts specimen={specimen} />
        </div>
      </a>
      <div className="collection-card-actions">
        <SpecimenMeasurements specimen={specimen} />
        {specimen ? (
          <SpecimenCompareLink specimenId={specimen.specimenId} />
        ) : (
          <span className="model-card-record-status">
            Specimen record pending
          </span>
        )}
      </div>
    </article>
  );
}

function SpecimenMeasurements({ specimen }: { specimen: CardSpecimen | null }) {
  const missing = "Not recorded";
  return (
    <dl className="card-facts specimen-measurements">
      <CardFact
        label="Skull length"
        value={
          specimen
            ? formatMeasurement(specimen.measurements.skullLength)
            : missing
        }
      />
      <CardFact
        label="Skull mass"
        value={
          specimen
            ? formatMeasurement(specimen.measurements.skullMass)
            : missing
        }
      />
    </dl>
  );
}

function SpecimenCardFacts({ specimen }: { specimen: CardSpecimen | null }) {
  const missing = "Not recorded";
  return (
    <dl className="card-facts specimen-card-facts">
      <CardFact
        label="Age"
        value={specimen ? humanizeToken(specimen.ageClass) : missing}
      />
      <CardFact
        label="Sex"
        value={specimen ? humanizeToken(specimen.sex) : missing}
      />
      <CardFact
        label="Condition"
        value={specimen ? humanizeToken(specimen.condition) : missing}
      />
      <CardFact
        label="Date"
        value={specimen ? formatPartialDate(specimen.acquisitionDate) : missing}
      />
    </dl>
  );
}

function ModelLink({ specimenId, href }: { specimenId: string; href: string }) {
  return (
    <a
      className="collection-card-model"
      href={href}
      aria-label={`View ${specimenId} in 3D`}
      title={`View ${specimenId} in 3D`}
    >
      <ModelControlIcon />
      3D
    </a>
  );
}

function SpecimenCompareLink({ specimenId }: { specimenId: string }) {
  return (
    <Link
      prefetch={false}
      className="collection-card-compare"
      aria-label={`Compare ${specimenId}`}
      title={`Compare ${specimenId} with other skulls`}
      data-hint={`Compare ${specimenId}`}
      href={buildComparisonHref([{ id: `specimen:${specimenId}` }])}
    >
      <svg
        className="catalog-control-icon"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="M3 5h7v14H3zM14 5h7v14h-7zM5 8h2m10 0h2M5 11h1m11 0h1" />
      </svg>
      <span>Compare</span> <span className="compare-id">{specimenId}</span>
    </Link>
  );
}

const factIcons = {
  "Skull length": "length",
  "Skull mass": "mass",
  Age: "age",
  Sex: "sex",
  Condition: "condition",
  Date: "date",
} as const;

function CardFact({
  label,
  value,
  tooltip,
  tooltipId,
}: {
  label: keyof typeof factIcons;
  value: string;
  tooltip?: string;
  tooltipId?: string;
}) {
  return (
    <div className={tooltip ? "card-fact-with-tooltip" : undefined}>
      <dt title={label}>
        <FacetIcon name={factIcons[label]} />
        <span>{label}</span>
      </dt>
      <dd>
        {tooltip && tooltipId ? (
          <span
            className="card-fact-tooltip-value"
            tabIndex={0}
            title={tooltip}
            aria-describedby={tooltipId}
          >
            {value}
          </span>
        ) : (
          value
        )}
        {tooltip && tooltipId ? (
          <span
            id={tooltipId}
            className="card-fact-tooltip-bubble"
            role="tooltip"
          >
            {tooltip}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

export function ClassEntryCard({ entry }: { entry: ClassEntry }) {
  return (
    <article className="class-entry-card">
      <Link href={`/taxonomy/class/${entry.node.slug}`}>
        <div className="class-entry-image">
          {entry.representative?.image ? (
            <SubjectImage
              asset={entry.representative.image}
              sizes="(max-width: 48rem) 92vw, 40vw"
            />
          ) : (
            <span className="media-placeholder">No representative image</span>
          )}
        </div>
        <div>
          <p className="card-overline">Class</p>
          <h3>{entry.node.name}</h3>
          <p>
            {entry.node.taxonCount}{" "}
            {entry.node.taxonCount === 1 ? "taxon" : "taxa"} ·{" "}
            {entry.node.specimenCount}{" "}
            {entry.node.specimenCount === 1 ? "specimen" : "specimens"}
          </p>
        </div>
      </Link>
    </article>
  );
}
