import { SubjectImage } from "@/components/SubjectImage";
import type { SpecimenCardRecord } from "@/domain/catalog/queries";

export function MapThumbnail({ card }: { card: SpecimenCardRecord }) {
  return (
    <span className="map-thumbnail" aria-hidden="true">
      {card.image && <SubjectImage asset={card.image} sizes="92px" />}
    </span>
  );
}
