import type { MeasureId } from "@/domain/statistics/collection";

/** A skull from above, its snout pointing up. */
const cranium =
  "M12 2.2c1.5 0 2.1 1.5 2.4 3.6.2 1.7.6 2.6 1.4 3.4 1.9.6 3.5 2 3.5 4.1 0 1.5-.9 2.5-2.2 2.9-.3 3.4-2.2 5.6-5.1 5.6s-4.8-2.2-5.1-5.6c-1.3-.4-2.2-1.4-2.2-2.9 0-2.1 1.6-3.5 3.5-4.1.8-.8 1.2-1.7 1.4-3.4C9.9 3.7 10.5 2.2 12 2.2z";
/** A lower jaw from the side. */
const jaw =
  "M2.6 13.2c4 1.2 8.2 1.4 11.6.4.8-3 1.6-5.6 3-7.8l1.7 2.6 1.9-.6c-.5 3.4-.8 6.8-1.4 10.4-5 1.6-12.4-.2-16.8-5z";

const drawings: Record<MeasureId, { outline: string; span: string }> = {
  length: { outline: cranium, span: "M12 2.2v19.6" },
  width: { outline: cranium, span: "M4.7 13.3h14.6" },
  cranium: { outline: cranium, span: "M6.9 17h10.2" },
  interorbital: { outline: cranium, span: "M8.6 8.4h6.8" },
  postorbital: { outline: cranium, span: "M7.6 11.2h8.8" },
  mandible: { outline: jaw, span: "M2.6 21h17" },
  ramus: { outline: jaw, span: "M22.2 5.8v12.6" },
};

/** Where on the skull a measurement is taken. */
export function MeasureIcon({ measure }: { measure: MeasureId }) {
  const { outline, span } = drawings[measure];
  return (
    <svg className="measure-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={outline} />
      <path className="measure-span" d={span} />
    </svg>
  );
}
