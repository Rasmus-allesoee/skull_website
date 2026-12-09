import {
  coordinateGeneralizationLabel,
  formatCoordinate,
  formatPartialDate,
  humanizeToken,
} from "@/domain/content/display";
import type {
  MeasurementProfile,
  ObservationStatus,
  SpecimenRecord,
} from "@/domain/content/types";

import { AgeGuide, ConditionGuide } from "./RecordGuides";

export function CollectionRecord({
  specimen,
  measurementProfile,
}: {
  specimen: SpecimenRecord;
  measurementProfile: MeasurementProfile;
}) {
  const coordinates =
    specimen.location.latitude !== null && specimen.location.longitude !== null
      ? `${formatCoordinate(specimen.location.latitude, "latitude")}, ${formatCoordinate(specimen.location.longitude, "longitude")}`
      : null;
  const isMappable = coordinates && specimen.location.precision !== "unknown";

  return (
    <section className="record-panel" aria-labelledby="collection-record-title">
      <p className="section-kicker">Metadata</p>
      <h2 id="collection-record-title">Collection record</h2>
      <dl className="data-list">
        <div>
          <dt>Specimen ID</dt>
          <dd>{specimen.specimenId}</dd>
        </div>
        <div>
          <dt>Owner</dt>
          <dd>{specimen.ownerCredit}</dd>
        </div>
        <div>
          <dt>Acquisition source</dt>
          <dd>{humanizeToken(specimen.acquisitionSource)}</dd>
        </div>
        <div>
          <dt>Acquisition date</dt>
          <dd>{formatPartialDate(specimen.acquisitionDate)}</dd>
        </div>
        <div>
          <dt>Location</dt>
          <dd>{specimen.location.label ?? "Not recorded"}</dd>
        </div>
        <div>
          <dt>Coordinates</dt>
          <dd>
            {coordinates ?? "Not recorded"}
            {coordinates ? (
              <small>
                {specimen.location.precision === "exact"
                  ? "Exact location"
                  : "Approximate location"}
                {specimen.location.generalization
                  ? ` · ${coordinateGeneralizationLabel(specimen.location.generalization).toLowerCase()}`
                  : ""}
                {specimen.location.precision === "approximate" &&
                specimen.location.uncertaintyM
                  ? ` · uncertainty radius ${specimen.location.uncertaintyM.toLocaleString("en")} m`
                  : ""}
              </small>
            ) : null}
            {isMappable ? (
              <a
                className="record-map-link"
                href={`/map?specimen=${specimen.specimenId}`}
              >
                View on map
              </a>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>Sex</dt>
          <dd>{humanizeToken(specimen.sex)}</dd>
        </div>
        <div>
          <dt>Age</dt>
          <dd>
            <span className="record-primary-value">
              {humanizeToken(specimen.ageClass)}
            </span>
            {specimen.ageDetail ? <small>{specimen.ageDetail}</small> : null}
            <AgeGuide />
          </dd>
        </div>
        <div>
          <dt>Condition</dt>
          <dd>
            <span className="record-primary-value">
              {humanizeToken(specimen.condition)}
            </span>
            {specimen.conditionDescription ? (
              <small>{specimen.conditionDescription}</small>
            ) : null}
            <ConditionGuide />
          </dd>
        </div>
      </dl>

      <details className="additional-record-data">
        <summary>Show additional recorded data</summary>
        <dl className="data-list">
          <div>
            <dt>Pathology</dt>
            <dd>
              {formatObservation(specimen.pathology.status)}
              {specimen.pathology.description ? (
                <small>{specimen.pathology.description}</small>
              ) : null}
            </dd>
          </div>
          <div>
            <dt>Trauma</dt>
            <dd>
              {formatObservation(specimen.trauma.status)}
              {specimen.trauma.description ? (
                <small>{specimen.trauma.description}</small>
              ) : null}
            </dd>
          </div>
          <div>
            <dt>Missing teeth</dt>
            <dd>
              {measurementProfile === "bird"
                ? "Not applicable"
                : (specimen.missingTeethCount ?? "Not recorded")}
            </dd>
          </div>
          <div>
            <dt>Skeleton</dt>
            <dd>
              {specimen.skeletonCompleteness === "none"
                ? "No"
                : humanizeToken(specimen.skeletonCompleteness)}
            </dd>
          </div>
        </dl>
      </details>
    </section>
  );
}

function formatObservation(status: ObservationStatus) {
  if (status === "not_recorded") return "Not recorded";
  return status === "yes" ? "Yes" : "No";
}
