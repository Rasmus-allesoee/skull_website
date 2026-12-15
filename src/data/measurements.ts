import { readFileSync } from "node:fs";
import path from "node:path";

import type { MeasurementReference } from "@/domain/methodology/types";

type Profile = "mammal" | "bird";
const references: Partial<Record<Profile, MeasurementReference>> = {};

export function getMeasurementReference(
  profile: Profile = "mammal",
): MeasurementReference {
  const file =
    profile === "bird"
      ? "bird-measurement-reference-v1.json"
      : "measurement-reference-v1.json";
  return (references[profile] ??= JSON.parse(
    readFileSync(path.join(process.cwd(), ".generated", file), "utf8"),
  ) as MeasurementReference);
}
