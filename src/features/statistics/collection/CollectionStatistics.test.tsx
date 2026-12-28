import axe from "axe-core";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import StatisticsPage from "@/app/statistics/page";
import { getCollectionStatistics } from "@/data/collectionStatistics";
import { measureIds } from "@/domain/statistics/collection";

import {
  defaultStatisticsState,
  isShown,
  parseStatisticsState,
  serializeStatisticsState,
  sortSkulls,
  statisticsViews,
  viewSorts,
  withView,
  type StatisticsView,
} from "./collectionState";
import { arrange } from "./stageLayout";

const data = getCollectionStatistics();
const compared = data.skulls.filter((skull) => !skull.uncompared);
const trends = Object.fromEntries(
  data.classes.map(({ slug, trend }) => [slug, trend]),
);

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  window.history.replaceState(null, "", "/statistics");
});
afterEach(() => vi.unstubAllGlobals());

async function open(search = "") {
  window.history.replaceState(null, "", `/statistics${search}`);
  const view = render(<StatisticsPage />);
  // The page reads its address after the first paint.
  await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
  const rows = () =>
    [...view.container.querySelectorAll("tbody tr[data-skull]")].map((row) =>
      row.getAttribute("data-skull")!,
    );
  const onStage = () =>
    [
      ...view.container.querySelectorAll(".skull-stage li:not([data-hidden])"),
    ].map((item) => item.getAttribute("data-skull")!);
  // Searching by role is slow on a page this large; axe checks the names.
  const press = (name: string, within: Element = view.container) =>
    fireEvent.click(
      [...within.querySelectorAll("button")].find((button) =>
        (button.getAttribute("aria-label") ?? button.textContent)!.includes(
          name,
        ),
      )!,
    );
  return { ...view, rows, onStage, press };
}

describe("collection statistics data", () => {
  it("accounts for every photographed skull, compared or with a reason", () => {
    for (const skull of data.skulls)
      expect(Object.keys(skull.standings).length > 0).toBe(!skull.uncompared);
    expect(data.skulls.find(({ id }) => id === "SPEC-0004")!.uncompared).toBe(
      "identified_above_species",
    );
    expect(data.skulls.find(({ id }) => id === "SPEC-0002")!.uncompared).toBe(
      "few_references",
    );
  });

  it("agrees with the specimen page about the large harbour seal", () => {
    const seal = data.skulls.find(({ id }) => id === "SPEC-0014")!;
    expect(seal.standings.length!.positions.own.rank).toBe("all 113");
    expect(seal.photos.lateral.millimetres!.width).toBeCloseTo(seal.length!, 0);
  });
});

describe("collection statistics state", () => {
  it("survives a round trip through the address", () => {
    const state = {
      ...withView(defaultStatisticsState, "weight"),
      sort: "trend" as const,
      reversed: true,
      against: "female" as const,
      measure: "mandible" as const,
      classSlug: "birds",
      sex: ["male"],
      query: "seal",
      skull: "SPEC-0012",
    };
    expect(parseStatisticsState(serializeStatisticsState(state))).toEqual(
      state,
    );
    expect(serializeStatisticsState(defaultStatisticsState)).toBe("");
  });

  it("ignores values it does not know", () => {
    expect(
      parseStatisticsState(
        "show=nothing&measure=tail&against=x&order=mass&skull=<b>",
      ),
    ).toEqual(defaultStatisticsState);
  });

  it("draws a skull at true size only where its length is recorded", () => {
    const [skull] = data.skulls.filter(
      ({ photos }) => photos.lateral.millimetres,
    );
    const size = { view: "size", measure: "length" } as const;
    expect(isShown(skull!, size)).toBe(true);
    expect(isShown({ ...skull!, length: null }, size)).toBe(false);
  });

  it("puts young skulls after adults when sorting by how unusual they are", () => {
    const sorted = sortSkulls(compared, defaultStatisticsState, trends);
    const young = sorted.map(
      ({ standings }) => standings.length?.againstAdults ?? false,
    );
    expect(young).toEqual([...young].sort((a, b) => Number(a) - Number(b)));
    expect(sorted[0]!.id).toBe("SPEC-0014");
  });

  it("keeps skulls without a value last in both directions", () => {
    for (const sort of new Set(Object.values(viewSorts).flat()))
      for (const reversed of [false, true]) {
        const sorted = sortSkulls(
          data.skulls,
          { sort, reversed, measure: "cranium", against: "own" },
          trends,
        );
        expect(sorted).toHaveLength(data.skulls.length);
        if (sort === "mass") {
          const known = sorted.map(({ mass }) => mass !== null);
          expect(known.lastIndexOf(true)).toBe(
            known.filter(Boolean).length - 1,
          );
        }
      }
  });
});

describe("collection statistics pictures", () => {
  const sizes = { desktop: [1280, 660], tablet: [740, 560], phone: [320, 480] };
  it.each(
    statisticsViews.flatMap((view) =>
      Object.entries(sizes).map(([device, size]) => [view, device, size]),
    ) as [StatisticsView, string, [number, number]][],
  )("places every skull of “%s” inside a %s stage", (view, _, size) => {
    const [width, height] = size;
    const shown = data.skulls.filter((skull) =>
      isShown(skull, { view, measure: "length" }),
    );
    const { boxes, lines, pixelsPerMillimetre } = arrange(
      view,
      shown,
      { width, height },
      { measure: "length", against: "own", trends, all: data.skulls },
    );
    expect(Object.keys(boxes)).toHaveLength(shown.length);
    for (const box of Object.values(boxes)) {
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      // At true scale a mole is tiny beside a seal.
      expect(Math.max(box.width, box.height)).toBeGreaterThan(
        view === "size" ? 12 : 30,
      );
    }
    expect(lines).toHaveLength(view === "weight" ? 2 : 0);
    if (view === "size")
      expect(boxes["SPEC-0014"]!.width).toBeCloseTo(
        230 * pixelsPerMillimetre!,
        0,
      );
  });
});

