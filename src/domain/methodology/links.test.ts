import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { measurementReferenceSourceSchema } from "./measurements";
import { methodologyDefinitionNumbers, preferredDiagram } from "./links";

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
