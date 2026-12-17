"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { photoExamples } from "@/domain/submissions/photoViews";
import type { CanonicalView } from "@/domain/content/types";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";

export function PhotoPair({
  view,
  instruction,
  good,
  bad,
  children,
}: {
  view: CanonicalView;
  instruction: string;
  good: string;
  bad: string;
  children: ReactNode;
}) {
  const [split, setSplit] = useState(false);
  const [position, setPosition] = useState(50);
  return (
    <>
      <div className="angle-instruction">
        <p>{instruction}</p>
        <button
          type="button"
          aria-pressed={split}
          onClick={() => setSplit(!split)}
        >
          <ExhibitIcon name="split" />
          Swipe comparison
        </button>
      </div>
      {split ? (
        <figure className="swipe-figure">
          <div className="swipe-stage">
            <Image
              src={photoExamples[view].retake}
              alt={bad}
              width={762}
              height={508}
              unoptimized
            />
            <Image
              src={photoExamples[view].good}
              alt={good}
              width={762}
              height={508}
              unoptimized
              style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
            />
            <span aria-hidden="true" style={{ left: position + "%" }}>
              ↔
            </span>
            <input
              type="range"
              min="0"
              max="100"
              value={position}
              onChange={(event) => setPosition(event.target.valueAsNumber)}
              aria-label="Reveal the clearer example"
              aria-valuetext={
                position + "% keep, " + (100 - position) + "% retake"
              }
            />
          </div>
          <figcaption>
            <span className="keep">
              <strong>✓ Keep</strong> {good}
            </span>
            <span className="retake">
              <strong>✕ Retake</strong> {bad}
            </span>
          </figcaption>
        </figure>
      ) : (
        <div className="guide-pair">{children}</div>
      )}
    </>
  );
}
