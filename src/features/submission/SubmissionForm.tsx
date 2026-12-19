"use client";

import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  CorrectionStep,
  CorrectionChanges,
  fetchCorrection,
} from "./steps/CorrectionStep";
import type { CorrectionBase } from "@/domain/submissions/corrections";
import { canonicalViews } from "@/domain/content/types";
import type { CanonicalView } from "@/domain/content/types";
import type { MeasurementReference } from "@/domain/methodology/types";
import type { RulesConfig } from "@/domain/submissions/config";
import {
  assessCompleteness,
  submissionSteps,
} from "@/domain/submissions/fields";
import { resolveIdentification } from "@/domain/submissions/identification";
import { createSubmissionPackage } from "@/domain/submissions/package";
import type { ReferenceRanges } from "@/domain/submissions/plausibility";
import {
  evaluateSubmission,
  findingKey,
} from "@/domain/submissions/rules/registry";
import type { PublishedPhotoFingerprints } from "@/domain/submissions/rules/types";
import { submissionSchemaVersion } from "@/domain/submissions/schema";
import type {
  SubmissionAnswers,
  SubmissionMode,
  SubmissionPayload,
} from "@/domain/submissions/schema";

import {
  fieldDomId,
  newDraft,
  nextDraftFrom,
  pruneAnswers,
  reviewStep,
  stepForField,
} from "./draft";
import type { Draft, FormStep } from "./draft";
import {
  deleteDraft,
  deletePhoto,
  getPhoto,
  listDrafts,
  loadDraft,
  putPhoto,
  saveDraft,
} from "./draftStore";
import type { DraftSummary } from "./draftStore";
import {
  loadCountryBorder,
  loadedCountryBorder,
  subscribeCountryBorders,
} from "./countryBorders";
import { SubmissionFormContext, useSubmissionForm } from "./formContext";
import type {
  PhotoSlotState,
  PickerTaxon,
  SubmissionFormApi,
} from "./formContext";
import { FindingList } from "./FormControls";
import {
  fetchIntakeAvailability,
  forgetVerifiedEmail,
  IntakeRequestError,
  loadRevision,
  readVerifiedEmail,
  sendSubmission,
  subscribeVerifiedEmail,
} from "./hostedIntake";
import type { IntakeAvailability } from "./hostedIntake";
import { analysePhoto } from "./photoAnalysis";
import { BiologyStep } from "./steps/BiologyStep";
import { CreditStep } from "./steps/CreditStep";
import { IdentificationStep } from "./steps/IdentificationStep";
import { LocationStep } from "./steps/LocationStep";
import { MeasurementsStep } from "./steps/MeasurementsStep";
import { PhotosStep } from "./steps/PhotosStep";
import { PreparationStep } from "./steps/PreparationStep";
import { ReviewStep } from "./steps/ReviewStep";

/**
 * The submission form (submission plan section 4): one client island with
 * seven question steps and Review, saved locally after every change. When
 * hosted intake is open here (Gate 5), the form verifies the email with a
 * code and Review sends the submission; otherwise Review saves a `.zip`
 * package for `pnpm submissions:ingest`.
 */

export interface SubmissionFormProps {
  viewExamples: Partial<Record<CanonicalView, ReactNode>>;
  mode: SubmissionMode;
  config: RulesConfig;
  termsVersion: string;
  pickerTaxa: PickerTaxon[];
  ranges: ReferenceRanges | null;
  publishedPhotos: PublishedPhotoFingerprints | null;
  references: Record<"mammal" | "bird", MeasurementReference>;
}

const steps: { step: FormStep; title: string }[] = [
  ...submissionSteps.map((entry) => ({
    step: entry.step as FormStep,
    title: entry.title,
  })),
  { step: reviewStep, title: "Review and save" },
];

const shortTitles: Record<FormStep, string> = {
  1: "Animal",
  2: "Photos",
  3: "Size",
  4: "Biology",
  5: "Origin",
  6: "Cleaning",
  7: "Credit",
  8: "Review",
};

const emptySlots = (): Record<CanonicalView, PhotoSlotState> =>
  Object.fromEntries(
    canonicalViews.map((view) => [view, { status: "empty" }]),
  ) as Record<CanonicalView, PhotoSlotState>;

