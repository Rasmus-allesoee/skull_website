import { readFileSync } from "node:fs";
import path from "node:path";

import { getCorrectionBases, getSubmissionFormData } from "@/data/submissions";
import {
  bordersByCode,
  countryBordersFileSchema,
} from "@/domain/submissions/borders";
import type { CountryBorders } from "@/domain/submissions/borders";
import type { RuleContext } from "@/domain/submissions/rules/types";

/**
 * The rule context the server checks a submission with: the same reviewed
 * thresholds, collection taxa, reference ranges and published-photo
 * fingerprints the form was built with, plus every country border. The
 * files are read once per instance; `next.config.ts` traces them into the
 * route handlers.
 */

let cached: Omit<RuleContext, "today" | "borders"> | null = null;
let borders: CountryBorders | null = null;

export function serverRuleContext(
  today: string,
  country?: string,
): RuleContext {
  if (!cached) {
    const data = getSubmissionFormData();
    cached = {
      correctionBases: getCorrectionBases(),
      config: data.config,
      taxa: data.pickerTaxa,
      ranges: data.ranges,
      publishedPhotos: data.publishedPhotos,
    };
  }
  if (country && !borders) {
    borders = bordersByCode(
      countryBordersFileSchema.parse(
        JSON.parse(
          readFileSync(
            path.join(
              process.cwd(),
              "content",
              "submissions",
              "country-borders.json",
            ),
            "utf8",
          ),
        ),
      ),
    );
  }
  const border = country ? borders?.[country] : undefined;
  return {
    ...cached,
    today,
    borders: country && border ? { [country]: border } : undefined,
  };
}

/**
 * The latest calendar date anywhere on Earth (UTC+14), so a person who
 * found a skull "today" in their own time zone is never told the date is in
 * the future.
 */
export function latestToday(now: Date): string {
  return new Date(now.getTime() + 14 * 3600_000).toISOString().slice(0, 10);
}
