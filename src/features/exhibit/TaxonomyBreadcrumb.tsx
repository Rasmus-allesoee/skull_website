import Link from "next/link";

import { ScientificIdentification } from "@/components/ScientificIdentification";
import { getTaxonLineage, taxonomyHref } from "@/domain/catalog/queries";
import type { TaxonRecord } from "@/domain/content/types";

export function TaxonomyBreadcrumb({
  taxon,
  specimenId,
  documentNavigation = false,
}: {
  taxon: TaxonRecord;
  specimenId?: string;
  documentNavigation?: boolean;
}) {
  const ranks = getTaxonLineage(taxon);
  const BreadcrumbLink = documentNavigation ? "a" : Link;

  return (
    <nav className="taxonomy-breadcrumb" aria-label="Taxonomic breadcrumb">
      <ol>
        <li>
          <BreadcrumbLink href="/species">Species</BreadcrumbLink>
        </li>
        {ranks.map((rank) => (
          <li key={`${rank.rank}:${rank.slug}`}>
            <BreadcrumbLink href={taxonomyHref(rank.rank, rank.slug)}>
              {rank.name}
            </BreadcrumbLink>
          </li>
        ))}
        <li aria-current={specimenId ? undefined : "page"}>
          {specimenId ? (
            <BreadcrumbLink href={`/species/${taxon.slug}`}>
              <ScientificIdentification taxon={taxon} />
            </BreadcrumbLink>
          ) : (
            <ScientificIdentification taxon={taxon} />
          )}
        </li>
        {specimenId ? <li aria-current="page">{specimenId}</li> : null}
      </ol>
    </nav>
  );
}