const subscribeNever = () => () => undefined;

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function draftTitle(draft: Draft, taxa: readonly PickerTaxon[]) {
  if (draft.answers.correction)
    return "Correction · " + draft.answers.correction.specimen_id;
  const taxon = draft.answers.identification?.taxon;
  if (!taxon) return "Unnamed specimen";
  if (taxon.kind === "collection") {
    const known = taxa.find((entry) => entry.taxonId === taxon.taxon_id);
    return known?.englishName ?? known?.scientificName ?? taxon.taxon_id;
  }
  if (taxon.kind === "gbif") {
    return taxon.english_name ?? taxon.match.canonical_name;
  }
  return taxon.scientific_name;
}

function downloadBytes(bytes: Uint8Array<ArrayBuffer>, fileName: string) {
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/zip" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function SubmissionForm(props: SubmissionFormProps) {
  // Drafts live in this browser only, so the form starts after hydration.
  const ready = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  if (!ready) return null;
  return <BrowserForm {...props} />;
}

function BrowserForm(props: SubmissionFormProps) {
  const [drafts, setDrafts] = useState<DraftSummary[]>(listDrafts);
  const refreshDrafts = () => setDrafts(listDrafts());
  // Only an explicit start from the landing page can skip the chooser.
  const [draft, setDraft] = useState<Draft | null>(() =>
    !drafts.length && window.location.hash === "#start"
      ? newDraft(new Date())
      : null,
  );
  useEffect(() => {
    if (window.location.hash === "#start")
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
  }, []);
  const [intake, setIntake] = useState<IntakeAvailability | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetchIntakeAvailability().then((result) => {
      if (!cancelled && result && result.access !== "closed") setIntake(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const mode = intake ? "hosted" : props.mode;

  // A status link's "Revise" opens the submission for changes (plan section
  // 4.7): the draft it was sent from when this browser still has it,
  // otherwise its answers from the server, whose photos are added again.
  const [revisionProblem, setRevisionProblem] = useState<string | null>(null);
  const [requested, setRequested] = useState(
    () => /^#correct=(SPEC-\d{4,})$/.exec(window.location.hash)?.[1],
  );
  const [base, setBase] = useState<CorrectionBase>();
  const targetId = requested ?? draft?.answers.correction?.specimen_id;
  useEffect(() => {
    if (!targetId || (!requested && base?.specimen_id === targetId)) return;
    const controller = new AbortController();
    void fetchCorrection(targetId, controller.signal)
      .then((record) => {
        if (controller.signal.aborted) return;
        setBase(record);
        setRevisionProblem(null);
        if (requested) {
          const { answers, specimen_id, base_sha256 } = record;
          const saved = listDrafts()
            .map((d) => loadDraft(d.id))
            .find(
              (d) =>
                !d?.submitted &&
                !d?.revising &&
                d?.answers.correction?.specimen_id === specimen_id &&
                d.answers.correction.base_sha256 === base_sha256,
            );
          setDraft(
            saved ?? {
              ...newDraft(new Date()),
              step: 2,
              answers: { ...answers, correction: { specimen_id, base_sha256 } },
            },
          );
          setRequested(undefined);
          window.history.replaceState(
            window.history.state,
            "",
            window.location.pathname,
          );
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setRevisionProblem(
          "The published record could not be loaded. Check your connection and reopen the specimen.",
        );
        setRequested(undefined);
      });
    return () => controller.abort();
  }, [targetId, requested, base]);
  useEffect(() => {
    const match = /^#revise=(.+)$/.exec(window.location.hash);
    if (!match) return;
    const token = decodeURIComponent(match[1]!);
    let cancelled = false;
    void loadRevision(token).then(
      (loaded) => {
        if (cancelled) return;
        // Keep the private token out of the address bar and history.
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
        const local = listDrafts()
          .map((summary) => loadDraft(summary.id))
          .find(
            (candidate) =>
              candidate?.submitted?.id === loaded.submission_id ||
              candidate?.revising?.id === loaded.submission_id,
          );
        const now = new Date();
        const base: Draft = local ?? {
          ...newDraft(now),
          answers: loaded.answers,
          acknowledgements: loaded.acknowledgements,
          ...(loaded.curator_note ? { curatorNote: loaded.curator_note } : {}),
        };
        setDraft({
          ...base,
          step: reviewStep,
          reviewed: true,
          updatedAt: now.toISOString(),
          revising: {
            id: loaded.submission_id,
            statusToken: token,
            revision: loaded.revision,
            message: loaded.message,
          },
        });
      },
      (error: unknown) => {
        if (!cancelled) {
          setRevisionProblem(
            error instanceof Error
              ? error.message
              : "The submission could not be opened for changes.",
          );
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (requested)
    return <p role="status">Opening {requested} for correction…</p>;
  const availability = (
    <span>
      {intake?.access === "owner"
        ? "Drafts open · Public sending paused"
        : mode === "hosted"
          ? "Review your answers before sending."
          : "Save locally · Online sending paused"}
    </span>
  );
  return (
    <>
      {!draft ? (
        <>
          <div className="draft-bar">{availability}</div>
          {revisionProblem ? (
            <p role="alert" className="finding finding-block">
              {revisionProblem}
            </p>
          ) : null}
          <DraftChooser
            example={props.viewExamples.lateral}
            drafts={drafts}
            onStart={() => setDraft(newDraft(new Date()))}
            onResume={(id) => {
              const loaded = loadDraft(id);
              if (loaded) setDraft(loaded);
              else void deleteDraft(id).then(refreshDrafts);
            }}
            onDelete={async (id) => {
              await deleteDraft(id);
              setBase(undefined);
              refreshDrafts();
            }}
          />
        </>
      ) : (
        <DraftEditor
          key={draft.id}
          initial={draft}
          correctionBase={base?.specimen_id === targetId ? base : undefined}
          {...props}
          mode={mode}
          intake={intake}
          availability={availability}
          onClose={() => {
            refreshDrafts();
            setDraft(null);
          }}
          onSwitch={(next) => setDraft(next)}
        />
      )}
    </>
  );
}

function DraftChooser({
  example,
  drafts,
  onStart,
  onResume,
  onDelete,
}: {
  example: ReactNode;
  drafts: DraftSummary[];
  onStart: () => void;
  onResume: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  if (drafts.length === 0) {
    return (
      <section className="draft-chooser draft-start">
        <div>
          <h2>One skull per record</h2>
          <p>
            Have a side photograph, a skull length in millimetres and an
            identification to at least family ready. You can move between steps
            and come back to this draft in the same browser.
          </p>
          <button type="button" className="primary-button" onClick={onStart}>
            Start a submission <span aria-hidden="true">→</span>
          </button>
        </div>
        <a
          href="/contribute/photo-guide#lateral"
          target="_blank"
          rel="noopener"
        >
          {example}See the required side view ↗
        </a>
      </section>
    );
  }
  const format = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <section className="draft-chooser" aria-labelledby="drafts-title">
      <h2 id="drafts-title">Continue where you left off</h2>
      <p>Drafts are saved in this browser only.</p>
      <ul className="draft-list">
        {drafts.map((summary) => (
          <li key={summary.id}>
            <span className="draft-list-title">{summary.title}</span>
            <span className="draft-list-meta">
              {summary.id} · saved{" "}
              {Number.isNaN(Date.parse(summary.updatedAt))
                ? "earlier"
                : format.format(new Date(summary.updatedAt))}
            </span>
            <span className="draft-list-actions">
              <button type="button" onClick={() => onResume(summary.id)}>
                Continue
                <span className="visually-hidden"> {summary.title}</span>
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete the draft "${summary.title}" and its photos from this browser? This cannot be undone.`,
                    )
                  ) {
                    onDelete(summary.id);
                  }
                }}
              >
                Delete<span className="visually-hidden"> {summary.title}</span>
              </button>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onStart}>
        Start a new submission
      </button>
    </section>
  );
}

function DraftEditor({
  initial,
  correctionBase,
  mode,
  config,
  termsVersion,
  pickerTaxa,
  ranges,
  publishedPhotos,
  references,
  onSwitch,
  onClose,
  availability,
  viewExamples,
  intake,
}: SubmissionFormProps & {
  intake: IntakeAvailability | null;
  initial: Draft;
  correctionBase: CorrectionBase | undefined;
  onSwitch: (draft: Draft) => void;
  onClose: () => void;
  availability: ReactNode;
}) {
  const [draft, setDraft] = useState(initial);
  const [slots, setSlots] = useState(emptySlots);
  // Pending until the first save of this editing session completes.
  const [saved, setSaved] = useState<{ at: string; ok: boolean }>({
    at: "",
    ok: true,
  });
  const saveState =
    saved.at !== draft.updatedAt ? "pending" : saved.ok ? "saved" : "failed";
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const today = useMemo(() => localToday(), []);
  const previewUrls = useRef(new Map<CanonicalView, string>());
  const cutoutPreviewUrls = useRef(new Map<CanonicalView, string>());

  // Restore stored photos; a photo whose bytes are gone is removed from the
  // answers, because a package cannot be built without it.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const missing: CanonicalView[] = [];
      for (const view of canonicalViews) {
        if (!initial.answers.photos?.[view]) continue;
        const stored = await getPhoto(initial.id, view).catch(() => null);
        if (cancelled) return;
        if (!stored) {
          missing.push(view);
          continue;
        }
        const url = URL.createObjectURL(stored.preview);
        previewUrls.current.set(view, url);
        const cutoutUrl = stored.cutoutPreview
          ? URL.createObjectURL(stored.cutoutPreview)
          : null;
        if (cutoutUrl) cutoutPreviewUrls.current.set(view, cutoutUrl);
        setSlots((current) => ({
          ...current,
          [view]: {
            status: "ready",
            previewUrl: url,
            cutoutPreviewUrl: cutoutUrl,
            checkerProblem: null,
          },
        }));
      }
      if (missing.length > 0 && !cancelled) {
        setDraft((current) => {
          const photos = { ...current.answers.photos };
          for (const view of missing) delete photos[view];
          return {
            ...current,
            answers: pruneAnswers({ ...current.answers, photos }),
          };
        });
        setSlots((current) => {
          const next = { ...current };
          for (const view of missing) next[view] = { status: "missing" };
          return next;
        });
      }
    })();
    const urls = previewUrls.current;
    const cutoutUrls = cutoutPreviewUrls.current;
    return () => {
      cancelled = true;
      for (const url of urls.values()) URL.revokeObjectURL(url);
      for (const url of cutoutUrls.values()) URL.revokeObjectURL(url);
    };
  }, [initial]);

  // Autosave after a short pause.
  const collectionTaxa = pickerTaxa;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSaved({
        at: draft.updatedAt,
        ok: saveDraft(draft, draftTitle(draft, collectionTaxa)),
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draft, collectionTaxa]);
  // Never lose work (plan section 4.2): save at once when the page is hidden
  // or closed, without waiting for the pause. Local storage is synchronous.
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);
  useEffect(() => {
    const flush = () => {
      saveDraft(latest.current, draftTitle(latest.current, collectionTaxa));
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [collectionTaxa]);

  // LOC-OUTSIDE needs only the chosen country's border, fetched once a pin
  // and a country are both given.
  const country = draft.answers.location?.country;
  const hasPoint = draft.answers.location?.point !== undefined;
  useEffect(() => {
    if (country && hasPoint) loadCountryBorder(country);
  }, [country, hasPoint]);
  const border = useSyncExternalStore(
    subscribeCountryBorders,
    () => loadedCountryBorder(country),
    () => undefined,
  );
  const context = useMemo(
    () => ({
      config,
      today,
      correctionBases: correctionBase
        ? { [correctionBase.specimen_id]: correctionBase }
        : undefined,
      taxa: pickerTaxa,
      ranges: ranges ?? undefined,
      publishedPhotos: publishedPhotos ?? undefined,
      borders: country && border ? { [country]: border } : undefined,
    }),
    [
      config,
      today,
      pickerTaxa,
      ranges,
      publishedPhotos,
      country,
      border,
      correctionBase,
    ],
  );
  const verifiedEmail = useSyncExternalStore(
    subscribeVerifiedEmail,
    readVerifiedEmail,
    () => null,
  );
  const contactEmail = mode === "hosted" ? verifiedEmail?.email : undefined;
  const evaluation = useMemo(
    () =>
      evaluateSubmission(
        {
          answers: draft.answers,
          mode,
          termsVersion,
          contactEmail,
          contactNote: mode === "hosted" ? draft.curatorNote : undefined,
        },
        context,
        draft.acknowledgements,
      ),
    [
      draft.answers,
      draft.acknowledgements,
      draft.curatorNote,
      mode,
      termsVersion,
      contactEmail,
      context,
    ],
  );
  const identification = useMemo(
    () =>
      resolveIdentification(draft.answers.identification?.taxon, pickerTaxa),
    [draft.answers.identification?.taxon, pickerTaxa],
  );

  const change = useCallback((update: (draft: Draft) => Draft) => {
    setDraft((current) => ({
      ...update(current),
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const goTo = useCallback(
    (step: FormStep, field?: string) => {
      pendingFocus.current = field ? fieldDomId(field) : null;
      change((current) => ({
        ...current,
        step,
        reviewed: current.reviewed || step === reviewStep,
      }));
    },
    [change],
  );

  // Move focus to the step heading, or to the field a link pointed at.
  useEffect(() => {
    const target = pendingFocus.current
      ? document.getElementById(pendingFocus.current)
      : null;
    pendingFocus.current = null;
    if (target) {
      target.closest("details")?.setAttribute("open", "");
      const control = target.querySelector<HTMLElement>(
        "input:not([type=hidden]), select, textarea, button",
      );
      (control ?? target).focus();
      target.scrollIntoView({ block: "center" });
    } else {
      // On Review, blocking problems are announced first (GOV.UK pattern).
      const summary =
        draft.step === reviewStep
          ? document.querySelector<HTMLElement>(".error-summary")
          : null;
      (summary ?? headingRef.current)?.focus();
    }
  }, [draft.step]);

  const addPhoto = useCallback(
    (view: CanonicalView, file: File) => {
      setSlots((current) => ({
        ...current,
        [view]: { status: "working", fileName: file.name },
      }));
      void (async () => {
        const result = await analysePhoto(file, view, config).catch(
          (error: unknown) => ({
            ok: false as const,
            message:
              error instanceof Error
                ? `This photo could not be checked: ${error.message}`
                : "This photo could not be checked.",
          }),
        );
        if (!result.ok) {
          setSlots((current) => ({
            ...current,
            [view]: {
              status: "refused",
              fileName: file.name,
              message: result.message,
            },
          }));
          return;
        }
        const { photo } = result;
        try {
          await putPhoto(draft.id, view, {
            bytes: photo.bytes,
            mediaType: photo.descriptor.media_type,
            preview: photo.preview,
            ...(photo.cutoutPreview
              ? { cutoutPreview: photo.cutoutPreview }
              : {}),
          });
        } catch {
          setSlots((current) => ({
            ...current,
            [view]: {
              status: "refused",
              fileName: file.name,
              message:
                "This browser refused to store the photo (storage may be full or blocked, for example in a private window).",
            },
          }));
          return;
        }
        const old = previewUrls.current.get(view);
        if (old) URL.revokeObjectURL(old);
        const url = URL.createObjectURL(photo.preview);
        previewUrls.current.set(view, url);
        const oldCutout = cutoutPreviewUrls.current.get(view);
        if (oldCutout) URL.revokeObjectURL(oldCutout);
        cutoutPreviewUrls.current.delete(view);
        const cutoutUrl = photo.cutoutPreview
          ? URL.createObjectURL(photo.cutoutPreview)
          : null;
        if (cutoutUrl) cutoutPreviewUrls.current.set(view, cutoutUrl);
        setSlots((current) => ({
          ...current,
          [view]: {
            status: "ready",
            previewUrl: url,
            cutoutPreviewUrl: cutoutUrl,
            checkerProblem: photo.checkerProblem,
          },
        }));
        change((current) => {
          const previous = current.answers.photos?.[view];
          const orientation =
            view === "lateral" && previous && "orientation" in previous
              ? previous.orientation
              : undefined;
          return {
            ...current,
            answers: pruneAnswers({
              ...current.answers,
              photos: {
                ...current.answers.photos,
                [view]: orientation
                  ? { ...photo.descriptor, orientation }
                  : photo.descriptor,
              },
            }),
            photos: {
              ...current.photos,
              [view]: {
                fileName: file.name,
                originalWidth: photo.originalWidth,
                originalHeight: photo.originalHeight,
                capturedOn: photo.capturedOn,
              },
            },
            touched: current.touched.includes(`photos.${view}`)
              ? current.touched
              : [...current.touched, `photos.${view}`],
          };
        });
      })();
    },
    [change, config, draft.id],
  );

  const removePhoto = useCallback(
    (view: CanonicalView) => {
      void deletePhoto(draft.id, view).catch(() => undefined);
      const old = previewUrls.current.get(view);
      if (old) URL.revokeObjectURL(old);
      previewUrls.current.delete(view);
      const oldCutout = cutoutPreviewUrls.current.get(view);
      if (oldCutout) URL.revokeObjectURL(oldCutout);
      cutoutPreviewUrls.current.delete(view);
      setSlots((current) => ({ ...current, [view]: { status: "empty" } }));
      change((current) => {
        const photos = { ...current.answers.photos };
        delete photos[view];
        const stored = { ...current.photos };
        delete stored[view];
        return {
          ...current,
          answers: pruneAnswers({ ...current.answers, photos }),
          photos: stored,
        };
      });
    },
    [change, draft.id],
  );

  const correction = draft.answers.correction;
  const api: SubmissionFormApi = {
    correctionBase,
    draft,
    mode,
    config,
    pickerTaxa,
    evaluation,
    identification,
    profile: identification?.profile ?? null,
    today,
    updateAnswers: (update) =>
      change((current) => ({
        ...current,
        answers: pruneAnswers(update(current.answers)),
      })),
    touch: (field) =>
      setDraft((current) =>
        current.touched.includes(field)
          ? current
          : { ...current, touched: [...current.touched, field] },
      ),
    findingsFor: (field) =>
      evaluation.findings.filter(
        (finding) =>
          finding.field === field &&
          (draft.reviewed || draft.touched.includes(field)),
      ),
    setAcknowledged: (finding, acknowledged, note) =>
      change((current) => {
        const key = findingKey(finding);
        const others = current.acknowledgements.filter(
          (entry) => findingKey(entry) !== key,
        );
        return {
          ...current,
          acknowledgements: acknowledged
            ? [
                ...others,
                {
                  rule: finding.rule,
                  ...(finding.field ? { field: finding.field } : {}),
                  ...(note?.trim() ? { note: note.slice(0, 600) } : {}),
                },
              ]
            : others,
        };
      }),
    isAcknowledged: (finding) =>
      draft.acknowledgements.some(
        (entry) => findingKey(entry) === findingKey(finding),
      ),
    acknowledgementNote: (finding) =>
      draft.acknowledgements.find(
        (entry) => findingKey(entry) === findingKey(finding),
      )?.note ?? "",
    goTo,
    photoSlots: slots,
    addPhoto,
    removePhoto,
    intake,
    verifiedEmail,
    setCuratorNote: (note) =>
      change((current) => {
        const next = { ...current };
        if (note?.trim()) next.curatorNote = note;
        else delete next.curatorNote;
        return next;
      }),
    send: async (turnstile, onProgress) => {
      if (!verifiedEmail) {
        throw new IntakeRequestError(
          "Confirm your email address with a code first.",
          401,
          "verify-email",
        );
      }
      const firing = new Set(evaluation.warnings.map(findingKey));
      try {
        const sent = await sendSubmission({
          draftId: draft.id,
          answers: draft.answers,
          acknowledgements: draft.acknowledgements.filter((entry) =>
            firing.has(findingKey(entry)),
          ),
          termsVersion,
          curatorNote: draft.curatorNote,
          emailToken: verifiedEmail.token,
          turnstile,
          reviseToken: draft.revising?.statusToken,
          onProgress,
        });
        change((current) => {
          const next: Draft = {
            ...current,
            submitted: {
              id: sent.submissionId,
              statusUrl: sent.statusUrl,
              at: new Date().toISOString(),
            },
          };
          delete next.revising;
          return next;
        });
        return sent;
      } catch (error) {
        if (
          error instanceof IntakeRequestError &&
          error.code === "verify-email"
        ) {
          forgetVerifiedEmail();
        }
        throw error;
      }
    },
  };

  const buildPackage = async () => {
    const answers: SubmissionAnswers = draft.answers;
    const photos = new Map<string, Uint8Array>();
    for (const view of canonicalViews) {
      const descriptor = answers.photos?.[view];
      if (!descriptor) continue;
      const stored = await getPhoto(draft.id, view);
      if (!stored) {
        throw new Error(
          "A photo is no longer stored in this browser. Add it again, then save.",
        );
      }
      photos.set(descriptor.file, stored.bytes);
    }
    const firing = new Set(evaluation.warnings.map(findingKey));
    const payload: SubmissionPayload = {
      schema_version: submissionSchemaVersion,
      submission_id: draft.id,
      revision: 1,
      mode,
      submitted_on: today,
      ruleset: evaluation.ruleset,
      ...(answers.consents?.licence ? { terms_version: termsVersion } : {}),
      answers,
      acknowledgements: draft.acknowledgements.filter((entry) =>
        firing.has(findingKey(entry)),
      ),
    };
    downloadBytes(
      createSubmissionPackage(payload, photos) as Uint8Array<ArrayBuffer>,
      `${draft.id}.zip`,
    );
  };

  const completeness = assessCompleteness({
    answers: draft.answers,
    mode,
    profile: identification?.profile ?? null,
  });
  const shownSteps =
    mode === "hosted"
      ? steps.map((entry) =>
          entry.step === reviewStep
            ? { ...entry, title: "Review and send" }
            : entry,
        )
      : [...steps];
  if (correction) {
    shownSteps[1] = { step: 2, title: "What needs correcting?" };
    shownSteps[6] = { step: 7, title: "Contact and terms" };
  }
  const current = shownSteps.find((entry) => entry.step === draft.step)!;
  const blockingByStep = new Map<number, number>();
  for (const finding of evaluation.blocking) {
    const step = stepForField(finding.field);
    blockingByStep.set(step, (blockingByStep.get(step) ?? 0) + 1);
  }

  return (
    <SubmissionFormContext.Provider value={api}>
      <div className="draft-bar">
        {availability}
        <button
          type="button"
          className="text-button"
          disabled={Object.values(slots).some(
            (slot) => slot.status === "working",
          )}
          onClick={() => {
            // Flush before the chooser reads the index, even during the autosave delay.
            if (saveDraft(draft, draftTitle(draft, pickerTaxa))) onClose();
            else setSaved({ at: draft.updatedAt, ok: false });
          }}
        >
          All drafts
        </button>
      </div>
      <div className="submission-form">
        <nav className="step-rail" aria-label="Submission steps">
          <div className="draft-meter">
            <strong>{draftTitle(draft, pickerTaxa)}</strong>
            <span>
              {completeness.required.done} of {completeness.required.total}{" "}
              required answers
            </span>
            <progress
              aria-label="Required answers"
              max={completeness.required.total}
              value={completeness.required.done}
            />
          </div>
          <ol>
            {shownSteps.map((entry) => {
              const counts = completeness.steps.find(
                (step) => step.step === entry.step,
              );
              const problems =
                draft.reviewed || entry.step === reviewStep
                  ? (blockingByStep.get(entry.step) ?? 0)
                  : 0;
              return (
                <li key={entry.step}>
                  <button
                    type="button"
                    className="step-rail-button"
                    aria-current={
                      entry.step === draft.step ? "step" : undefined
                    }
                    onClick={() => goTo(entry.step)}
                  >
                    <span className="step-rail-number">{entry.step}</span>
                    <span className="step-rail-title">{entry.title}</span>
                    <span className="step-short">
                      {correction && entry.step === 2
                        ? "Reason"
                        : correction && entry.step === 7
                          ? "Terms"
                          : shortTitles[entry.step]}
                    </span>
                    {counts && counts.required.total > 0 ? (
                      <span className="step-rail-count">
                        {counts.required.done} of {counts.required.total}{" "}
                        required
                      </span>
                    ) : null}
                    {problems > 0 ? (
                      <span className="step-rail-problems">
                        {problems === 1 ? "1 to fix" : `${problems} to fix`}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="save-state" role="status">
            {saveState === "failed"
              ? "Not saved: this browser refused to store the draft."
              : saveState === "pending"
                ? "Saving…"
                : "Saved in this browser"}
          </p>
        </nav>

        <section className="submission-step" aria-labelledby="step-heading">
          {correction ? (
            <div className="revision-banner correction-banner">
              <strong>Correction · {correction.specimen_id}</strong>
              <span>
                Only changed facts go forward for review. The original photos
                and credits stay in place.
              </span>
              {correctionBase &&
              correctionBase.base_sha256 !== correction.base_sha256 ? (
                <p role="alert">
                  This record has changed.{" "}
                  <a
                    href={`/contribute/submit#correct=${correction.specimen_id}`}
                    onClick={(event) => {
                      event.preventDefault();
                      window.location.hash =
                        "correct=" + correction.specimen_id;
                      window.location.reload();
                    }}
                  >
                    Open the latest version
                  </a>
                </p>
              ) : null}
            </div>
          ) : null}
          {draft.revising ? (
            <div className="revision-banner" role="note">
              <p>
                <strong>Changes requested for {draft.revising.id}.</strong> Make
                the requested changes, then send revision{" "}
                {draft.revising.revision} from Review.
              </p>
              {draft.revising.message ? (
                <blockquote>{draft.revising.message}</blockquote>
              ) : null}
            </div>
          ) : null}
          <header className="step-heading">
            <span className="step-progress">
              Step {draft.step} of {shownSteps.length}
            </span>
            <h2 id="step-heading" ref={headingRef} tabIndex={-1}>
              {current.title}
            </h2>
          </header>
          {draft.step === 1 ? <IdentificationStep /> : null}
          {draft.step === 2 ? (
            correction ? (
              <CorrectionStep />
            ) : (
              <PhotosStep viewExamples={viewExamples} />
            )
          ) : null}
          {draft.step === 3 ? (
            <MeasurementsStep references={references} />
          ) : null}
          {draft.step === 4 ? <BiologyStep /> : null}
          {draft.step === 5 ? <LocationStep /> : null}
          {draft.step === 6 ? <PreparationStep /> : null}
          {draft.step === 7 ? <CreditStep /> : null}
          {correction && draft.step === reviewStep ? (
            <CorrectionChanges />
          ) : null}
          {draft.step === reviewStep ? (
            <ReviewStep
              onDownload={buildPackage}
              onNext={() => onSwitch(nextDraftFrom(draft, new Date()))}
              onNew={() => onSwitch(newDraft(new Date()))}
            />
          ) : null}
          <StepFindings step={draft.step} />
          <div className="step-navigation">
            {draft.step > 1 ? (
              <button
                type="button"
                onClick={() => goTo((draft.step - 1) as FormStep)}
              >
                Back
              </button>
            ) : null}
            {draft.step < reviewStep ? (
              <button
                type="button"
                className="primary-button"
                onClick={() => goTo((draft.step + 1) as FormStep)}
              >
                {draft.step === reviewStep - 1 ? "Review" : "Next"}
              </button>
            ) : null}
          </div>
        </section>
      </div>
    </SubmissionFormContext.Provider>
  );
}

/** Findings that belong to the step but to no single field shown on it. */
function StepFindings({ step }: { step: FormStep }) {
  const { evaluation, draft } = useSubmissionForm();
  if (
    step !== 6 ||
    !(draft.reviewed || draft.touched.includes("preparation"))
  ) {
    return null;
  }
  return (
    <FindingList
      findings={evaluation.findings.filter(
        (finding) => finding.field === "preparation",
      )}
    />
  );
}
