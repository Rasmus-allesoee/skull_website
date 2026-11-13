import { readFileSync } from "node:fs";
import path from "node:path";

import type { ModelRecord } from "@/domain/models/model";

export function getModels(): ModelRecord[] {
  return JSON.parse(
    readFileSync(path.join(process.cwd(), ".generated/models-v1.json"), "utf8"),
  ) as ModelRecord[];
}

export function getSpecimenModel(specimenId: string) {
  return getModels().find((model) => model.specimenId === specimenId) ?? null;
}
