"use client";

import Image from "next/image";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import type { TaxonChoice } from "@/domain/submissions/schema";
import {
  inaturalistAutocompleteUrl,
  mapInaturalistAutocomplete,
} from "@/domain/taxonomy/inaturalist";
import type {
  InaturalistCandidate,
  PickerRank,
} from "@/domain/taxonomy/inaturalist";

import { useSubmissionForm } from "./formContext";
import type { PickerTaxon } from "./formContext";
import { ChoiceCards } from "./FormControls";
import {
  broaderNames,
  fetchJson,
  LookupError,
  resolveWithGbif,
} from "./taxonResolution";
import type { NameToResolve } from "./taxonResolution";

/**
 * "What animal is it?" (submission plan section 4.3, step 1). One search box
 * finds taxa already in the collection instantly and offline, then mammals
 * and birds from iNaturalist after a pause in typing. A chosen name is
 * confirmed with GBIF, the taxonomic authority, before it is used.
 */

const searchDelayMs = 400;
const minimumRemoteQuery = 3;

/**
 * The lateral photograph of a collection taxon's default specimen, cropped
 * to the skull's bounding box so it fills the square instead of floating in
 * the photo's margin. The skull is a cut-out, so it sits whole on the dark
 * well rather than being cropped like an iNaturalist photo of the animal.
 */
function SkullThumbnail({
  thumbnail,
  size,
}: {
  thumbnail: PickerTaxon["thumbnail"];
  size: number;
}) {
  if (!thumbnail) {
    return <span className="taxon-result-photo" aria-hidden="true" />;
  }
  const { subject } = thumbnail;
  const scale = Math.min(
    (size * 0.88) / subject.width,
    (size * 0.88) / subject.height,
  );
  const width = thumbnail.width * scale;
  const height = thumbnail.height * scale;
  return (
    <span
      className="taxon-result-photo taxon-result-skull"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Image
        src={thumbnail.src}
        alt=""
        width={thumbnail.width}
        height={thumbnail.height}
        sizes={`${Math.ceil(width)}px`}
        quality={70}
        style={{
          left: (size - subject.width * scale) / 2 - subject.x * scale,
          top: (size - subject.height * scale) / 2 - subject.y * scale,
          width,
          height,
        }}
      />
    </span>
  );
}

const rankLabels: Record<PickerRank, string> = {
  subspecies: "Subspecies",
  species: "Species",
  genus: "Genus",
  family: "Family",
};

export function normalizeName(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .replace(/\s+/g, " ")
    .trim();
}

/** Collection taxa ranked by how well a name matches: exact, word start, anywhere. */
export function searchCollectionTaxa(
  taxa: readonly PickerTaxon[],
  query: string,
): PickerTaxon[] {
  const needle = normalizeName(query);
  if (needle.length === 0) return [];
  const scored = taxa.flatMap((taxon) => {
    if (!taxon.published) return [];
    const names = [
      taxon.scientificName,
      taxon.englishName,
      taxon.danishName,
      ...taxon.aliases,
    ]
      .filter((name): name is string => Boolean(name))
      .map(normalizeName);
    let best = Infinity;
    for (const name of names) {
      if (name === needle) best = Math.min(best, 0);
      else if (name.startsWith(needle)) best = Math.min(best, 1);
      else if (name.split(/[\s-]/).some((word) => word.startsWith(needle))) {
        best = Math.min(best, 2);
      } else if (needle.length >= 3 && name.includes(needle)) {
        best = Math.min(best, 3);
      }
    }
    return Number.isFinite(best) ? [{ taxon, score: best }] : [];
  });
  return scored
    .sort(
      (left, right) =>
        left.score - right.score ||
        left.taxon.scientificName.localeCompare(right.taxon.scientificName),
    )
    .slice(0, 8)
    .map((entry) => entry.taxon);
}

export function ScientificName({
  name,
  rank,
}: {
  name: string;
  rank: string | null;
}) {
  return rank === "family" ? (
    <span className="taxon-scientific">{name}</span>
  ) : (
    <i className="taxon-scientific">{name}</i>
  );
}

type RemoteState = { query: string } & (
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; results: InaturalistCandidate[] }
  | { status: "error"; message: string }
);

