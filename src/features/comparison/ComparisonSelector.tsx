"use client";
import { ScientificNameText } from "@/components/ScientificIdentification";

import "./picker.css";
import Image from "next/image";
import { ExhibitIcon } from "../exhibit/ExhibitIcon";
import { formatMeasurement } from "@/domain/content/display";
import { normalizeSearchText } from "@/domain/search/documents";
import { type KeyboardEvent, useId, useMemo, useRef, useState } from "react";

import { comparisonSearchText } from "@/domain/comparison/scale";
import type { SkullComparisonRecord } from "@/domain/comparison/types";

export function ComparisonSelector({
  options,
  selectedId,
  adding = false,
  disabledReason,
  primaryLength,
  onSelect,
}: {
  options: SkullComparisonRecord[];
  selectedId?: string;
  adding?: boolean;
  disabledReason?: string;
  primaryLength: number;
  onSelect: (id: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [order, setOrder] = useState("default");
  const titleId = useId();
  const listboxId = useId();
  const optionPrefix = useId();
  const filteredOptions = useMemo(() => {
    const terms = normalizeSearchText(query).split(" ");
    const matches = options.filter((option) => {
      const text = normalizeSearchText(comparisonSearchText(option));
      return terms.every((term) => text.includes(term));
    });
    if (order === "default") return matches;
    const score = (option: SkullComparisonRecord) => {
      const length = option.measurements.skullLength.value!;
      return order === "closest"
        ? Math.abs(primaryLength - length)
        : order === "shortest"
          ? length
          : -length;
    };
    return matches.sort((a, b) => score(a) - score(b));
  }, [options, query, order, primaryLength]);

  function activate(index: number) {
    setActiveIndex(index);
    const option = document.getElementById(listboxId)?.children[index];
    option?.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  }

  function openDialog() {
    if (!primaryLength && order === "closest") setOrder("default");
    setQuery("");
    setActiveIndex(0);
    dialogRef.current?.showModal();
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      activate(0);
    });
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  function choose(record: SkullComparisonRecord) {
    onSelect(record.id);
    closeDialog();
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (filteredOptions.length > 0) {
        activate((activeIndex + 1) % filteredOptions.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filteredOptions.length > 0) {
        activate(
          (activeIndex - 1 + filteredOptions.length) % filteredOptions.length,
        );
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      const selection = filteredOptions[activeIndex];
      if (selection) choose(selection);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeDialog();
    }
  }

  const activeOption = filteredOptions[activeIndex];
  return (
    <>
      <button
        ref={triggerRef}
        className={adding ? "compare-add-skull" : "comparison-trigger"}
        disabled={!!disabledReason}
        title={disabledReason}
        type="button"
        aria-haspopup="dialog"
        onClick={openDialog}
      >
        <ExhibitIcon name="search" /> {adding ? "Add skull" : "Compare with…"}
        {disabledReason && (
          <span className="visually-hidden">{disabledReason}</span>
        )}
      </button>
      <dialog
        ref={dialogRef}
        className="comparison-dialog specimen-search-dialog"
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
        onClose={() => triggerRef.current?.focus()}
      >
        <div className="comparison-dialog-frame">
          <header>
            <div>
              <h2 id={titleId}>{adding ? "Add a skull" : "Compare with…"}</h2>
            </div>
            <button type="button" onClick={closeDialog}>
              Close <span aria-hidden="true">×</span>
            </button>
          </header>
          <div className="comparison-search">
            <label htmlFor={`${listboxId}-search`}>Search skulls</label>
            <input
              ref={inputRef}
              id={`${listboxId}-search`}
              role="combobox"
              type="search"
              value={query}
              placeholder="Name, alias or specimen ID"
              autoComplete="off"
              aria-autocomplete="list"
              aria-controls={listboxId}
              aria-expanded="true"
              aria-activedescendant={
                activeOption
                  ? `${optionPrefix}-${activeOption.id.replace(":", "-")}`
                  : undefined
              }
              onChange={(event) => {
                setQuery(event.currentTarget.value);
                activate(0);
              }}
              onKeyDown={handleInputKeyDown}
            />
            <label htmlFor={listboxId + "-order"}>Sort by</label>
            <select
              id={listboxId + "-order"}
              value={order}
              onChange={(event) => {
                setOrder(event.target.value);
                activate(0);
              }}
            >
              <option value="default">Default order</option>
              <option disabled={!primaryLength} value="closest">
                Closest length
              </option>
              <option value="longest">Longest first</option>
              <option value="shortest">Shortest first</option>
            </select>
          </div>
          <div
            className="comparison-options"
            id={listboxId}
            role="listbox"
            aria-label="Eligible comparison skulls"
          >
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option, index) => (
                <button
                  key={option.id}
                  id={`${optionPrefix}-${option.id.replace(":", "-")}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  className={index === activeIndex ? "is-active" : undefined}
                  aria-selected={option.id === selectedId}
                  onPointerMove={() => setActiveIndex(index)}
                  onClick={() => choose(option)}
                >
                  <Image
                    src={option.image.publicPath}
                    width={option.image.width}
                    height={option.image.height}
                    alt=""
                    sizes="84px"
                  />
                  <span>
                    <strong>
                      {option.label}
                      {option.isDefault && option.kind === "reference"
                        ? " — default"
                        : ""}
                    </strong>
                    {option.scientificParts ? (
                      <span className="compact-scientific">
                        <ScientificNameText parts={option.scientificParts} />
                      </span>
                    ) : (
                      <small>Approximate adult reference</small>
                    )}
                  </span>
                  <span className="option-size">
                    {formatMeasurement(option.measurements.skullLength)}
                    {option.specimenId && <b>{option.specimenId}</b>}
                  </span>
                </button>
              ))
            ) : (
              <p role="status">No calibrated skulls match this search.</p>
            )}
          </div>
          <p className="comparison-eligibility-note">
            {adding
              ? "Showing available skulls. Closest length uses the first skull in the field."
              : "Only published specimens with a lateral image and maximum skull length are eligible."}
          </p>
        </div>
      </dialog>
    </>
  );
}
