import type { SpecimenCardRecord } from "@/domain/catalog/queries";
import { ScientificIdentification } from "@/components/ScientificIdentification";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  coordinateGeneralizationLabel,
  formatMeasurement,
  formatPartialDate,
} from "@/domain/content/display";
import type { MapRecord } from "@/domain/map/types";
import { PinIcon, ResetViewIcon } from "./MapControlIcons";
import { MapThumbnail } from "./MapThumbnail";

export function Precision({ record }: { record: MapRecord }) {
  const radius = record.coordinateUncertaintyM;
  if (record.coordinateGeneralization)
    return (
      <span>
        {coordinateGeneralizationLabel(record.coordinateGeneralization)}
      </span>
    );
  if (record.coordinatePrecision === "unknown") return <span>Not mapped</span>;
  return (
    <span>
      <span>
        {record.coordinatePrecision === "exact"
          ? "Exact location"
          : "Approximate location"}
      </span>
      {radius !== null && radius > 0 && (
        <>
          {" "}
          ·{" "}
          <span>
            {radius >= 1000 ? radius / 1000 + " km" : radius + " m"}
          </span>{" "}
          radius
        </>
      )}
    </span>
  );
}

export function RecordRow({
  record,
  selected,
  showPrecision,
  onSelect,
  card,
}: {
  record: MapRecord;
  card: SpecimenCardRecord;
  selected?: boolean;
  showPrecision?: boolean;
  onSelect: (id: string) => void;
}) {
  const mapped = record.coordinatePrecision !== "unknown";
  return (
    <li
      className={selected ? "map-row is-selected" : "map-row"}
      aria-current={selected || undefined}
    >
      <Link href={record.specimenHref} prefetch={false}>
        <MapThumbnail card={card} />
        <span className="map-row-copy">
          <strong>{record.commonName}</strong>
          <span>
            <ScientificIdentification taxon={card.taxon} />
            {record.danishName && " · " + record.danishName}
          </span>
          <span className="map-row-place">
            <PinIcon />
            {record.locationLabel ?? "Locality not recorded"}
          </span>
          {(showPrecision || record.coordinateGeneralization) && (
            <Precision record={record} />
          )}
        </span>
        <span className="map-row-meta">
          <b>{record.specimenId}</b>
          <time>{formatPartialDate(record.acquisitionDate)}</time>
          {record.skullLengthMm !== null && (
            <span>
              {formatMeasurement(card.specimen.measurements.skullLength)}
            </span>
          )}
        </span>
      </Link>
      {mapped && (
        <button
          type="button"
          className="map-locate"
          title={"Show " + record.commonName + " on map"}
          onClick={() => onSelect(record.specimenId)}
        >
          <ResetViewIcon />
          <span className="visually-hidden">
            Show {record.commonName} {record.specimenId} on map
          </span>
        </button>
      )}
    </li>
  );
}

export function MapResultList({
  cards,
  mapped,
  notMapped,
  visible,
  selectedSpecimenId,
  onSelect,
  onClose,
  mobileOpen,
  desktopOpen,
  onFit,
}: {
  cards: Map<string, SpecimenCardRecord>;
  mapped: MapRecord[];
  notMapped: MapRecord[];
  visible: Set<string> | null;
  selectedSpecimenId: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
  mobileOpen: boolean;
  desktopOpen: boolean;
  onFit: () => void;
}) {
  const [follow, setFollow] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const total = mapped.length + notMapped.length;
  const inView = visible
    ? mapped.filter((record) => visible.has(record.specimenId))
    : mapped;
  const scoped = follow && visible !== null;
  const shown = scoped ? inView : mapped;
  const count = scoped ? shown.length : total;
  const signature = shown.map((record) => record.specimenId).join(",");
  useEffect(() => {
    const list = scroll.current;
    if (!list) return;
    const selected = list.querySelector<HTMLElement>(".is-selected");
    if (selected)
      selected.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "instant",
      });
    else list.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [selectedSpecimenId, signature, mobileOpen, desktopOpen]);
  function group(records: MapRecord[], title: string) {
    if (!records.length) return null;
    return (
      <section className="map-result-group" aria-label={title}>
        {!scoped && notMapped.length > 0 && (
          <h3>
            {title} · {records.length}
          </h3>
        )}
        <ul>
          {records.map((record) => (
            <RecordRow
              card={cards.get(record.specimenId)!}
              key={record.specimenId}
              record={record}
              selected={record.specimenId === selectedSpecimenId}
              onSelect={onSelect}
            />
          ))}
        </ul>
      </section>
    );
  }
  return (
    <aside
      id="map-results"
      className={`map-results ${mobileOpen ? "is-open" : ""} ${desktopOpen ? "" : "is-desktop-hidden"}`}
      aria-label="Map specimen records"
    >
      <header>
        <h2 className="visually-hidden" aria-live="polite">
          {count} matching {count === 1 ? "specimen" : "specimens"}
        </h2>
        <div role="group" aria-label="Records to show">
          <button
            type="button"
            aria-pressed={!scoped}
            onClick={() => setFollow(false)}
          >
            All results <b>{total}</b>
          </button>
          <button
            type="button"
            disabled={!visible}
            aria-pressed={scoped}
            title="Update after panning or zooming"
            onClick={() => setFollow(true)}
          >
            In view <b>{visible ? inView.length : "–"}</b>
          </button>
        </div>
        <button
          type="button"
          className="map-results-close"
          aria-label="Close specimen records"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="map-results-scroll" ref={scroll}>
        {group(shown, "Mapped specimens")}
        {!scoped && group(notMapped, "Not mapped")}
        {!count && (
          <div className="map-results-empty">
            {scoped && mapped.length > 0 ? (
              <>
                <p>No skulls in view.</p>
                <button type="button" onClick={onFit}>
                  <ResetViewIcon />
                  Fit results
                </button>
              </>
            ) : (
              <p>
                {total
                  ? "No mapped records. Choose All results to see unplotted skulls."
                  : "No matching records. Try clearing filters."}
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
