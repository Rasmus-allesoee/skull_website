import Link from "next/link";

import { ScientificIdentification } from "@/components/ScientificIdentification";
import { getTaxonLineage, taxonomyHref } from "@/domain/catalog/queries";
import { catalogGroupHref } from "@/features/catalog/catalogState";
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
    <nav className="site-breadcrumb" aria-label="Taxonomic breadcrumb">
      <ol>
        <li>
          <BreadcrumbLink href="/">Home</BreadcrumbLink>
        </li>
        <li>
          <BreadcrumbLink href="/species">Species</BreadcrumbLink>
        </li>
        {ranks.map((rank) => (
          <li key={`${rank.rank}:${rank.slug}`}>
            <BreadcrumbLink
              className="breadcrumb-group"
              href={catalogGroupHref(rank)}
            >
              {rank.name}
            </BreadcrumbLink>
            <noscript>
              <a href={taxonomyHref(rank.rank, rank.slug)}>{rank.name}</a>
            </noscript>
          </li>
        ))}
        <li
          aria-current={specimenId || documentNavigation ? undefined : "page"}
        >
          {specimenId || documentNavigation ? (
            <BreadcrumbLink href={`/species/${taxon.slug}`}>
              <ScientificIdentification taxon={taxon} />
            </BreadcrumbLink>
          ) : (
            <ScientificIdentification taxon={taxon} />
          )}
        </li>
        {specimenId &&
          (documentNavigation ? (
            <li>
              <BreadcrumbLink
                href={`/species/${taxon.slug}/specimens/${specimenId}`}
              >
                {specimenId}
              </BreadcrumbLink>
            </li>
          ) : (
            <li aria-current="page">{specimenId}</li>
          ))}
        {documentNavigation && <li aria-current="page">3D model</li>}
      </ol>
    </nav>
  );
}
