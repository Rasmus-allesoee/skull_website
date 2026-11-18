import { readFileSync } from "node:fs";
import path from "node:path";

import type { ModelRecord } from "@/domain/models/model";

export function getModels(): ModelRecord[] {
  const records = JSON.parse(
    readFileSync(path.join(process.cwd(), ".generated/models-v1.json"), "utf8"),
  ) as ModelRecord[];
  const localPreview = process.env.MODEL_PREVIEW === "1" && !process.env.VERCEL;
  return localPreview ? records : records.filter((model) => !model.preview);
}

export function getSpecimenModel(specimenId: string) {
  return getModels().find((model) => model.specimenId === specimenId) ?? null;
}
