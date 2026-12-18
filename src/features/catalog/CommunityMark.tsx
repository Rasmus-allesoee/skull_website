import { FacetIcon } from "./CatalogControlIcons";

export function CommunityMark({ group = false }: { group?: boolean }) {
  const label = group ? "Includes community specimens" : "Community specimen";
  return (
    <span
      className="community-mark"
      role="img"
      aria-label={label}
      title={label}
    >
      <FacetIcon name="source" />
    </span>
  );
}
