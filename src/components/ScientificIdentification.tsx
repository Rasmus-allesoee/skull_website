import type { ScientificNameParts } from "@/domain/content/display";
import { scientificIdentificationParts } from "@/domain/content/display";
import type { TaxonRecord } from "@/domain/content/types";

export function ScientificIdentification({ taxon }: { taxon: TaxonRecord }) {
  return <ScientificNameText parts={scientificIdentificationParts(taxon)} />;
}

/** Renders a formatted identification with italics only where convention needs them. */
export function ScientificNameText({ parts }: { parts: ScientificNameParts }) {
  return (
    <>
      {parts.italic ? <i>{parts.name}</i> : parts.name}
      {parts.qualifier || null}
    </>
  );
}
