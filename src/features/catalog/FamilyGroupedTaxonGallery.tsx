import Link from "next/link";
import type { ComponentProps } from "react";

import {
  groupSpecimenCardsByFamily,
  groupTaxonCardsByFamily,
  taxonomyHref,
  type TaxonomyNodeRef,
  type SortDirection,
  type SpecimenCardRecord,
} from "@/domain/catalog/queries";

import { FilterControlIcon } from "./CatalogControlIcons";
import {
  SpecimenCard,
  TaxonCardGrid,
  type CatalogPhotography,
} from "./CatalogCards";

export function FamilyGroupedTaxonGallery({
  cards,
  direction = "ascending",
  onSelectFamily,
  ...presentation
}: ComponentProps<typeof TaxonCardGrid> & {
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
            <TaxonCardGrid cards={group.cards} {...presentation} />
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
  photography,
  modelsOnly = false,
}: {
  cards: SpecimenCardRecord[];
  direction?: SortDirection;
  onSelectFamily?: (node: TaxonomyNodeRef) => void;
  photography?: CatalogPhotography;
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
                  photography={photography}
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
