import axe from "axe-core";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { getExhibit } from "@/data/collection";
import { getSkullReferences } from "@/data/statistics";

import { SkullStatistics } from "./SkullStatistics";

function open(slug: string, specimenId: string) {
  const exhibit = getExhibit(slug, specimenId)!;
  return render(
    <SkullStatistics taxon={exhibit.taxon} specimen={exhibit.specimen} />,
  );
}

describe("skull statistics panel", () => {
  it("shows both sexes and links every value to its source", () => {
    const { container } = open("red-fox", "SPEC-0018");
    const row = screen.getByRole("region", { name: "Condylobasal length" });
    expect(within(row).getByText("Adult males")).toBeInTheDocument();
    expect(within(row).getByText("Adult females")).toBeInTheDocument();
    for (const link of container.querySelectorAll("table a[href^='#REF-']"))
      expect(
        container.querySelector(link.getAttribute("href")!),
      ).not.toBeNull();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = open("harbour-seal", "SPEC-0014");
    const result = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations).toEqual([]);
  });

  it("explains a missing comparison", () => {
    open("gavia-sp", "SPEC-0004");
    expect(screen.getByText(/identified only to genus/)).toBeInTheDocument();
  });
});

describe("published references", () => {
  it("cites every group and keeps every value inside its own range", () => {
    const { groups, sources } = getSkullReferences();
    const ids = new Set(sources.map((source) => source.referenceId));
    for (const group of groups) {
      expect(ids).toContain(group.referenceId);
      expect(group.values).toEqual([...group.values].sort((a, b) => a - b));
    }
  });
});
