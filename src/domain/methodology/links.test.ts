import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  birdReferenceSourceSchema,
  measurementReferenceSourceSchema,
} from "./measurements";
import {
  methodologyDefinitionNumbers,
  preferredDiagram,
  standaloneExtensions,
} from "./links";

const source = measurementReferenceSourceSchema.parse(
  JSON.parse(
    readFileSync(
      path.join(
        process.cwd(),
        "content/methodology/measurement-reference.json",
      ),
      "utf8",
    ),
  ),
);

describe("preferred measurement diagrams", () => {
  it("draw every measurement the form links to the Measurements page", () => {
    for (const [key, number] of Object.entries(methodologyDefinitionNumbers)) {
      const diagram = preferredDiagram(source.diagrams, number!);
      expect(diagram, key).toBeDefined();
      expect(
        diagram!.occurrences.some((occurrence) => occurrence.number === number),
        key,
      ).toBe(true);
    }
  });

  it("show the lengths on the lateral skull and others where first drawn", () => {
    expect(preferredDiagram(source.diagrams, 1)?.id).toBe("lateral-skull");
    expect(preferredDiagram(source.diagrams, 2)?.id).toBe("lateral-skull");
    expect(preferredDiagram(source.diagrams, 3)?.id).toBe("ventral-skull");
    expect(preferredDiagram(source.diagrams, 12)?.id).toBe("dorsal-skull");
    expect(preferredDiagram(source.diagrams, 18)?.id).toBe("mandible-lateral");
    expect(preferredDiagram(source.diagrams, 99)).toBeUndefined();
  });
});

describe("a measurement shown alone", () => {
  it("borrows the dashed line it shares with another measurement", () => {
    const diagram = (id: string) =>
      source.diagrams.find((entry) => entry.id === id)!;
    // Condylobasal length starts on skull length's anterior line.
    expect(standaloneExtensions(diagram("lateral-skull"), 2)).toEqual([
      [5216, 848, 5216, 2496],
      [599, 848, 599, 2030],
    ]);
    // The lower cheek tooth row ends on the lower tooth row's posterior line.
    expect(standaloneExtensions(diagram("mandible-lateral"), 11)).toEqual([
      [1198, 1514, 1198, 2110],
      [3913, 1514, 3913, 2120],
    ]);
  });

  it("changes no other measurement", () => {
    const borrowers: string[] = [];
    for (const diagram of source.diagrams) {
      for (const occurrence of diagram.occurrences) {
        const drawn = standaloneExtensions(diagram, occurrence.number);
        if (drawn.length !== occurrence.extensions.length) {
          borrowers.push(`${diagram.id} ${occurrence.number}`);
        }
        expect(drawn.slice(0, occurrence.extensions.length)).toEqual(
          occurrence.extensions,
        );
      }
    }
    expect(borrowers).toEqual(["lateral-skull 2", "mandible-lateral 11"]);
  });

  it("omits bird label leaders and keeps real landmark guides", () => {
    const bird = birdReferenceSourceSchema.parse(
      JSON.parse(
        readFileSync(
          "content/methodology/bird-measurement-reference.json",
          "utf8",
        ),
      ),
    );
    const lateral = bird.diagrams.find(({ view }) => view === "lateral")!;
    const dorsal = bird.diagrams.find(({ view }) => view === "dorsal")!;

    for (const number of [3, 4, 5, 6])
      expect(standaloneExtensions(dorsal, number)).toEqual([]);
    expect(standaloneExtensions(lateral, 7)).toEqual([]);
    expect(standaloneExtensions(lateral, 2)).toEqual([
      [1595, 680, 1595, 1021],
      [2897, 680, 2897, 1290],
    ]);
    expect(standaloneExtensions(dorsal, 2)).toEqual([
      [1960, 1165, 1692, 1165],
      [1960, 141, 1547, 141],
    ]);
  });
});
