"use client";
import { useState } from "react";
import type { getHomePageModel } from "@/data/home";
type Totals = ReturnType<typeof getHomePageModel>["counts"];

export function CollectionSummary({ counts }: { counts: Totals }) {
  const [source, setSource] = useState<keyof Totals>("all");
  const filter = source === "all" ? "" : `source=${source}`;
  const values = counts[source];
  const stats = [
    ["specimenCount", "Specimens", "/species?mode=specimens"],
    ["species", "Species", "/species"],
    ["photos", "Photographs", "/species?mode=specimens&size=large"],
    ["models", "3D models", "/3d"],
    ["classes", "Classes", null],
    ["orders", "Orders", null],
    ["families", "Families", "/species?sort=browse"],
    ["genera", "Genera", null],
  ] as const;
  return (
    <section className="home-totals" aria-label="Collection summary">
      <label className="summary-source">
        Collection totals
        <select
          value={source}
          onChange={(event) => setSource(event.target.value as keyof Totals)}
        >
          <option value="all">All specimens</option>
          <option value="curator">Curator</option>
          <option value="community">Community</option>
        </select>
      </label>
      <div className="collection-summary" aria-live="polite" aria-atomic="true">
        {stats.map(([key, label, href]) => {
          const text = (
            <>
              <strong>{values[key]}</strong>
              <span>{label}</span>
            </>
          );
          return href ? (
            <a
              key={key}
              href={
                href + (filter ? (href.includes("?") ? "&" : "?") + filter : "")
              }
            >
              {text}
            </a>
          ) : (
            <div key={key}>{text}</div>
          );
        })}
      </div>
    </section>
  );
}
