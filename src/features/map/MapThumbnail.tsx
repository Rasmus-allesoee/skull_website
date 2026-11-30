import Image from "next/image";

import type { MapRecord } from "@/domain/map/types";

export function MapThumbnail({
  record,
  sizes = "96px",
  cropToSubject = false,
  decorative = false,
}: {
  record: MapRecord;
  sizes?: string;
  cropToSubject?: boolean;
  /** Inside a control whose name already identifies the specimen. */
  decorative?: boolean;
}) {
  if (!record.image) {
    return <span className="map-thumbnail-placeholder" aria-hidden="true" />;
  }
  const { subjectBounds } = record.image;
  return (
    <span className="map-thumbnail">
      {cropToSubject ? (
        <svg
          className="map-thumbnail-subject-svg"
          viewBox={`${subjectBounds.x} ${subjectBounds.y} ${subjectBounds.width} ${subjectBounds.height}`}
          role={decorative ? undefined : "img"}
          aria-label={decorative ? undefined : record.image.alt}
          aria-hidden={decorative || undefined}
        >
          <image
            href={record.image.publicPath}
            x="0"
            y="0"
            width={record.image.width}
            height={record.image.height}
            preserveAspectRatio="xMidYMid meet"
          />
        </svg>
      ) : (
        <Image
          src={record.image.publicPath}
          alt={decorative ? "" : record.image.alt}
          width={record.image.width}
          height={record.image.height}
          sizes={sizes}
          quality={70}
        />
      )}
    </span>
  );
}
