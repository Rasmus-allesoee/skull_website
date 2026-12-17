import { getMeasurementReference } from "@/data/measurements";
import { preferredDiagram } from "@/domain/methodology/links";
import { MeasurementDiagramFigure } from "@/features/methodology/MeasurementDiagramFigure";
export function LengthFigure({ profile }: { profile: "mammal" | "bird" }) {
  const diagram = preferredDiagram(
    getMeasurementReference(profile).diagrams,
    1,
  );
  if (!diagram) return null;
  return (
    <span className="length-figure">
      <MeasurementDiagramFigure
        diagram={diagram}
        number={1}
        renderWidth={420}
        renderHeight={196}
        idPrefix={"guide-" + profile}
        label={
          profile === "bird"
            ? "Upper bill tip to back of braincase"
            : "Skull length excluding projecting teeth"
        }
      />
    </span>
  );
}
