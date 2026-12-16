import type { SpecimenCardRecord } from "@/domain/catalog/queries";
import type { MapRecord } from "@/domain/map/types";
import { SpecimenCard } from "@/features/catalog/CatalogCards";
import { PinIcon, ResetViewIcon } from "./MapControlIcons";
import { Precision, RecordRow } from "./MapResultList";

function ClosePopup({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      className="map-popup-close"
      aria-label="Close map popup"
      onClick={onClose}
    >
      ×
    </button>
  );
}

export function IndividualMapPopup({
  record,
  card,
  onClose,
}: {
  record: MapRecord;
  card: SpecimenCardRecord;
  onClose: () => void;
}) {
  return (
    <section
      className="map-popup-card catalog-cards"
      aria-label={record.commonName + " map record"}
    >
      <h2 className="visually-hidden">Selected specimen</h2>
      <ClosePopup onClose={onClose} />
      <SpecimenCard
        card={card}
        photography={{ view: "lateral", sizes: "320px" }}
      >
        <div className="map-card-location">
          <PinIcon />
          <strong>{record.locationLabel ?? "Locality not recorded"}</strong>
          <Precision record={record} />
        </div>
      </SpecimenCard>
    </section>
  );
}

export function ClusterMapPopup({
  cards,
  records,
  onSelect,
  onClose,
  onZoom,
}: {
  cards: Map<string, SpecimenCardRecord>;
  records: MapRecord[];
  onSelect: (id: string) => void;
  onClose: () => void;
  onZoom: () => void;
}) {
  return (
    <section
      className="map-popup-card map-cluster-popup"
      aria-label={records.length + " specimens in this area"}
    >
      <header>
        <h2>{records.length} specimens in this area</h2>
        <button type="button" onClick={onZoom} title="Zoom to these specimens">
          <ResetViewIcon /> Zoom
        </button>
        <ClosePopup onClose={onClose} />
      </header>
      <ul>
        {records.map((record) => (
          <RecordRow
            card={cards.get(record.specimenId)!}
            showPrecision
            key={record.specimenId}
            record={record}
            onSelect={onSelect}
          />
        ))}
      </ul>
    </section>
  );
}
