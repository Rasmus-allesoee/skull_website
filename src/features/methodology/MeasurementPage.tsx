import Link from "next/link";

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
      <nav className="methodology-breadcrumb" aria-label="Breadcrumb">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          <li>Methodology</li>
          <li aria-current="page">Measurements</li>
        </ol>
      </nav>

      <MeasurementReferenceBoard profile={profile} reference={reference} />
    </MuseumShell>
  );
}
