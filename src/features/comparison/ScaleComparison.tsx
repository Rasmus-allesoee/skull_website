"use client";

import { ExhibitIcon } from "../exhibit/ExhibitIcon";
import Link from "next/link";
import { useId, useMemo, useState } from "react";

import { buildComparisonHref } from "@/domain/comparison/link";
import { getMeasuredValue } from "@/domain/comparison/scale";
import type { SkullComparisonRecord } from "@/domain/comparison/types";

import { ComparisonSelector } from "./ComparisonSelector";
import { MeasurementDifferences } from "./MeasurementDifferences";
import { ScaledSkullImage } from "./ScaledSkullImage";

export function ScaleComparison({
  primary,
  options,
  defaultComparisonId,
}: {
  primary: SkullComparisonRecord;
  options: SkullComparisonRecord[];
  defaultComparisonId: string;
}) {
  const [overlay, setOverlay] = useState(false);
  const [blend, setBlend] = useState(50);
  const titleId = useId();
  const [selectedId, setSelectedId] = useState(defaultComparisonId);
  const comparison = useMemo(
    () =>
      options.find((option) => option.id === selectedId) ?? options[0] ?? null,
    [options, selectedId],
  );

  if (!comparison) {
    return (
      <section className="scale-comparison scale-comparison-unavailable">
        <h2>Size comparison</h2>
        <p>No eligible calibrated comparison is available.</p>
      </section>
    );
  }

  const primaryLength = getMeasuredValue(primary.measurements.skullLength);
  const comparisonLength = getMeasuredValue(
    comparison.measurements.skullLength,
  );
  if (primaryLength === null || comparisonLength === null) {
    return (
      <section className="scale-comparison scale-comparison-unavailable">
        <h2>Size comparison</h2>
        <p>
          True-to-scale comparison is unavailable without a reviewed lateral
          image and maximum skull length.
        </p>
      </section>
    );
  }

  const largestLengthMm = Math.max(primaryLength, comparisonLength);
  // Constrain the pair together, including tall skulls, so both tracks
  // always use exactly the same number of pixels per millimetre.
  const heightRatio = Math.max(
    ...[primary, comparison].map(
      ({ image, measurements }) =>
        (image.subjectBounds.height / image.subjectBounds.width) *
        (measurements.skullLength.value! / largestLengthMm),
    ),
  );
  return (
    <section
      className="spec-panel scale-comparison"
      id="comparison"
      aria-labelledby={titleId}
    >
      <header className="scale-comparison-heading">
        <h2 id={titleId}>
          <ExhibitIcon name="comparison" />
          Size comparison
        </h2>
        <div
          className="comparison-modes"
          role="group"
          aria-label="Comparison layout"
        >
          <button
            type="button"
            aria-pressed={!overlay}
            onClick={() => setOverlay(false)}
          >
            <ExhibitIcon name="split" />
            Side by side
          </button>
          <button
            type="button"
            aria-pressed={overlay}
            onClick={() => setOverlay(true)}
          >
            <ExhibitIcon name="overlay" />
            Overlay
          </button>
        </div>
        <ComparisonSelector
          options={options}
          selectedId={comparison.id}
          primaryLength={primaryLength}
          onSelect={(id) => {
            setBlend(50);
            setSelectedId(id);
          }}
        />
      </header>
      <div className="scale-comparison-body">
        <div className="scale-visual-comparison">
          <div
            className="skull-pair"
            data-overlay={overlay || undefined}
            style={
              {
                "--pair-height": heightRatio,
                "--blend": blend / 100,
              } as React.CSSProperties
            }
          >
            <ScaledSkullImage
              record={primary}
              largestLengthMm={largestLengthMm}
              targetOrientation={primary.image.orientation}
              position="primary"
            />
            <ScaledSkullImage
              record={comparison}
              largestLengthMm={largestLengthMm}
              targetOrientation={primary.image.orientation}
              position="comparison"
            />
          </div>
          {overlay && (
            <label className="blend-control">
              <span>{primary.specimenId}</span>
              <input
                aria-label="Blend skulls"
                aria-valuetext={`${100 - blend}% ${primary.label}, ${blend}% ${comparison.label}`}
                type="range"
                min="0"
                max="100"
                value={blend}
                onChange={(event) => setBlend(event.target.valueAsNumber)}
              />
              <span>{comparison.specimenId ?? comparison.label}</span>
            </label>
          )}
          <div className="comparison-foot">
            {comparison.note && (
              <p className="comparison-reference-note">{comparison.note}</p>
            )}
            <Link
              className="comparison-full-link"
              href={buildComparisonHref(
                [{ id: primary.id }, { id: comparison.id }],
                [primary.id, comparison.id],
              )}
            >
              Open full comparison →
            </Link>
          </div>
        </div>
        <MeasurementDifferences primary={primary} comparison={comparison} />
      </div>
    </section>
  );
}
