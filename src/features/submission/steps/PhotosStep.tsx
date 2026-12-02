"use client";

import { useId, useState, type DragEvent } from "react";

import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";

import { Field, ChoiceCards } from "../FormControls";
import { useSubmissionForm } from "../formContext";

export const viewCopy: Record<
  CanonicalView,
  { label: string; instruction: string }
> = {
  lateral: {
    label: "Lateral (side)",
    instruction:
      "The skull from the side, camera level with it and square to the midline.",
  },
  oblique: {
    label: "Oblique",
    instruction: "From the front and one side, at about 45 degrees.",
  },
  frontal: {
    label: "Frontal",
    instruction: "Straight at the face, camera level with the eye sockets.",
  },
  dorsal: {
    label: "Dorsal (top)",
    instruction: "From directly above, looking down on the top of the skull.",
  },
  ventral: {
    label: "Ventral (underside)",
    instruction: "From directly below, with the palate facing the camera.",
  },
  "mandible-dorsal": {
    label: "Lower jaw from above",
    instruction: "The mandible on its own, photographed from directly above.",
  },
};

const accept = "image/jpeg,image/png,image/webp";

function PhotoSlot({ view }: { view: CanonicalView }) {
  const { photoSlots, addPhoto, removePhoto, draft, findingsFor } =
    useSubmissionForm();
  const id = useId();
  const [dragging, setDragging] = useState(false);
  const slot = photoSlots[view];
  const stored = draft.photos[view];
  const copy = viewCopy[view];
  const findings = findingsFor(`photos.${view}`);
  const inputId = `${id}-file`;

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) addPhoto(view, file);
  };

  return (
    <Field
      field={`photos.${view}`}
      label={copy.label}
      tier={view === "lateral" ? "required" : "recommended"}
      hint={copy.instruction}
      group
      className="photo-field"
    >
      {({ describedBy }) => (
        <div
          className={dragging ? "photo-slot photo-slot-dragging" : "photo-slot"}
          data-state={slot.status}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <div
            className="photo-slot-preview"
            aria-hidden={slot.status !== "ready"}
          >
            {slot.status === "ready" && slot.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local blob preview
              <img
                src={slot.previewUrl}
                alt={`Preview of the ${copy.label.toLowerCase()} photo`}
              />
            ) : slot.status === "working" ? (
              <span className="photo-slot-working" role="status">
                Checking the photo…
              </span>
            ) : (
              <span className="photo-slot-empty">{copy.label}</span>
            )}
          </div>
          <div className="photo-slot-body">
            {slot.status === "ready" || slot.status === "missing" ? (
              <p className="photo-slot-file">
                {stored?.fileName ?? "Photo"}
                {stored ? (
                  <span>
                    {" "}
                    · {stored.originalWidth.toLocaleString("en")} ×{" "}
                    {stored.originalHeight.toLocaleString("en")} px
                  </span>
                ) : null}
                {slot.status === "ready" && findings.length === 0 ? (
                  <span className="photo-slot-passed">
                    {" "}
                    · Passed the checks
                  </span>
                ) : null}
              </p>
            ) : null}
            {slot.status === "missing" ? (
              <p className="finding finding-block" role="alert">
                This photo is no longer stored in this browser. Add it again.
              </p>
            ) : null}
            {slot.status === "refused" ? (
              <p className="finding finding-block" role="alert">
                <span className="finding-severity">Not used:</span>{" "}
                {slot.fileName}. {slot.message}
              </p>
            ) : null}
            <div className="photo-slot-actions">
              <label className="button-like" htmlFor={inputId}>
                {slot.status === "empty" || slot.status === "refused"
                  ? "Choose photo"
                  : "Replace"}
                <span className="visually-hidden">
                  {" "}
                  for the {copy.label.toLowerCase()} view
                </span>
              </label>
              <input
                id={inputId}
                className="visually-hidden"
                type="file"
                accept={accept}
                aria-describedby={describedBy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) addPhoto(view, file);
                  event.target.value = "";
                }}
              />
              {slot.status === "ready" ||
              slot.status === "missing" ||
              slot.status === "refused" ? (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => removePhoto(view)}
                >
                  Remove
                  <span className="visually-hidden">
                    {" "}
                    the {copy.label.toLowerCase()} photo
                  </span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </Field>
  );
}

function PhotoTray() {
  const { addPhoto, photoSlots } = useSubmissionForm();
  const id = useId();
  const [files, setFiles] = useState<File[]>([]);
  return (
    <div className="photo-tray">
      <label className="button-like" htmlFor={`${id}-many`}>
        Add several photos at once
      </label>
      <input
        id={`${id}-many`}
        className="visually-hidden"
        type="file"
        accept={accept}
        multiple
        onChange={(event) => {
          setFiles((current) => [
            ...current,
            ...Array.from(event.target.files ?? []),
          ]);
          event.target.value = "";
        }}
      />
      {files.length > 0 ? (
        <ul className="photo-tray-list" aria-label="Photos waiting for a view">
          {files.map((file, index) => (
            <li key={`${file.name}-${file.size}-${index}`}>
              <span className="photo-tray-name">{file.name}</span>
              <label
                className="visually-hidden"
                htmlFor={`${id}-assign-${index}`}
              >
                Use {file.name} as
              </label>
              <select
                id={`${id}-assign-${index}`}
                value=""
                onChange={(event) => {
                  const view = event.target.value as CanonicalView;
                  if (!view) return;
                  addPhoto(view, file);
                  setFiles((current) =>
                    current.filter((_, at) => at !== index),
                  );
                }}
              >
                <option value="">Use as…</option>
                {canonicalViews.map((view) => (
                  <option key={view} value={view}>
                    {viewCopy[view].label}
                    {photoSlots[view].status === "ready" ? " (replace)" : ""}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  setFiles((current) => current.filter((_, at) => at !== index))
                }
              >
                Discard<span className="visually-hidden"> {file.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function PhotosStep() {
  const { draft, updateAnswers, touch } = useSubmissionForm();
  const lateral = draft.answers.photos?.lateral;
  return (
    <>
      <p className="step-intro">
        One photo per view, on a plain background. The lateral photo is
        required; the others make the record much more useful. Photos stay in
        this browser until you save the package. Location data in the files is
        never read or kept.
      </p>
      <PhotoTray />
      <div className="photo-grid">
        {canonicalViews.map((view) => (
          <PhotoSlot key={view} view={view} />
        ))}
      </div>
      {lateral ? (
        <Field
          field="photos.lateral.orientation"
          label="Which way does the snout point in the lateral photo?"
          tier="required"
          group
        >
          {({ describedBy }) => (
            <ChoiceCards
              name="orientation"
              compact
              describedBy={describedBy}
              choices={[
                { value: "left", label: "← To the left" },
                { value: "right", label: "To the right →" },
              ]}
              value={lateral.orientation}
              onChange={(orientation) => {
                updateAnswers((answers) => {
                  const current = answers.photos?.lateral;
                  if (!current) return answers;
                  const { orientation: _previous, ...rest } = current;
                  void _previous;
                  return {
                    ...answers,
                    photos: {
                      ...answers.photos,
                      lateral: orientation ? { ...rest, orientation } : rest,
                    },
                  };
                });
                touch("photos.lateral.orientation");
              }}
            />
          )}
        </Field>
      ) : null}
    </>
  );
}
