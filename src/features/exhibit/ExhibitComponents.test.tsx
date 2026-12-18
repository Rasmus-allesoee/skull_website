import React from "react";

import axe from "axe-core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { formatMeasurement } from "@/domain/content/display";
import { getExhibit } from "@/data/collection";
import { getEligibleSkullComparisons } from "@/data/comparison";
import { ScaleComparison } from "@/features/comparison/ScaleComparison";

import { LocationPanel } from "./LocationPanel";
import { CollectionRecord } from "./CollectionRecord";
import { ExhibitPage } from "./ExhibitPage";
import { Gallery } from "./Gallery";
import { MeasurementPanel } from "./MeasurementPanel";
import { PreparationTimeline } from "./PreparationTimeline";
import { SpecimenSelector } from "./SpecimenSelector";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const imageProps = { ...props };
    delete imageProps.priority;
    delete imageProps.quality;
    delete imageProps.unoptimized;
    return React.createElement("img", imageProps);
  },
}));

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    },
  });
});

describe("exhibit components", () => {
  const exhibit = getExhibit("raccoon-dog")!;
  const comparisonRecords = getEligibleSkullComparisons();
  const comparisonPrimary = comparisonRecords.find(
    (record) => record.specimenId === exhibit.specimen.specimenId,
  )!;
  const comparisonOptions = comparisonRecords.filter(
    (record) => record.id !== comparisonPrimary.id,
  );
  const defaultComparisonId = comparisonOptions.find(
    (record) => record.isDefault,
  )!.id;

  it("makes every measured published specimen eligible for comparison", () => {
    const physicalSpecimens = comparisonRecords.filter(
      (record) => record.kind === "specimen",
    );
    expect(physicalSpecimens).toHaveLength(19);
    expect(physicalSpecimens.map((record) => record.specimenId)).toEqual(
      expect.arrayContaining(["SPEC-0010", "SPEC-0014", "SPEC-0015"]),
    );
  });

  it("credits contributors and flags only the affected photo", async () => {
    const user = userEvent.setup();
    const specimen = {
      ...exhibit.specimen,
      recordSource: "community" as const,
      contributorCredit: "Jane D.",
      identification: {
        ...exhibit.specimen.identification,
        confidence: "medium" as const,
        identifiedBy: "contributor" as const,
      },
    };
    render(
      <ExhibitPage
        exactSpecimen
        exhibit={{
          ...exhibit,
          specimen,
          media: exhibit.media.map((asset) =>
            asset.view === "lateral"
              ? { ...asset, quality: "non_standard" as const }
              : asset,
          ),
        }}
      />,
    );
    expect(
      screen.getByText("Jane D.", { selector: "bdi" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Identification: probable (contributor)"),
    ).toBeInTheDocument();
    expect(
      screen
        .getByRole("link", { name: "Report a problem" })
        .getAttribute("href"),
    ).toContain(specimen.specimenId);
    expect(
      screen.getByRole("link", { name: "See the photo guide" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show oblique view" }));
    expect(
      screen.queryByRole("link", { name: "See the photo guide" }),
    ).toBeNull();
  });
  it("changes gallery view by buttons and arrow keys", async () => {
    const user = userEvent.setup();
    render(<Gallery assets={exhibit.media} commonName="Raccoon dog" />);

    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText(/2 \/ 6 · Oblique/)).toBeInTheDocument();

    const gallery = screen.getByLabelText(/Use left and right arrow keys/i);
    gallery.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByText(/3 \/ 6 · Frontal/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("zooms the photograph in place and resets on a new view", async () => {
    const user = userEvent.setup();
    const layout = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockReturnValue({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 800,
        bottom: 400,
        width: 800,
        height: 400,
        toJSON: () => ({}),
      });
    render(<Gallery assets={exhibit.media} commonName="Raccoon dog" />);
    const level = screen.getByRole("status", { name: "Zoom level" });
    const picture = screen.getByRole("img", { name: exhibit.media[0]!.alt });
    const initialViewBox = picture.getAttribute("viewBox");
    expect(level).toHaveTextContent("100%");

    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(level).toHaveTextContent("150%");
    expect(picture.getAttribute("viewBox")).not.toBe(initialViewBox);
    const gallery = screen.getByLabelText(/Use left and right arrow keys/i);
    gallery.focus();
    await user.keyboard("+");
    expect(level).toHaveTextContent("225%");
    // While enlarged, arrow keys move the picture instead of changing view.
    await user.keyboard("{ArrowRight}");
    expect(screen.getByText(/1 \/ 6 · Lateral/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reset zoom" }));
    expect(level).toHaveTextContent("100%");
    expect(picture.getAttribute("viewBox")).toBe(initialViewBox);

    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText(/2 \/ 6 · Oblique/)).toBeInTheDocument();
    expect(level).toHaveTextContent("100%");
    layout.mockRestore();
  });

  it("puts the 3D view after the lateral photograph and loads it only on request", async () => {
    const user = userEvent.setup();
    const href = "/species/raccoon-dog/specimens/SPEC-0001/3d";
    render(
      <Gallery
        assets={exhibit.media}
        commonName="Raccoon dog"
        model={{
          href,
          title: "Raccoon dog skull",
          poster: "/media/models/SPEC-0001.webp",
          turntable: null,
          downloadBytes: 12_600_000,
        }}
      />,
    );
    const rail = screen.getByLabelText("Choose specimen view");
    expect(rail.children[0]).toHaveAccessibleName("Show lateral view");
    expect(rail.children[1]).toHaveAccessibleName("Show 3D model (12.6 MB)");
    expect(rail.children[2]).toHaveAccessibleName("Show oblique view");

    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText("2 / 7 · 3D model")).toBeInTheDocument();
    expect(window.location.hash).toBe("#specimen-3d");
    expect(
      screen.queryByRole("button", { name: "Photographs" }),
    ).not.toBeInTheDocument();
    expect(document.querySelector("iframe")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Load 3D model (12.6 MB)" }),
    );
    expect(document.querySelector("iframe")).toHaveAttribute(
      "src",
      `${href}/embed`,
    );
    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText("3 / 7 · Oblique")).toBeInTheDocument();
    expect(document.querySelector("iframe")).toBeNull();
    // Once loaded, the viewer returns without another load step.
    await user.click(screen.getByRole("button", { name: /previous/i }));
    expect(document.querySelector("iframe")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Show lateral view" }));
    expect(screen.getByText("1 / 7 · Lateral")).toBeInTheDocument();
    window.history.replaceState(null, "", "/");
  });

  it("does not show an incomplete-media warning for a partial media set", () => {
    render(
      <Gallery assets={exhibit.media.slice(0, 2)} commonName="Raccoon dog" />,
    );
    expect(screen.queryByText(/Incomplete media set:/)).not.toBeInTheDocument();
  });

  it("renders multiple physical specimen links without losing taxon context", () => {
    const secondSpecimen = {
      ...exhibit.specimen,
      specimenId: "SPEC-0002",
    };
    render(
      <SpecimenSelector
        taxon={exhibit.taxon}
        specimens={[exhibit.specimen, secondSpecimen]}
        selectedSpecimenId={secondSpecimen.specimenId}
        exactSpecimen
      />,
    );

    expect(screen.getByText("2 published skulls")).toBeInTheDocument();
    expect(screen.getByText("SPEC-0001").closest("a")).toHaveAttribute(
      "href",
      "/species/raccoon-dog/specimens/SPEC-0001",
    );
    expect(screen.getByRole("link", { name: "SPEC-0002" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("marks the selected/default specimen and preserves missing measurement semantics", async () => {
    const user = userEvent.setup();
    render(
      <main>
        <SpecimenSelector
          taxon={exhibit.taxon}
          specimens={exhibit.specimens}
          selectedSpecimenId={exhibit.specimen.specimenId}
          exactSpecimen
        />
        <MeasurementPanel taxon={exhibit.taxon} specimen={exhibit.specimen} />
        <ScaleComparison
          primary={comparisonPrimary}
          options={comparisonOptions}
          defaultComparisonId={defaultComparisonId}
        />
        <CollectionRecord
          specimen={exhibit.specimen}
          measurementProfile="mammal"
        />
        <PreparationTimeline specimen={exhibit.specimen} />
      </main>,
    );

    expect(screen.getByRole("link", { name: /SPEC-0001/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await user.click(screen.getByText("Show additional recorded measurements"));
    expect(
      screen.getByText("Animal body mass").nextElementSibling,
    ).toHaveTextContent("Not recorded");
    expect(
      screen
        .getByRole("heading", { name: "Skull preparation" })
        .closest("section"),
    ).toHaveTextContent("Maceration");
    expect(
      screen.queryByText("Duration · Not recorded"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Defleshing/ })).toHaveAttribute(
      "href",
      "/guides/skull-preparation#defleshing",
    );
    expect(screen.getByText("Owner").nextElementSibling).toHaveTextContent(
      "Rasmus",
    );
    expect(
      screen.getByText("Condition", { selector: "dt" }).nextElementSibling,
    ).toHaveTextContent("Good");

    await user.click(
      screen.getByRole("button", { name: "How age is estimated" }),
    );
    const ageDialog = screen.getByRole("dialog", { name: "Age-class guide" });
    expect(ageDialog).toHaveAttribute("open");
    expect(within(ageDialog).getByText("Old adult")).toBeInTheDocument();
    await user.click(within(ageDialog).getByRole("button", { name: /close/i }));

    await user.click(screen.getByText("Show additional recorded data"));
    expect(
      screen.getByText("Missing teeth").nextElementSibling,
    ).toHaveTextContent("3");
    expect(screen.getByText("Pathology").nextElementSibling).toHaveTextContent(
      "Not recorded",
    );
    expect(screen.getByText("Skeleton").nextElementSibling).toHaveTextContent(
      "No",
    );
  });

  it("labels a location generalized to protect a threatened species (P7)", () => {
    render(
      <LocationPanel
        specimen={{
          ...exhibit.specimen,
          location: {
            ...exhibit.specimen.location,
            latitude: 63.25,
            longitude: 14.7352,
            precision: "approximate",
            uncertaintyM: 10_000,
            generalization: "threatened_species",
          },
        }}
      />,
    );
    expect(
      screen.getByText("Coordinates", { selector: "dt" }).nextElementSibling,
    ).toHaveTextContent(
      "Approximate location · generalized to about 10 km to protect the species · uncertainty radius 10,000 m",
    );
  });

  it("does not map an unlocated specimen", () => {
    render(
      <LocationPanel
        specimen={{
          ...exhibit.specimen,
          location: {
            ...exhibit.specimen.location,
            latitude: null,
            longitude: null,
            precision: "unknown",
          },
        }}
      />,
    );
    expect(
      screen.queryByRole("link", { name: "View on map" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Coordinates").nextElementSibling,
    ).toHaveTextContent("Not recorded");
  });

  it("searches Danish aliases and sorts by distance from the current skull length", async () => {
    const user = userEvent.setup();
    render(
      <ScaleComparison
        primary={comparisonPrimary}
        options={comparisonOptions}
        defaultComparisonId={defaultComparisonId}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Compare with…" }));
    await user.selectOptions(screen.getByLabelText("Sort by"), "closest");
    const length = comparisonPrimary.measurements.skullLength.value!;
    const distance = (record: typeof comparisonPrimary) =>
      Math.abs(length - record.measurements.skullLength.value!);
    const sorted = [...comparisonOptions].sort(
      (a, b) => distance(a) - distance(b),
    );
    const results = within(screen.getByRole("listbox")).getAllByRole("option");
    sorted.forEach((record, index) => {
      expect(results[index]).toHaveTextContent(
        formatMeasurement(record.measurements.skullLength),
      );
      expect(results[index]).toHaveTextContent(
        record.specimenId ?? record.label,
      );
    });
    await user.type(
      screen.getByRole("combobox", { name: "Search skulls" }),
      "spaettet sael",
    );
    expect(
      screen.getByRole("option", { name: /SPEC-0015/ }),
    ).toBeInTheDocument();
  });

  it("renders the bird measurement profile without mammal-only rows", async () => {
    const user = userEvent.setup();
    const notApplicable = {
      status: "not_applicable" as const,
      value: null,
      unit: "mm" as const,
    };
    const birdTaxon = {
      ...exhibit.taxon,
      taxonId: "TAX-0100",
      slug: "razorbill",
      scientificName: "Alca torda",
      hierarchy: {
        ...exhibit.taxon.hierarchy,
        className: "Aves",
        classSlug: "birds",
      },
    };
    const birdSpecimen = {
      ...exhibit.specimen,
      specimenId: "SPEC-0100",
      taxonId: birdTaxon.taxonId,
      measurements: {
        ...exhibit.specimen.measurements,
        skullWidth: notApplicable,
        skullHeight: notApplicable,
        condylobasalLength: notApplicable,
        rostrumWidth: notApplicable,
        maxillaryToothRowLength: notApplicable,
        mandibularToothRowLength: notApplicable,
        mandibleRamusHeight: notApplicable,
        mandibleBodyHeight: notApplicable,
        maxillaryCanineLength: notApplicable,
        mandibularCanineLength: notApplicable,
        billLength: {
          status: "measured" as const,
          value: 48.5,
          unit: "mm" as const,
        },
        billWidth: {
          status: "measured" as const,
          value: 13.5,
          unit: "mm" as const,
        },
        billHeight: {
          status: "measured" as const,
          value: 12,
          unit: "mm" as const,
        },
        craniumHeight: {
          status: "measured" as const,
          value: 22,
          unit: "mm" as const,
        },
        orbitalWidth: {
          status: "measured" as const,
          value: 31,
          unit: "mm" as const,
        },
        interorbitalWidth: {
          status: "measured" as const,
          value: 12.5,
          unit: "mm" as const,
        },
      },
    };

    render(<MeasurementPanel taxon={birdTaxon} specimen={birdSpecimen} />);

    expect(
      screen.getByText("Bill length").nextElementSibling,
    ).toHaveTextContent("48.5 mm");
    expect(screen.getByText("Orbital width")).toBeInTheDocument();
    expect(screen.queryByText("Maximum skull width")).not.toBeInTheDocument();
    await user.click(screen.getByText("Show additional recorded measurements"));
    expect(
      screen.getByText("Interorbital width").nextElementSibling,
    ).toHaveTextContent("12.5 mm");
  });

  it("renders alpha-bounded physical scale and updates the pair from the searchable selector", async () => {
    const user = userEvent.setup();
    const human = comparisonOptions[0]!;
    const redFox = {
      ...comparisonPrimary,
      id: "specimen:SPEC-0014",
      label: "Red fox",
      scientificName: "Vulpes vulpes",
      specimenId: "SPEC-0014",
      href: "/species/red-fox/specimens/SPEC-0014",
      aliases: ["Rød ræv"],
      measurements: {
        ...comparisonPrimary.measurements,
        skullLength: {
          status: "measured" as const,
          value: 142,
          unit: "mm" as const,
        },
        skullWidth: {
          status: "measured" as const,
          value: 72,
          unit: "mm" as const,
        },
      },
    };
    render(
      <ScaleComparison
        primary={comparisonPrimary}
        options={[human, redFox]}
        defaultComparisonId={human.id}
      />,
    );

    expect(
      screen.queryByText(
        "Visible lateral skulls share one physical scale; transparent margins do not affect their size.",
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Representative adult-human reference; dimensions and mass are approximate and are not a universal human average.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Approximate source values make the resulting difference approximate.",
      ),
    ).toBeInTheDocument();

    const primarySubject = document.querySelector<HTMLElement>(
      '[data-comparison-id="specimen:SPEC-0001"]',
    )!;
    const humanSubject = document.querySelector<HTMLElement>(
      '[data-comparison-id="reference:adult-human-skull"]',
    )!;
    expect(
      Number.parseFloat(
        primarySubject.style.getPropertyValue("--relative-length"),
      ) /
        Number.parseFloat(
          humanSubject.style.getPropertyValue("--relative-length"),
        ),
    ).toBeCloseTo(119 / 182, 8);
    expect(screen.getByText("~63 mm shorter")).toBeInTheDocument();
    expect(screen.getByText("(0.65×)")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open full comparison →" }),
    ).toHaveAttribute("href", expect.stringContaining("%3ASPEC-0001"));

    await user.click(screen.getByRole("button", { name: "Compare with…" }));
    const combobox = screen.getByRole("combobox", { name: "Search skulls" });
    await user.type(combobox, "vulpes");
    await user.keyboard("{Enter}");
    expect(
      document.querySelector('[data-comparison-id="specimen:SPEC-0014"]'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Open Red fox specimen SPEC-0014",
      }),
    ).toHaveAttribute("href", "/species/red-fox/specimens/SPEC-0014");
    expect(screen.getByText("23 mm shorter")).toBeInTheDocument();
    expect(screen.getByText("(0.84×)")).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Representative adult-human reference; dimensions and mass are approximate and are not a universal human average.",
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        "Approximate source values make the resulting difference approximate.",
      ),
    ).not.toBeInTheDocument();
  });

  // The composite axe scan can exceed Vitest's 5 s default when test files run
  // in parallel; keep the accessibility assertion while allowing that load.
  it("has no detectable axe violations in the interactive component group", async () => {
    const { container } = render(
      <main>
        <h1>Raccoon dog exhibit test</h1>
        <Gallery assets={exhibit.media} commonName="Raccoon dog" />
        <SpecimenSelector
          taxon={exhibit.taxon}
          specimens={exhibit.specimens}
          selectedSpecimenId={exhibit.specimen.specimenId}
          exactSpecimen
        />
        <MeasurementPanel taxon={exhibit.taxon} specimen={exhibit.specimen} />
        <ScaleComparison
          primary={comparisonPrimary}
          options={comparisonOptions}
          defaultComparisonId={defaultComparisonId}
        />
        <CollectionRecord
          specimen={exhibit.specimen}
          measurementProfile="mammal"
        />
        <PreparationTimeline specimen={exhibit.specimen} />
      </main>,
    );
    const results = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  }, 10_000);
});
