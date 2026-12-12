import { formatMeasurement } from "@/domain/content/display";
import { ExhibitIcon } from "./ExhibitIcon";
import {
  measurementDefinitions,
  measurementProfileLayouts,
  resolveMeasurementProfile,
  type MeasurementKey,
  type SpecimenRecord,
  type TaxonRecord,
} from "@/domain/content/types";

import { MeasurementGuide } from "./RecordGuides";

export function MeasurementPanel({
  taxon,
  specimen,
}: {
  taxon: TaxonRecord;
  specimen: SpecimenRecord;
}) {
  const measurementProfile = resolveMeasurementProfile(
    taxon.hierarchy.classSlug,
    taxon.hierarchy.className,
  );
  const layout = measurementProfileLayouts[measurementProfile];
  return (
    <section
      className="spec-panel measurements"
      id="measurements"
      aria-labelledby="measurements-title"
      data-measurement-profile={measurementProfile}
    >
      <div className="measurement-data">
        <header>
          <h2 id="measurements-title">
            <ExhibitIcon name="ruler" />
            Measurements
          </h2>
          <MeasurementGuide profile={measurementProfile} />
        </header>
        <MeasurementList keys={layout.primary} specimen={specimen} />
        <details>
          <summary>Show additional recorded measurements</summary>
          <MeasurementList keys={layout.additional} specimen={specimen} />
        </details>
      </div>
    </section>
  );
}

function MeasurementList({
  keys,
  specimen,
}: {
  keys: readonly MeasurementKey[];
  specimen: SpecimenRecord;
}) {
  return (
    <dl className="data-list measurement-list">
      {keys.map((key) => (
        <div key={key}>
          <dt>{measurementDefinitions[key].label}</dt>
          <dd>{formatMeasurement(specimen.measurements[key])}</dd>
        </div>
      ))}
    </dl>
  );
}
