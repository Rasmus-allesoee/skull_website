import "./measurements.css";

import { MuseumShell } from "@/components/MuseumShell";
import { getMeasurementReference } from "@/data/measurements";
import { MeasurementReferenceBoard } from "@/features/methodology/MeasurementReferenceBoard";

export function MeasurementPage({ profile }: { profile: "bird" | "mammal" }) {
  const reference = getMeasurementReference(profile);
  return (
    <MuseumShell
      activePath="/methodology"
      footerContext="Measurements · Illustrated collection reference"
      mainClassName="methodology-page"
    >
      <MeasurementReferenceBoard profile={profile} reference={reference} />
    </MuseumShell>
  );
}
