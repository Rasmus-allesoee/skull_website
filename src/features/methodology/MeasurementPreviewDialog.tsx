import { useId, useLayoutEffect, useRef, useState } from "react";
import { InspectionHeader } from "@/components/InspectionHeader";
import { preferredDiagram } from "@/domain/methodology/links";
import type {
  MeasurementReference,
  MeasurementDefinition,
} from "@/domain/methodology/types";
import { MeasurementDiagramFigure } from "./MeasurementDiagramFigure";

export function MeasurementPreviewDialog({
  reference,
  initial,
  onClose,
}: {
  reference: MeasurementReference;
  initial: MeasurementDefinition;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [index, setIndex] = useState(reference.definitions.indexOf(initial));
  const [view, setView] = useState<string>();
  const definition = reference.definitions[index]!;
  const { number, name, description } = definition;
  const views = reference.diagrams.filter((d) =>
    d.occurrences.some((o) => o.number === number),
  );
  const diagram =
    views.find((d) => d.id === view) ??
    preferredDiagram(views, number) ??
    views[0]!;
  useLayoutEffect(() => {
    ref.current?.showModal();
  }, []);
  function step(delta: number) {
    setView(undefined);
    setIndex(
      (i) =>
        (i + delta + reference.definitions.length) %
        reference.definitions.length,
    );
  }
  return (
    <dialog
      ref={ref}
      className="collection-preview-dialog measurement-preview-dialog"
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          step(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <div>
        <InspectionHeader
          titleId={id}
          title={`${String(number).padStart(2, "0")} · ${name}`}
          closeLabel="Close diagram preview"
        />
        <div className="measurement-preview-stage">
          <MeasurementDiagramFigure
            diagram={diagram}
            number={number}
            idPrefix={id}
            renderWidth={670}
            renderHeight={490}
            label={diagram.title + " · " + name}
          />
        </div>
        <div className="measurement-views">
          {views.length === 1 ? (
            <span>{diagram.title}</span>
          ) : (
            views.map((d) => (
              <button
                type="button"
                key={d.id}
                aria-pressed={diagram === d}
                onClick={() => setView(d.id)}
              >
                {d.title}
              </button>
            ))
          )}
        </div>
        <p aria-live="polite">
          <strong className="visually-hidden">{name}. </strong>
          {description}
        </p>
        <footer>
          <button type="button" onClick={() => step(-1)}>
            ← Previous
          </button>
          <span>
            {index + 1} of {reference.definitions.length}
          </span>
          <button type="button" onClick={() => step(1)}>
            Next →
          </button>
        </footer>
      </div>
    </dialog>
  );
}
