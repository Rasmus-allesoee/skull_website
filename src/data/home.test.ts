import { describe, expect, it } from "vitest";

import { getCollection } from "@/data/collection";
import { getModels } from "@/data/models";
import { getCatalog } from "@/data/catalog";
import {
  getHeroDepthPresentation,
  arrangement,
  portraitCount,
  slots,
} from "@/domain/home/depth";

import { getHomePageModel, sourceCounts } from "./home";

describe("Home page model", () => {
  it("counts shared taxa once for each source and leaves an empty source at zero", () => {
    const catalog = getCatalog();
    expect(sourceCounts(catalog, "community").specimenCount).toBe(0);
    const group = catalog.taxa.find(
      (card) => card.specimenCount > 1 && card.taxon.rank === "species",
    )!;
    const ids = new Set(
      group.specimens.map((card) => card.specimen.specimenId),
    );
    const mixed = {
      ...catalog,
      specimens: catalog.specimens.map((card) =>
        ids.has(card.specimen.specimenId)
          ? {
              ...card,
              specimen: {
                ...card.specimen,
                recordSource: "community" as const,
              },
            }
          : card,
      ),
    };
    expect(sourceCounts(mixed, "community")).toEqual({
      specimenCount: ids.size,
      species: 1,
      classes: 1,
      orders: 1,
      families: 1,
      genera: 1,
    });
    expect(sourceCounts(mixed, "collection").specimenCount).toBe(
      catalog.specimenCount - ids.size,
    );
  });
  it("uses each eligible scan once, preserving independent identities", () => {
    const { subjects, counts, catalog } = getHomePageModel();
    const scene = arrangement(subjects, 0).visible;
    const records = catalog.specimens.filter(
      (s) => s.specimen.recordSource === "collection",
    );
    const eligible = getModels().filter(
      (m) =>
        m.poster &&
        (!m.specimenId ||
          records.some((r) => r.specimen.specimenId === m.specimenId)),
    );
    expect(
      subjects
        .filter((s) => s.scan)
        .map((s) => s.scan?.id)
        .sort(),
    ).toEqual(eligible.map((m) => m.modelId).sort());
    expect(subjects.map((s) => s.id).sort()).toEqual(
      [
        ...records.map((r) => r.specimen.specimenId),
        ...eligible.filter((m) => !m.specimenId).map((m) => m.modelId),
      ].sort(),
    );
    expect(counts.all.photos).toBe(getCollection().media.length);
    expect(counts.all.models).toBe(eligible.length);
    expect(counts.curator.models).toBe(
      eligible.filter((m) => m.specimenId).length,
    );
    expect(counts.community.photos).toBe(0);
    expect(new Set(subjects.map((s) => s.id)).size).toBe(subjects.length);
    for (const s of subjects) {
      expect(
        s.href.endsWith(
          s.id.startsWith("MODEL-") ? "/3d/" + s.id : "/specimens/" + s.id,
        ),
      ).toBe(true);
      if (!s.scan) expect(s.image?.hitPath).toMatch(/^M/);
    }

    expect(scene.some((s) => s.image?.view === "dorsal")).toBe(true);
  });

  it.each([0, 1, 7, 9, 10, 16, 30, 31, 104])(
    "cycles through %i subjects on both screen sizes",
    (n) => {
      const ids = Array.from({ length: n }, (_, i) => i);
      for (const size of [portraitCount, slots.length]) {
        const seen = new Set<number>();
        const { count } = arrangement(ids, 0);
        for (let i = 0; i < count; i++) {
          const frame = arrangement(ids, i).visible.slice(0, size);
          expect(new Set(frame).size).toBe(Math.min(n, size));
          frame.forEach((id) => seen.add(id));
        }
        expect(seen).toEqual(new Set(ids));
      }
    },
  );

  it("derives all depth cues monotonically from one normalized value", () => {
    const background = getHeroDepthPresentation(0.2);
    const foreground = getHeroDepthPresentation(0.9);

    expect(foreground.scale).toBeGreaterThan(background.scale);
    expect(foreground.opacity).toBeGreaterThan(background.opacity);
    expect(foreground.blurPx).toBeLessThan(background.blurPx);
    expect(foreground.brightness).toBeGreaterThan(background.brightness);
    expect(foreground.contrast).toBeGreaterThan(background.contrast);
    expect(foreground.parallaxX).toBeGreaterThan(background.parallaxX);
    expect(foreground.parallaxY).toBeGreaterThan(background.parallaxY);
    expect(foreground.zIndex).toBeGreaterThan(background.zIndex);
  });
});
