"use client";

import { useEffect, useId, useRef, useState, type DragEvent } from "react";

import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";
import {
  orientedSize,
  readImageHeader,
} from "@/domain/submissions/image-header";

import { Field, ChoiceCards } from "../FormControls";
import { useSubmissionForm } from "../formContext";
import { maxFileBytes } from "../photoProcessing";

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
  const [showCutout, setShowCutout] = useState(false);
  const slot = photoSlots[view];
  const stored = draft.photos[view];
  const answer = draft.answers.photos?.[view];
  const cutoutPreviewUrl =
    slot.status === "ready" ? slot.cutoutPreviewUrl : null;
  // Every check ran here: a cut-out, or the checker found the skull.
  const fullyChecked =
    answer?.has_alpha === true || answer?.quality?.mask === "model";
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
      subgrid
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
            {slot.status === "ready" && showCutout && cutoutPreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local blob preview
              <img
                src={cutoutPreviewUrl}
                alt={`Rough preview of the automatic cut-out of the ${copy.label.toLowerCase()} photo`}
              />
            ) : slot.status === "ready" && slot.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local blob preview
              <img
                src={slot.previewUrl}
                alt={`Preview of the ${copy.label.toLowerCase()} photo`}
              />
            ) : slot.status === "working" ? (
              <span className="photo-slot-working" role="status">
                Checking the photo… A photo with a background takes a few
                seconds; the first one also loads the checker.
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
                {slot.status === "ready" &&
                findings.length === 0 &&
                fullyChecked ? (
                  <span className="photo-slot-passed">
                    {" "}
                    · Passed the checks
                  </span>
                ) : null}
              </p>
            ) : null}
            {slot.status === "ready" && answer && !fullyChecked ? (
              <p className="photo-slot-note">
                {slot.checkerProblem ??
                  "This photo could not be checked for sharpness, exposure and its background here."}{" "}
                It will be checked after you submit.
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
              {cutoutPreviewUrl ? (
                <button
                  type="button"
                  className="text-button"
                  aria-pressed={showCutout}
                  onClick={() => setShowCutout((shown) => !shown)}
                >
                  Preview cut-out
                  <span className="visually-hidden">
                    {" "}
                    of the {copy.label.toLowerCase()} photo
                  </span>
                </button>
              ) : null}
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

/** Long edge of a tray thumbnail in device pixels (4rem at 2×). */
const thumbnailEdge = 128;
/** Enough of a file to find the pixel size in any supported header. */
const headerBytes = 1024 * 1024;
let thumbnailQueue: Promise<unknown> = Promise.resolve();

/** Decodes one thumbnail at a time, so six large photos never decode at once. */
function queueThumbnail(task: () => Promise<void>): void {
  const run = thumbnailQueue.then(task, task);
  thumbnailQueue = run.catch(() => undefined);
}

/**
 * A small preview of a photo waiting for its view, so a file named
 * `IMG_2041.jpg` can still be recognized. It is decoded at thumbnail size,
 * after the same decompression guard as the photo checks; a file the
 * browser cannot decode (such as HEIC in most browsers) keeps an empty box.
 */
function TrayThumbnail({ file }: { file: File }) {
  const { config } = useSubmissionForm();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const maxMegapixels = config.photos.max_megapixels;
  useEffect(() => {
    let cancelled = false;
    queueThumbnail(async () => {
      if (cancelled || file.size > maxFileBytes) return;
      const header = readImageHeader(
        new Uint8Array(await file.slice(0, headerBytes).arrayBuffer()),
      );
      const size = orientedSize(header);
      if (!size || (size.width * size.height) / 1_000_000 > maxMegapixels) {
        return;
      }
      let bitmap: ImageBitmap | undefined;
      try {
        bitmap = await createImageBitmap(file, {
          imageOrientation: "from-image",
          resizeWidth:
            size.width >= size.height
              ? thumbnailEdge
              : Math.max(
                  1,
                  Math.round((thumbnailEdge * size.width) / size.height),
                ),
          resizeQuality: "medium",
        });
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const scale = Math.min(
          1,
          thumbnailEdge / Math.max(bitmap.width, bitmap.height),
        );
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas
          .getContext("2d")
          ?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      } catch {
        // Not decodable here; the empty box stays.
      } finally {
        bitmap?.close();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [file, maxMegapixels]);
  return (
    <canvas
      ref={canvasRef}
      className="photo-tray-thumbnail"
      width={1}
      height={1}
      aria-hidden="true"
    />
  );
}

interface TrayEntry {
  key: number;
  file: File;
}

function PhotoTray() {
  const { addPhoto, photoSlots } = useSubmissionForm();
  const id = useId();
  const nextKey = useRef(0);
  const [entries, setEntries] = useState<TrayEntry[]>([]);
  const remove = (key: number) =>
    setEntries((current) => current.filter((entry) => entry.key !== key));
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
          const added = Array.from(event.target.files ?? [], (file) => ({
            key: (nextKey.current += 1),
            file,
          }));
          setEntries((current) => [...current, ...added]);
          event.target.value = "";
        }}
      />
      {entries.length > 0 ? (
        <ul className="photo-tray-list" aria-label="Photos waiting for a view">
          {entries.map(({ key, file }) => (
            <li key={key}>
              <TrayThumbnail file={file} />
              <span className="photo-tray-name">{file.name}</span>
              <label
                className="visually-hidden"
                htmlFor={`${id}-assign-${key}`}
              >
                Use {file.name} as
              </label>
              <select
                id={`${id}-assign-${key}`}
                value=""
                onChange={(event) => {
                  const view = event.target.value as CanonicalView;
                  if (!view) return;
                  addPhoto(view, file);
                  remove(key);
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
                onClick={() => remove(key)}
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
        never read or kept. The background is removed automatically: each photo
        is checked here within seconds, and &ldquo;Preview cut-out&rdquo; shows
        roughly what will be kept. The final cut-out is made in full detail
        after you submit.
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
