"use client";

import { useEffect, useId, useState, type ComponentType } from "react";

import {
  formatCoordinates,
  parseCoordinates,
  roundCoordinate,
} from "@/domain/submissions/coordinates";
import type { Coordinates } from "@/domain/submissions/coordinates";
import type { SubmissionAnswers } from "@/domain/submissions/schema";
import { pointPrecisionChoices } from "@/domain/vocabulary/choices";
import type { PointPrecisionAnswer } from "@/domain/vocabulary/choices";

import { Field } from "./FormControls";
import { useSubmissionForm } from "./formContext";
import type { MapPickerCanvasProps } from "./MapPickerCanvas";

type Point = NonNullable<NonNullable<SubmissionAnswers["location"]>["point"]>;

/**
 * The map point (submission plan section 4.3, step 5; owner decision Q2).
 * The pin is published exactly where the person puts it, and the precision
 * slider sets the uncertainty radius around it. Typed or pasted coordinates are
 * the keyboard alternative to the map, which loads only on request.
 */
export function MapPicker() {
  const { draft, updateAnswers, touch } = useSubmissionForm();
  const id = useId();
  const point = draft.answers.location?.point;
  const [pasted, setPasted] = useState("");
  const [pasteProblem, setPasteProblem] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [Canvas, setCanvas] =
    useState<ComponentType<MapPickerCanvasProps> | null>(null);
  const [mapProblem, setMapProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!showMap || Canvas || mapProblem) return;
    let cancelled = false;
    void import("./MapPickerCanvas")
      .then((module) => {
        if (!cancelled) setCanvas(() => module.MapPickerCanvas);
      })
      .catch(() => {
        if (!cancelled) {
          setMapProblem(
            "The map could not be loaded. Type or paste the coordinates instead.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showMap, Canvas, mapProblem]);

  const setPoint = (next: Point | undefined) =>
    updateAnswers((answers) => ({
      ...answers,
      location: { ...answers.location, point: next },
    }));
  const place = (coordinates: Coordinates) => {
    setPoint({
      latitude: roundCoordinate(coordinates.latitude),
      longitude: roundCoordinate(coordinates.longitude),
      precision: point?.precision ?? "1km",
    });
    touch("location.point");
  };

  return (
    <Field
      field="location.point"
      label="Map point"
      tier="recommended"
      group
      hint={
        <>
          The pin is published exactly where you place it. The precision says
          how far the find spot may be from the pin. To keep a place private,
          put the pin somewhere less specific, such as the nearest village, and
          choose a larger precision. Never place it at a home address.
        </>
      }
    >
      {({ describedBy }) => (
        <div className="map-picker">
          <div className="map-picker-inputs">
            <label htmlFor={`${id}-paste`}>
              Type or paste coordinates (latitude, longitude)
            </label>
            <div className="map-picker-paste">
              <input
                id={`${id}-paste`}
                type="text"
                inputMode="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="55.34, 8.45"
                value={pasted}
                aria-describedby={
                  [
                    pasteProblem ? `${id}-paste-problem` : undefined,
                    describedBy,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                onChange={(event) => {
                  setPasted(event.target.value);
                  setPasteProblem(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    (
                      event.currentTarget
                        .nextElementSibling as HTMLButtonElement | null
                    )?.click();
                  }
                }}
              />
              <button
                type="button"
                onClick={() => {
                  const parsed = parseCoordinates(pasted);
                  if (!parsed) {
                    setPasteProblem(
                      "These coordinates could not be read. Use decimal degrees, such as 55.34, 8.45.",
                    );
                    return;
                  }
                  place(parsed);
                  setPasted("");
                }}
              >
                Use coordinates
              </button>
            </div>
            {pasteProblem ? (
              <p
                className="finding finding-block"
                id={`${id}-paste-problem`}
                role="alert"
              >
                {pasteProblem}
              </p>
            ) : null}
            {point ? (
              <p className="map-picker-current">
                Pin: <span className="tabular">{formatCoordinates(point)}</span>{" "}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setPoint(undefined);
                    touch("location.point");
                  }}
                >
                  Remove pin
                </button>
              </p>
            ) : null}
          </div>

          {showMap ? (
            mapProblem ? (
              <p className="finding finding-block">{mapProblem}</p>
            ) : Canvas ? (
              <Canvas
                point={point ?? null}
                radiusM={
                  pointPrecisionChoices.find(
                    (choice) => choice.value === point?.precision,
                  )?.uncertaintyM ?? null
                }
                onPlace={place}
              />
            ) : (
              <p className="map-picker-loading" role="status">
                Loading the map…
              </p>
            )
          ) : (
            <button
              type="button"
              onClick={() => {
                const canvas = document.createElement("canvas");
                if (!(
                  canvas.getContext("webgl2") ?? canvas.getContext("webgl")
                )) {
                  setMapProblem(
                    "The map cannot start in this browser. Type or paste the coordinates instead.",
                  );
                }
                setShowMap(true);
              }}
            >
              Show the map
            </button>
          )}

          {point ? (
            <PrecisionSlider
              value={point.precision}
              onChange={(precision) => setPoint({ ...point, precision })}
              onCommit={() => touch("location.point")}
            />
          ) : null}
        </div>
      )}
    </Field>
  );
}

/**
 * How precise the pin is, from exact to about 100 km. A native range input
 * over the precision stops, so it works with the keyboard and screen readers;
 * the map draws the chosen circle as it moves.
 */
function PrecisionSlider({
  value,
  onChange,
  onCommit,
}: {
  value: PointPrecisionAnswer;
  onChange: (value: PointPrecisionAnswer) => void;
  onCommit: () => void;
}) {
  const id = useId();
  const index = Math.max(
    0,
    pointPrecisionChoices.findIndex((choice) => choice.value === value),
  );
  const current = pointPrecisionChoices[index]!;
  const last = pointPrecisionChoices.length - 1;
  return (
    <div className="map-picker-precision">
      <div className="map-picker-precision-heading">
        <label htmlFor={id}>How precise is the pin?</label>
        <output htmlFor={id} className="tabular">
          {current.label}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={last}
        step={1}
        value={index}
        aria-valuetext={current.label}
        onChange={(event) => {
          const next = pointPrecisionChoices[Number(event.target.value)];
          if (next) onChange(next.value);
        }}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        onBlur={onCommit}
      />
      <p className="map-picker-precision-ends" aria-hidden>
        <span>{pointPrecisionChoices[0]!.label}</span>
        <span>{pointPrecisionChoices[last]!.label.replace("About ", "")}</span>
      </p>
    </div>
  );
}
