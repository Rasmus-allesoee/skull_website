import Link from "next/link";
import { buildComparisonHref } from "@/domain/comparison/link";
import { ModelControlIcon } from "./CatalogControlIcons";
export function ModelLink({
  specimenId,
  href,
}: {
  specimenId: string;
  href: string;
}) {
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

export function SpecimenCompareLink({
  specimenId,
  quick = false,
}: {
  specimenId: string;
  quick?: boolean;
}) {
  return (
    <Link
      prefetch={false}
      className={quick ? "specimen-quick-compare" : "collection-card-compare"}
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
      <span>Compare</span>{" "}
      {!quick && <span className="compare-id">{specimenId}</span>}
    </Link>
  );
}
