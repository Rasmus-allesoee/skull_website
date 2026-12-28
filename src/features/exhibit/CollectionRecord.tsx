import {
  coordinateGeneralizationLabel,
  formatPartialDate,
  humanizeToken,
} from "@/domain/content/display";
import type {
  MeasurementProfile,
  ObservationStatus,
  SpecimenRecord,
} from "@/domain/content/types";
import { AgeGuide, ConditionGuide } from "./RecordGuides";
import { ExhibitIcon } from "./ExhibitIcon";

export function CollectionRecord({
  specimen,
  measurementProfile,
}: {
  specimen: SpecimenRecord;
  measurementProfile: MeasurementProfile;
}) {
  const {
    ageClass,
    ageDetail,
    sex,
    condition,
    conditionDescription,
    identification,
  } = specimen;
  return (
    <section
      className="spec-panel record-panel"
      id="record"
      aria-labelledby="collection-record-title"
    >
      <h2 id="collection-record-title">
        <ExhibitIcon name="record" />
        Collection record
      </h2>
      <dl className="record-facts">
        <div>
          <dt>
            <ExhibitIcon name="sex" />
            Sex
          </dt>
          <dd>
            {(sex === "male" || sex === "female") && <ExhibitIcon name={sex} />}
            {humanizeToken(sex)}
          </dd>
        </div>
        <div>
          <dt>
            <ExhibitIcon name="age" />
            Age
            <AgeGuide />
          </dt>
          <dd>{humanizeToken(ageClass)}</dd>
        </div>
        <div>
          <dt>
            <ExhibitIcon name="condition" />
            Condition
            <ConditionGuide />
          </dt>
          <dd className="record-primary-value">{humanizeToken(condition)}</dd>
        </div>
      </dl>
      {ageDetail && (
        <p className="record-evidence">
          <strong>Age</strong> {ageDetail}
        </p>
      )}
      {conditionDescription && (
        <p className="record-evidence">
          <strong>Condition</strong> {conditionDescription}
        </p>
      )}
      <dl className="data-list provenance">
        <div>
          <dt>
            <ExhibitIcon name="owner" />
            Owner
          </dt>
          <dd>{specimen.ownerCredit}</dd>
        </div>
        {specimen.contributorCredit && (
          <div>
            <dt>Contributor</dt>
            <dd>{specimen.contributorCredit}</dd>
          </div>
        )}
        <div>
          <dt>
            <ExhibitIcon name="source" />
            Acquisition source
          </dt>
          <dd>{humanizeToken(specimen.acquisitionSource)}</dd>
        </div>
        <div>
          <dt>
            <ExhibitIcon name="calendar" />
            Acquisition date
          </dt>
          <dd>{formatPartialDate(specimen.acquisitionDate)}</dd>
        </div>
        <div>
          <dt>
            <ExhibitIcon name="pin" />
            Location
          </dt>
          <dd>
            <a href="#location">
              {specimen.location.label ?? "Not recorded"} ↓
            </a>
            {specimen.location.generalization && (
              <small>
                {coordinateGeneralizationLabel(
                  specimen.location.generalization,
                )}
              </small>
            )}
          </dd>
        </div>
      </dl>
      <details className="additional-record-data">
        <summary>Show additional recorded data</summary>
        <dl className="data-list">
          <div>
            <dt>Identification confidence</dt>
            <dd>{humanizeToken(identification.confidence)}</dd>
          </div>
          <div>
            <dt>Identified by</dt>
            <dd>{humanizeToken(identification.identifiedBy)}</dd>
          </div>
          <div>
            <dt>Pathology</dt>
            <dd>
              {formatObservation(specimen.pathology.status)}
              {specimen.pathology.description && (
                <small>{specimen.pathology.description}</small>
              )}
            </dd>
          </div>
          <div>
            <dt>Trauma</dt>
            <dd>
              {formatObservation(specimen.trauma.status)}
              {specimen.trauma.description && (
                <small>{specimen.trauma.description}</small>
              )}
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
