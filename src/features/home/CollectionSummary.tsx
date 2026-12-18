"use client";
import { useState } from "react";
import type { sourceCounts } from "@/data/home";
type Source = "all" | "curator" | "community";
export function CollectionSummary({
  counts,
}: {
  counts: Record<Source, ReturnType<typeof sourceCounts>>;
}) {
  const [source, setSource] = useState<Source>("all");
  const catalog = counts[source];
  return (
    <>
      <div className="summary-source">
        <label>
          Collection totals{" "}
          <select
            value={source}
            onChange={(event) => setSource(event.target.value as Source)}
          >
            <option value="all">All specimens</option>
            <option value="curator">Curator</option>
            <option value="community">Community</option>
          </select>
        </label>
      </div>
      <section
        aria-live="polite"
        aria-atomic="true"
        className="collection-summary"
        aria-label="Collection summary"
      >
        <div>
          <strong>{catalog.species}</strong>
          <span>Published species</span>
        </div>
        <div>
          <strong>{catalog.specimenCount}</strong>
          <span>
            Physical {catalog.specimenCount === 1 ? "specimen" : "specimens"}
          </span>
        </div>
        <div>
          <strong>{catalog.classes}</strong>
          <span>Represented classes</span>
        </div>
        <div>
          <strong>{catalog.orders}</strong>
          <span>Represented orders</span>
        </div>
        <div>
          <strong>{catalog.families}</strong>
          <span>Represented families</span>
        </div>
        <div>
          <strong>{catalog.genera}</strong>
          <span>Represented genera</span>
        </div>
      </section>
    </>
  );
}
