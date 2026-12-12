import Link from "next/link";
import { formatMeasurement, humanizeToken } from "@/domain/content/display";
import type { SpecimenRecord } from "@/domain/content/types";
import { ExhibitIcon } from "./ExhibitIcon";

export function PreparationTimeline({
  specimen,
}: {
  specimen: SpecimenRecord;
}) {
  const { preparation } = specimen;
  const concentration = preparation.whitening.hydrogenPeroxidePercent;
  return (
    <section
      className="spec-panel preparation-panel"
      id="preparation"
      aria-labelledby="preparation-title"
    >
      <h2 id="preparation-title">
        <ExhibitIcon name="preparation" />
        Skull preparation
      </h2>
      <ol className="preparation-timeline">
        {(["defleshing", "degreasing", "whitening"] as const).map((step) => {
          const { method, duration } = preparation[step];
          return (
            <li key={step}>
              <Link href={`/guides/skull-preparation#${step}`}>
                <ExhibitIcon name={step} />
                {humanizeToken(step)} <span aria-hidden="true">↗</span>
              </Link>
              <div>
                {method.length
                  ? method.map(humanizeToken).join(" + ")
                  : "Not recorded"}
                {step === "whitening" && concentration.value !== null && (
                  <small>Peroxide · {formatMeasurement(concentration)}</small>
                )}
                {duration.value !== null && (
                  <small>Duration · {formatMeasurement(duration)}</small>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {preparation.notes && (
        <p className="record-note">
          <strong>Cleaning notes</strong> {preparation.notes}
        </p>
      )}
    </section>
  );
}
