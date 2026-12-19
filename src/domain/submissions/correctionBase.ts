import { createHash } from "node:crypto";
import {
  serializeSpecimenSource,
  type SpecimenSource,
} from "@/domain/content/sources";
import { specimenFacts, type CorrectionBase } from "./corrections";

/** Computed independently at build and ingest. Includes prior decisions, even after a move back. */
export function correctionBase(source: SpecimenSource): CorrectionBase {
  return {
    specimen_id: source.specimen_id,
    base_sha256: createHash("sha256")
      .update(serializeSpecimenSource(source))
      .digest("hex"),
    answers: specimenFacts(source),
    generalized: !!source.coordinate_generalization,
  };
}