export function TaxonPicker() {
  const { draft, updateAnswers, touch, pickerTaxa, today, identification } =
    useSubmissionForm();
  const id = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [remoteState, setRemote] = useState<RemoteState>({
    query: "",
    status: "idle",
  });
  const [resolving, setResolving] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  // After a choice the result list disappears; focus follows to the card.
  const [focusChosen, setFocusChosen] = useState(false);
  const chosen = draft.answers.identification?.taxon;

  const local = useMemo(
    () => searchCollectionTaxa(pickerTaxa, query),
    [pickerTaxa, query],
  );

  const trimmedQuery = query.trim();
  useEffect(() => {
    if (trimmedQuery.length < minimumRemoteQuery) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setRemote({ query: trimmedQuery, status: "loading" });
      try {
        const json = await fetchJson(
          inaturalistAutocompleteUrl(trimmedQuery),
          controller.signal,
        );
        setRemote({
          query: trimmedQuery,
          status: "done",
          results: mapInaturalistAutocomplete(json),
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        setRemote({
          query: trimmedQuery,
          status: "error",
          message:
            error instanceof LookupError
              ? error.message
              : "Names outside the collection could not be searched. Check your connection; taxa already in the collection still work.",
        });
      }
    }, searchDelayMs);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery]);
  // Results of an earlier query are not shown for the current one.
  const remote: RemoteState =
    remoteState.query === trimmedQuery &&
    trimmedQuery.length >= minimumRemoteQuery
      ? remoteState
      : { query: trimmedQuery, status: "idle" };

  const choose = (taxon: TaxonChoice) => {
    updateAnswers((answers) => ({
      ...answers,
      identification: { ...answers.identification, taxon },
    }));
    touch("identification.taxon");
    setProblem(null);
    setManual(false);
    setQuery("");
    setFocusChosen(true);
  };

  const resolve = async (name: NameToResolve, key: string) => {
    const existing = pickerTaxa.find(
      (taxon) =>
        taxon.published &&
        taxon.scientificName === name.scientificName &&
        taxon.rank === name.rank,
    );
    if (existing) {
      choose({ kind: "collection", taxon_id: existing.taxonId });
      return;
    }
    setResolving(key);
    setProblem(null);
    try {
      choose(await resolveWithGbif(name, today));
    } catch (error) {
      setProblem(
        error instanceof LookupError
          ? error.message
          : "GBIF could not be reached. Check your connection and try again.",
      );
    } finally {
      setResolving(null);
    }
  };

  const remoteResults =
    remote.status === "done"
      ? remote.results.filter(
          (candidate) =>
            !local.some(
              (taxon) =>
                taxon.scientificName === candidate.scientificName &&
                taxon.rank === candidate.rank,
            ),
        )
      : [];
  const resultCount = local.length + remoteResults.length;

  if (chosen && !manual) {
    return (
      <ChosenTaxon
        onChange={() => {
          updateAnswers((answers) => ({
            ...answers,
            identification: { ...answers.identification, taxon: undefined },
          }));
          window.requestAnimationFrame(() => searchRef.current?.focus());
        }}
        onBroaden={(name) => resolve(name, `broaden:${name.scientificName}`)}
        focusOnMount={focusChosen}
        resolving={resolving}
        problem={problem}
        identificationKnown={identification !== null}
      />
    );
  }

  return (
    <div className="taxon-picker">
      <label className="visually-hidden" htmlFor={`${id}-search`}>
        Search by common, scientific or Danish name
      </label>
      <input
        ref={searchRef}
        id={`${id}-search`}
        type="search"
        className="taxon-search"
        placeholder="For example red fox, Vulpes vulpes or ræv"
        autoComplete="off"
        spellCheck={false}
        value={query}
        aria-describedby={`${id}-status`}
        onChange={(event) => setQuery(event.target.value)}
        onBlur={() => touch("identification.taxon")}
      />
      <p className="visually-hidden" id={`${id}-status`} aria-live="polite">
        {query.trim().length === 0
          ? ""
          : remote.status === "loading"
            ? `${resultCount} names found so far; searching more.`
            : `${resultCount} names found.`}
      </p>
      {problem ? (
        <p className="taxon-problem" role="alert">
          {problem}
        </p>
      ) : null}

      {local.length > 0 ? (
        <section className="taxon-group" aria-labelledby={`${id}-local`}>
          <h3 id={`${id}-local`}>In the collection</h3>
          <ul>
            {local.map((taxon) => (
              <li key={taxon.taxonId}>
                <button
                  type="button"
                  className="taxon-result"
                  onClick={() =>
                    choose({ kind: "collection", taxon_id: taxon.taxonId })
                  }
                >
                  <SkullThumbnail thumbnail={taxon.thumbnail} size={48} />
                  <span className="taxon-result-text">
                    <span className="taxon-result-name">
                      {taxon.englishName ?? taxon.scientificName}
                      {taxon.danishName ? (
                        <span lang="da"> · {taxon.danishName}</span>
                      ) : null}
                    </span>
                    <span className="taxon-result-detail">
                      <ScientificName
                        name={taxon.scientificName}
                        rank={taxon.rank}
                      />{" "}
                      · {rankLabels[taxon.rank as PickerRank] ?? taxon.rank} ·{" "}
                      {taxon.specimenCount === 1
                        ? "1 specimen"
                        : `${taxon.specimenCount} specimens`}
                      , more are welcome
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {query.trim().length >= minimumRemoteQuery ? (
        <section className="taxon-group" aria-labelledby={`${id}-remote`}>
          <h3 id={`${id}-remote`}>Other mammals and birds</h3>
          {remote.status === "loading" ? (
            <p className="taxon-note">Searching iNaturalist…</p>
          ) : remote.status === "error" ? (
            <p className="taxon-note">{remote.message}</p>
          ) : remote.status === "done" && remoteResults.length === 0 ? (
            <p className="taxon-note">No other matches.</p>
          ) : null}
          {remoteResults.length > 0 ? (
            <ul>
              {remoteResults.map((candidate) => {
                const key = `inat:${candidate.inaturalistId}`;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      className="taxon-result"
                      disabled={resolving !== null}
                      aria-busy={resolving === key || undefined}
                      onClick={() =>
                        resolve(
                          {
                            scientificName: candidate.scientificName,
                            rank: candidate.rank,
                            className: candidate.className,
                            englishName: candidate.englishName,
                            danishName: candidate.danishName,
                          },
                          key,
                        )
                      }
                    >
                      {candidate.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element -- remote thumbnails, not site media
                        <img
                          className="taxon-result-photo"
                          src={candidate.photo.url}
                          alt=""
                          width={48}
                          height={48}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          title={candidate.photo.attribution}
                        />
                      ) : (
                        <span
                          className="taxon-result-photo"
                          aria-hidden="true"
                        />
                      )}
                      <span className="taxon-result-text">
                        <span className="taxon-result-name">
                          {candidate.englishName ?? candidate.scientificName}
                          {candidate.danishName ? (
                            <span lang="da"> · {candidate.danishName}</span>
                          ) : null}
                        </span>
                        <span className="taxon-result-detail">
                          <ScientificName
                            name={candidate.scientificName}
                            rank={candidate.rank}
                          />{" "}
                          · {rankLabels[candidate.rank]} ·{" "}
                          {candidate.className === "Aves" ? "Bird" : "Mammal"} ·
                          New to the collection
                          {resolving === key ? " · checking with GBIF…" : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <p className="taxon-attribution">
            Names and photos from{" "}
            <a
              href="https://www.inaturalist.org/"
              target="_blank"
              rel="noreferrer"
            >
              iNaturalist
            </a>
            ; photos by their credited authors under Creative Commons licences.
            The choice is confirmed with{" "}
            <a href="https://www.gbif.org/" target="_blank" rel="noreferrer">
              GBIF
            </a>
            .
          </p>
        </section>
      ) : null}

      {manual ? (
        <ManualTaxon onSave={choose} onCancel={() => setManual(false)} />
      ) : (
        <button
          type="button"
          className="text-button"
          onClick={() => setManual(true)}
        >
          I can&apos;t find it
        </button>
      )}
    </div>
  );
}

function ChosenTaxon({
  onChange,
  onBroaden,
  resolving,
  problem,
  identificationKnown,
  focusOnMount,
}: {
  onChange: () => void;
  onBroaden: (name: NameToResolve) => void;
  resolving: string | null;
  problem: string | null;
  identificationKnown: boolean;
  focusOnMount: boolean;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const chosenKey = JSON.stringify(
    useSubmissionForm().draft.answers.identification?.taxon ?? null,
  );
  useEffect(() => {
    if (focusOnMount) cardRef.current?.focus();
  }, [focusOnMount, chosenKey]);
  const { draft, identification, pickerTaxa } = useSubmissionForm();
  const choice = draft.answers.identification!.taxon!;
  const broader: NameToResolve[] =
    choice.kind === "gbif"
      ? broaderNames(choice)
      : choice.kind === "collection" && identification
        ? collectionBroaderNames(identification)
        : [];
  const existing = identification?.existing ?? null;
  const picker = existing
    ? pickerTaxa.find((taxon) => taxon.taxonId === existing.taxonId)
    : null;
  const englishName =
    choice.kind === "gbif"
      ? (choice.english_name ?? null)
      : (existing?.englishName ?? null);
  const danishName =
    choice.kind === "gbif"
      ? (choice.danish_name ?? null)
      : (picker?.danishName ?? null);

  return (
    <div
      className="taxon-chosen"
      ref={cardRef}
      tabIndex={-1}
      aria-label="Chosen animal"
      role="group"
    >
      <div className="taxon-chosen-header">
        {picker?.thumbnail ? (
          <SkullThumbnail thumbnail={picker.thumbnail} size={72} />
        ) : null}
        <div className="taxon-chosen-name">
          <p className="taxon-chosen-title">
            {englishName ?? (
              <ScientificName
                name={identification?.scientificName ?? ""}
                rank={identification?.rank ?? null}
              />
            )}
            {danishName ? <span lang="da"> · {danishName}</span> : null}
          </p>
          {identificationKnown ? (
            <p className="taxon-chosen-detail">
              <ScientificName
                name={identification!.scientificName}
                rank={identification!.rank}
              />
              {identification!.rank
                ? ` · ${rankLabels[identification!.rank as PickerRank] ?? identification!.rank}`
                : ""}
              {identification!.className
                ? ` · ${identification!.className === "Aves" ? "Bird" : identification!.className === "Mammalia" ? "Mammal" : identification!.className}`
                : ""}
              {identification!.familyName && identification!.rank !== "family"
                ? ` · ${identification!.familyName}`
                : ""}
            </p>
          ) : null}
          <p className="taxon-chosen-status">
            {choice.kind === "unmatched"
              ? "Not found in the name services: the curator will check it."
              : existing
                ? `In the collection · ${existing.specimenCount === 1 ? "1 specimen" : `${existing.specimenCount} specimens`} · more are welcome`
                : "New to the collection"}
          </p>
        </div>
        <button
          type="button"
          className="taxon-chosen-change"
          onClick={onChange}
        >
          Change<span className="visually-hidden"> the animal</span>
        </button>
      </div>
      {broader.length > 0 || problem ? (
        <div className="taxon-chosen-actions">
          {broader.length > 0 ? (
            <div className="taxon-broaden">
              <p>
                Not sure of the{" "}
                {identification?.rank === "genus" ? "genus" : "species"}?
              </p>
              {broader.map((name) => (
                <button
                  key={name.scientificName}
                  type="button"
                  disabled={resolving !== null}
                  aria-busy={
                    resolving === `broaden:${name.scientificName}` || undefined
                  }
                  onClick={() => onBroaden(name)}
                >
                  Use the {name.rank}{" "}
                  <ScientificName name={name.scientificName} rank={name.rank} />
                </button>
              ))}
            </div>
          ) : null}
          {problem ? (
            <p className="taxon-problem" role="alert">
              {problem}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function collectionBroaderNames(
  identification: NonNullable<
    ReturnType<typeof useSubmissionForm>["identification"]
  >,
): NameToResolve[] {
  const className = identification.className === "Aves" ? "Aves" : "Mammalia";
  const names: NameToResolve[] = [];
  if (
    (identification.rank === "species" ||
      identification.rank === "subspecies") &&
    identification.genusName
  ) {
    names.push({
      scientificName: identification.genusName,
      rank: "genus",
      className,
    });
  }
  if (identification.rank !== "family" && identification.familyName) {
    names.push({
      scientificName: identification.familyName,
      rank: "family",
      className,
    });
  }
  return names;
}

function ManualTaxon({
  onSave,
  onCancel,
}: {
  onSave: (choice: TaxonChoice) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [scientificName, setScientificName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [className, setClassName] = useState<"Mammalia" | "Aves" | undefined>();
  const ready =
    scientificName.trim().length > 1 &&
    familyName.trim().length > 1 &&
    className !== undefined;
  return (
    <fieldset className="taxon-manual">
      <legend>I can&apos;t find it</legend>
      <p className="form-field-hint">
        Type the scientific name and its family. The curator looks it up before
        anything is published.
      </p>
      <label htmlFor={`${id}-scientific`}>Scientific name</label>
      <input
        id={`${id}-scientific`}
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={scientificName}
        onChange={(event) => setScientificName(event.target.value)}
      />
      <label htmlFor={`${id}-family`}>Family</label>
      <input
        id={`${id}-family`}
        type="text"
        autoComplete="off"
        spellCheck={false}
        placeholder="For example Mustelidae"
        value={familyName}
        onChange={(event) => setFamilyName(event.target.value)}
      />
      <p className="form-field-hint" id={`${id}-class-label`}>
        Mammal or bird?
      </p>
      <ChoiceCards
        name="manual-class"
        compact
        choices={[
          { value: "Mammalia", label: "Mammal" },
          { value: "Aves", label: "Bird" },
        ]}
        value={className}
        onChange={setClassName}
        describedBy={`${id}-class-label`}
      />
      <div className="form-actions">
        <button
          type="button"
          disabled={!ready}
          onClick={() =>
            onSave({
              kind: "unmatched",
              scientific_name: scientificName.trim(),
              family_name: familyName.trim(),
              class_name: className!,
            })
          }
        >
          Use this name
        </button>
        <button type="button" className="text-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </fieldset>
  );
}