describe("collection statistics page", () => {
  it("moves the same skulls to another picture and changes the table", async () => {
    const { onStage, press, rows } = await open();
    expect(rows()).toHaveLength(compared.length);
    expect(onStage()).toHaveLength(compared.length);
    press("True size");
    expect(onStage()).toHaveLength(data.skulls.length);
    expect(rows()).toHaveLength(data.skulls.length);
    expect(window.location.search).toBe("?show=size");
  });

  it("filters the picture and the table together and explains gaps", async () => {
    const { onStage, press, rows } = await open();
    expect(screen.getByText("Too few reference skulls")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Find a skull by name or ID"), {
      target: { value: "seal" },
    });
    const seals = data.skulls.filter(({ name }) => name === "Harbour seal");
    expect(rows().toSorted()).toEqual(seals.map(({ id }) => id).toSorted());
    expect(onStage().toSorted()).toEqual(rows().toSorted());
    fireEvent.change(screen.getByLabelText("Find a skull by name or ID"), {
      target: { value: "no such skull" },
    });
    expect(rows()).toEqual([]);
    press("Show all skulls");
    expect(rows()).toHaveLength(compared.length);
  });

  it("chooses a measurement from the picture or the table", async () => {
    const { container, onStage, press } = await open("?measure=mandible");
    const column = () =>
      container.querySelector("thead [data-active]")!.textContent;
    expect(column()).toBe("Mandible length");
    const table = container.querySelector<HTMLElement>("table")!;
    press("Skull width", table);
    expect(column()).toBe("Skull width");
    expect(onStage()).toHaveLength(
      compared.filter(({ standings }) => standings.width).length,
    );
    expect(window.location.search).toBe("?measure=width");
  });

  it("draws both sexes for every skull whose source separates them", async () => {
    const { container, press } = await open();
    const cell = (id: string) =>
      container.querySelector<HTMLElement>(
        `tr[data-skull="${id}"] [data-column="length"]`,
      )!;
    const bars = (id: string) =>
      [...cell(id).querySelectorAll(".cell-range")].map((bar) =>
        bar.className.replace("cell-range is-", ""),
      );
    expect(bars("SPEC-0018")).toEqual(["male", "female"]);
    expect(bars("SPEC-0012")).toEqual(["male", "female"]);
    expect(bars("SPEC-0003")).toEqual(["mixed"]);
    // Age steps of a young skull do not multiply the bars.
    expect(bars("SPEC-0013")).toEqual(["male", "female", "mixed"]);
    expect(cell("SPEC-0018")).toHaveTextContent("compared with males");
    expect(cell("SPEC-0012")).toHaveTextContent("compared with both sexes");
    press("Compare with females");
    expect(bars("SPEC-0018")).toEqual(["male", "female"]);
    expect(cell("SPEC-0018")).toHaveTextContent("compared with females");
  });

  it("names both axes and compares weight within a class", async () => {
    const { container } = await open("?show=weight");
    const axes = [...container.querySelectorAll(".stage-axis")].map(
      ({ textContent }) => textContent,
    );
    expect(axes).toEqual(["Skull length (mm)", "Skull weight (g)"]);
    const razorbill = container.querySelector(
      'tr[data-skull="SPEC-0002"] [data-column="trend"]',
    );
    expect(razorbill).toHaveTextContent(
      /% (heavier|lighter)birds usually [\d.]+ g/,
    );
    expect(
      screen.getByRole("button", { name: "About weight for its length" }),
    ).toBeInTheDocument();
  });

  it("compares a visitor's own skull without storing it", async () => {
    const { container, onStage, press } = await open();
    press("Add your own skull");
    const row = container.querySelector<HTMLElement>(".visitor-row")!;
    expect(row.querySelectorAll("td")).toHaveLength(measureIds.length);
    expect(onStage()).not.toContain("your-skull");
    fireEvent.change(
      within(row).getByLabelText("Skull length of your skull in millimetres"),
      {
        target: { value: "149" },
      },
    );
    expect(row).toHaveTextContent(/larger than ≈\d+%/);
    expect(onStage()).toContain("your-skull");
    // A slip of the decimal point is not compared.
    fireEvent.change(
      within(row).getByLabelText("Skull length of your skull in millimetres"),
      { target: { value: "14900" } },
    );
    expect(onStage()).not.toContain("your-skull");
    expect(window.location.search).toBe("");
    press("Remove your own skull");
    expect(onStage()).not.toContain("your-skull");
  });

  it("points out the skull a specimen page links to", async () => {
    const { container, press } = await open("?skull=SPEC-0012");
    expect(
      container.querySelector(".skull-stage [data-current]"),
    ).toHaveAttribute("data-skull", "SPEC-0012");
    press("Remove Least weasel");
    expect(container.querySelector(".skull-stage [data-current]")).toBeNull();
  });

  it.each(["stage-panel", "skull-list"])(
    "has no accessibility violations in the %s",
    async (part) => {
      const { container } = await open("?class=birds&show=shape");
      const { violations } = await axe.run(
        container.querySelector(`.${part}`)!,
        { rules: { "color-contrast": { enabled: false } } },
      );
      expect(violations).toEqual([]);
    },
  );
});
