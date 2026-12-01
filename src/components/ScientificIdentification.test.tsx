import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { TaxonRecord } from "@/domain/content/types";

import { ScientificIdentification } from "./ScientificIdentification";

function taxon(
  scientificName: string,
  identificationQualifier: TaxonRecord["identificationQualifier"],
) {
  return { scientificName, identificationQualifier } as TaxonRecord;
}

describe("ScientificIdentification", () => {
  it("italicizes species and genus names but not qualifiers or families", () => {
    const species = render(
      <ScientificIdentification taxon={taxon("Vulpes vulpes", "confirmed")} />,
    );
    expect(species.container.innerHTML).toBe("<i>Vulpes vulpes</i>");

    const genus = render(
      <ScientificIdentification taxon={taxon("Larus", "sp")} />,
    );
    expect(genus.container.innerHTML).toBe("<i>Larus</i> sp.");

    const family = render(
      <ScientificIdentification taxon={taxon("Laridae", "indet")} />,
    );
    expect(family.container.innerHTML).toBe("Laridae, genus undetermined");
  });
});
