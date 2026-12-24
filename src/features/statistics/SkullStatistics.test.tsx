import axe from "axe-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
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
  it("shows both sexes with their numbers and links every value to its source", () => {
    const { container } = open("red-fox", "SPEC-0018");
    const row = screen.getByRole("region", { name: "Condylobasal length" });
    expect(within(row).getByText("Adult males")).toBeInTheDocument();
    expect(within(row).getByText("Adult females")).toBeInTheDocument();
    expect(row).toHaveTextContent(/Average \d+, typical range \d+ to \d+ mm/);
    expect(row).toHaveTextContent(/Larger than ≈\d+%/);
    for (const link of container.querySelectorAll("table a[href^='#REF-']"))
      expect(
        container.querySelector(link.getAttribute("href")!),
      ).not.toBeNull();
  });

  it("filters, groups and sorts the reference table", () => {
    const { container } = open("red-fox", "SPEC-0018");
    fireEvent.click(screen.getByText("All reference values and sources"));
    const cells = (column: string) =>
      [...container.querySelectorAll(`td[data-column="${column}"]`)].map(
        (cell) => cell.textContent,
      );
    const groups = () =>
      [...container.querySelectorAll(".reference-group")].map(
        (row) => row.textContent,
      );
    const all = cells("sex").length;

    fireEvent.change(screen.getByLabelText("Sex"), {
      target: { value: "female" },
    });
    expect(new Set(cells("sex"))).toEqual(new Set(["Female"]));
    expect(cells("sex").length).toBeLessThan(all);
    fireEvent.change(screen.getByLabelText("Measurement"), {
      target: { value: "Condylobasal length" },
    });
    expect(groups()).toHaveLength(1);

    fireEvent.change(screen.getByLabelText("Group by"), {
      target: { value: "region" },
    });
    expect(groups()).toContain("Southern Sweden");

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(cells("sex")).toHaveLength(all);

    fireEvent.change(screen.getByLabelText("Group by"), {
      target: { value: "measurement" },
    });
    const average = screen.getByRole("button", { name: "Average" });
    fireEvent.click(average);
    expect(average.closest("th")).toHaveAttribute("aria-sort", "ascending");
    const first = container.querySelector("tbody")!;
    const means = [...first.querySelectorAll('[data-column="mean"]')].map(
      (cell) => Number.parseFloat(cell.textContent),
    );
    expect(means).toEqual([...means].sort((a, b) => a - b));
  });

  it("shows a mark's numbers at once and hides them with Escape", () => {
    const { container } = open("red-fox", "SPEC-0018");
    const mark = container.querySelector(".lane-track[data-tip]")!;
    // jsdom has no pointerType, which touch and mouse are told apart by.
    const move = new MouseEvent("pointermove", { bubbles: true });
    Object.defineProperty(move, "pointerType", { value: "mouse" });
    fireEvent(mark, move);
    const bubble = container.querySelector(".chart-tip")!;
    expect(bubble).toHaveTextContent("Typical range");
    expect(bubble).toHaveTextContent("Southern Sweden");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(container.querySelector(".chart-tip")).toBeNull();
  });

  it("hides a region from the legend or its oval and keeps the rest in place", () => {
    const { container } = open("red-fox", "SPEC-0018");
    const legend = screen.getByRole("list", { name: "Show or hide regions" });
    const entry = (name: RegExp) =>
      within(legend).getByRole("button", { name });
    const ovals = () => [...container.querySelectorAll(".scatter-oval")];
    const nearest = () =>
      container.querySelector(".scatter-oval.is-nearest.is-male")!;
    const all = ovals().length;
    const place = nearest().getAttribute("cx");
    expect(entry(/Southern Sweden/)).toHaveTextContent("nearest");

    fireEvent.click(entry(/Czech Republic/));
    expect(entry(/Czech Republic/)).toHaveAttribute("aria-pressed", "false");
    expect(ovals()).toHaveLength(all - 2);
    expect(nearest().getAttribute("cx")).toBe(place);

    fireEvent.click(nearest());
    expect(entry(/Southern Sweden/)).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelector(".scatter-oval.is-nearest")).toBeNull();
    fireEvent.click(entry(/Southern Sweden/));
    fireEvent.click(entry(/Czech Republic/));
    expect(ovals()).toHaveLength(all);
  });

  it("offers no region legend when there is nothing to switch between", () => {
    open("domestic-cat", "SPEC-0003");
    expect(
      screen.queryByRole("list", { name: "Show or hide regions" }),
    ).toBeNull();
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
