import Link from "next/link";

import {
  groupSpecimenCardsByFamily,
  groupTaxonCardsByFamily,
  taxonomyHref,
  type TaxonomyNodeRef,
  type SortDirection,
  type SpecimenCardRecord,
  type TaxonCardRecord,
} from "@/domain/catalog/queries";

import { FilterControlIcon } from "./CatalogControlIcons";
import { SpecimenCard, TaxonCardGrid } from "./CatalogCards";
import type {
  SpeciesMatchSummary,
  TaxonMetricSpecimens,
} from "./catalogFiltering";
import type { CatalogViewSort } from "./catalogState";

export function FamilyGroupedTaxonGallery({
  cards,
  matchSummaries,
  showMatchSummary = false,
  representatives,
  metricSpecimens,
  measurementSort,
  modelSpecimens,
  modelsOnly = false,
  direction = "ascending",
  onSelectFamily,
}: {
  cards: TaxonCardRecord[];
  matchSummaries?: Record<string, SpeciesMatchSummary>;
  showMatchSummary?: boolean;
  representatives?: Record<string, SpecimenCardRecord>;
  metricSpecimens?: Record<string, TaxonMetricSpecimens>;
  measurementSort?: Extract<CatalogViewSort, "skull-length" | "skull-mass">;
  modelSpecimens?: Record<string, SpecimenCardRecord | null>;
  modelsOnly?: boolean;
  direction?: SortDirection;
  onSelectFamily?: (node: TaxonomyNodeRef) => void;
}) {
  return (
    <div className="family-gallery-groups">
      {groupTaxonCardsByFamily(cards, direction).map((group) => {
        const headingId = `family-gallery-${group.family?.slug ?? "unrecorded"}`;
        return (
          <section
            key={group.family?.slug ?? "unrecorded"}
            aria-labelledby={headingId}
          >
            <FamilyHeading
              id={headingId}
              family={group.family}
              onSelect={onSelectFamily}
            />
            <TaxonCardGrid
              cards={group.cards}
              matchSummaries={matchSummaries}
              showMatchSummary={showMatchSummary}
              representatives={representatives}
              metricSpecimens={metricSpecimens}
              measurementSort={measurementSort}
              modelSpecimens={modelSpecimens}
              modelsOnly={modelsOnly}
            />
          </section>
        );
      })}
    </div>
  );
}

export function FamilyGroupedSpecimenGallery({
  cards,
  direction = "ascending",
  onSelectFamily,
  modelsOnly = false,
}: {
  cards: SpecimenCardRecord[];
  direction?: SortDirection;
  onSelectFamily?: (node: TaxonomyNodeRef) => void;
  modelsOnly?: boolean;
}) {
  return (
    <div className="family-gallery-groups">
      {groupSpecimenCardsByFamily(cards, direction).map((group) => {
        const headingId = `specimen-family-gallery-${group.family?.slug ?? "unrecorded"}`;
        return (
          <section
            key={group.family?.slug ?? "unrecorded"}
            aria-labelledby={headingId}
          >
            <FamilyHeading
              id={headingId}
              family={group.family}
              onSelect={onSelectFamily}
            />
            <div className="catalog-grid">
              {group.cards.map((card) => (
                <SpecimenCard
                  key={card.specimen.specimenId}
                  card={card}
                  modelsOnly={modelsOnly}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function FamilyHeading({
  id,
  family,
  onSelect,
}: {
  id: string;
  family: TaxonomyNodeRef | null;
  onSelect?: (node: TaxonomyNodeRef) => void;
}) {
  const name = family?.name ?? "Family not recorded";
  return (
    <header className="family-gallery-heading">
      <h3 id={id}>
        {family && onSelect ? (
          <button
            type="button"
            onClick={() => onSelect(family)}
            title={`Toggle family filter · ${name}`}
          >
            {name}
            <FilterControlIcon />
          </button>
        ) : (
          name
        )}
      </h3>
      {family && !onSelect && (
        <Link href={taxonomyHref("family", family.slug)}>Open family →</Link>
      )}
    </header>
  );
}
