import Link from "next/link";

import {
  measurementDefinitions,
  measurementProfileLayouts,
  type MeasurementProfile,
} from "@/domain/content/types";
import {
  ageClassCriteria,
  ageClassNote,
  conditionCriteria,
  conditionNote,
} from "@/domain/vocabulary/criteria";

import { GuideDialog } from "./GuideDialog";

export function AgeGuide() {
  return (
    <GuideDialog title="Age-class guide" triggerLabel="How age is estimated">
      <GuideTable
        columns={["Age group", "Typical skull and tooth characteristics"]}
        rows={ageClassCriteria.map((item) => [item.label, item.description])}
      />
      <p className="guide-note">{ageClassNote}</p>
    </GuideDialog>
  );
}

export function ConditionGuide() {
  return (
    <GuideDialog
      title="Specimen-condition guide"
      triggerLabel="View condition scale"
    >
      <GuideTable
        columns={["Condition", "Typical characteristics"]}
        rows={conditionCriteria.map((item) => [
          `${item.scale} · ${item.label}`,
          item.description,
        ])}
      />
      <p className="guide-note">{conditionNote}</p>
    </GuideDialog>
  );
}

export function MeasurementGuide({ profile }: { profile: MeasurementProfile }) {
  const layout = measurementProfileLayouts[profile];
  const measurementKeys = [...layout.primary, ...layout.additional];
  return (
    <GuideDialog
      title="Measurement guide"
      triggerLabel="Open measurement guide"
    >
      <p>
        This quick guide defines the profile-specific fields stored for this
        specimen. The complete illustrated reference documents the collection’s
        broader measurement vocabulary; a shared label does not by itself
        confirm that a legacy value followed every illustrated landmark.
      </p>
      <p>
        <Link href={profile === "bird" ? "/methodology/birds" : "/methodology"}>
          Open the full illustrated measurement reference →
        </Link>
      </p>
      <GuideTable
        columns={["Measurement", "Current definition"]}
        rows={measurementKeys.map((key) => [
          `${measurementDefinitions[key].label} (${measurementDefinitions[key].unit})`,
          measurementDefinitions[key].description,
        ])}
      />
    </GuideDialog>
  );
}

function GuideTable({
  columns,
  rows,
}: {
  columns: readonly [string, string];
  rows: readonly (readonly [string, string])[];
}) {
  return (
    <div className="guide-table-wrap">
      <table className="guide-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, description]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
