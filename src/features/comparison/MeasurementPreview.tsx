import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ComparisonDifferenceRow } from "@/domain/comparison/types";
import {
  measurementDefinitions,
  type MeasurementProfile,
} from "@/domain/content/types";
import {
  birdDefinitionNumbers,
  methodologyDefinitionNumbers,
  preferredDiagram,
} from "@/domain/methodology/links";
import type { MeasurementReference } from "@/domain/methodology/types";
import { MeasurementDiagramFigure } from "../methodology/MeasurementDiagramFigure";
import { ExhibitIcon } from "../exhibit/ExhibitIcon";

export type References = Record<"bird" | "mammal", MeasurementReference>;

export function MeasurementPreview({
  row,
  profiles,
  references,
}: {
  row: ComparisonDifferenceRow;
  profiles: MeasurementProfile[];
  references: References;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [bird, setBird] = useState(false);
  const pinned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mammalKey = profiles.includes("mammal") && row.measurementKeys.mammal;
  const birdKey = profiles.includes("bird") && row.measurementKeys.bird;
  const isBird = birdKey && (!mammalKey || bird);
  const key = (isBird ? birdKey : mammalKey) || row.primaryKey;
  const number = (
    isBird ? birdDefinitionNumbers : methodologyDefinitionNumbers
  )[key];
  const reference = isBird ? references.bird : references.mammal;
  const definition = reference.definitions.find(
    (item) => item.number === number,
  );
  const diagram = number && preferredDiagram(reference.diagrams, number);
  function close() {
    clearTimeout(timer.current);
    pinned.current = false;
    setOpen(false);
    setBird(false);
  }
  function leave() {
    clearTimeout(timer.current);
    if (!pinned.current) timer.current = setTimeout(close, 180);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    const anchor = trigger.current,
      box = panel.current;
    if (!box || !anchor || !open) return;
    function position() {
      const r = anchor!.getBoundingClientRect();
      const table = anchor!
        .closest(".comparison-table-wrap")!
        .getBoundingClientRect();
      if (
        r.bottom < Math.max(0, table.top) ||
        r.top > Math.min(window.innerHeight, table.bottom)
      ) {
        close();
        return;
      }
      const { width, height } = box!.getBoundingClientRect();
      const left =
        r.right + 8 + width <= document.documentElement.clientWidth - 10
          ? r.right + 8
          : Math.max(
              10,
              Math.min(
                r.left,
                document.documentElement.clientWidth - width - 10,
              ),
            );
      const top =
        left > r.right
          ? r.top + (r.height - height) / 2
          : r.top > height + 14
            ? r.top - height - 6
            : r.bottom + 6;
      box!.style.left = left + "px";
      box!.style.top =
        Math.max(8, Math.min(top, window.innerHeight - height - 8)) + "px";
    }
    function outside(event: Event) {
      if (
        event.target instanceof Node &&
        !box!.contains(event.target) &&
        !anchor!.contains(event.target)
      )
        close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (box!.contains(document.activeElement)) anchor!.focus();
        close();
      }
    }
    position();
    window.addEventListener("resize", position);
    document.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", position);
      document.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, bird]);
  return (
    <>
      <button
        className="method-trigger"
        type="button"
        ref={trigger}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") {
            clearTimeout(timer.current);
            timer.current = setTimeout(() => {
              if (!document.querySelector(".method-preview")) setOpen(true);
            }, 200);
          }
        }}
        onPointerLeave={leave}
        onClick={(event) => {
          if (pinned.current) {
            close();
            return;
          }
          clearTimeout(timer.current);
          pinned.current = true;
          setOpen(true);
          if (event.detail === 0)
            requestAnimationFrame(() =>
              panel.current?.querySelector("button")?.focus(),
            );
        }}
      >
        {row.label}
        <ExhibitIcon name={diagram ? "ruler" : "info"} />
      </button>
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-label={row.label}
            ref={panel}
            id={id}
            className="method-preview"
            onPointerEnter={() => clearTimeout(timer.current)}
            onPointerLeave={leave}
          >
            <header>
              <strong>
                {definition?.name ?? measurementDefinitions[key].label}
              </strong>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => {
                  trigger.current?.focus();
                  close();
                }}
              >
                ×
              </button>
            </header>
            {diagram && number && (
              <>
                <div className="method-classes">
                  {mammalKey && birdKey ? (
                    (["Mammal", "Bird"] as const).map((label) => (
                      <button
                        type="button"
                        key={label}
                        aria-pressed={(label === "Bird") === bird}
                        onClick={() => {
                          pinned.current = true;
                          setBird(label === "Bird");
                        }}
                      >
                        {label}
                      </button>
                    ))
                  ) : (
                    <span>{isBird ? "Bird" : "Mammal"}</span>
                  )}
                  <span>{diagram.title}</span>
                </div>
                <MeasurementDiagramFigure
                  diagram={diagram}
                  number={number}
                  idPrefix={id}
                  renderWidth={380}
                  renderHeight={220}
                  label={definition?.name ?? row.label}
                />
              </>
            )}
            <p>
              {definition?.description ??
                measurementDefinitions[key].description}
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
