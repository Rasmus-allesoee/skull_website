import { z } from "zod";

import { collectionCommonName } from "./common-names";

/**
 * Adapter for iNaturalist's taxon autocomplete (`/v1/taxa/autocomplete`),
 * the discovery source of the submission form's taxon picker (submission
 * plan section 4.3). iNaturalist ranks common names well ("badger" finds
 * *Meles meles* first) and returns English and Danish names in one call.
 * GBIF stays the taxonomic authority: every chosen result is re-matched
 * with `/v2/species/match` before it is used.
 *
 * Checked 2026-12-02: CORS allows any origin; the recommended practice is
 * about one request a second and 10,000 a day, which a debounced search
 * box keeps far below. Photo licences vary per photo, so only
 * Creative Commons photos are offered, with their attribution.
 */
export const inaturalistAutocompleteEndpoint =
  "https://api.inaturalist.org/v1/taxa/autocomplete";

/** iNaturalist's taxon IDs for the classes the form accepts (OD4). */
export const inaturalistClassIds = { Mammalia: 40151, Aves: 3 } as const;
export const inaturalistPhotoHosts = [
  "https://inaturalist-open-data.s3.amazonaws.com",
  "https://static.inaturalist.org",
] as const;

export function inaturalistAutocompleteUrl(query: string, perPage = 10): URL {
  const url = new URL(inaturalistAutocompleteEndpoint);
  url.searchParams.set("q", query);
  url.searchParams.set(
    "taxon_id",
    Object.values(inaturalistClassIds).join(","),
  );
  url.searchParams.set("is_active", "true");
  url.searchParams.set("per_page", String(perPage));
  // Danish as the preferred common name; English arrives separately.
  url.searchParams.set("locale", "da");
  return url;
}

const photoSchema = z
  .object({
    square_url: z.string().nullish(),
    license_code: z.string().nullish(),
    attribution: z.string().nullish(),
  })
  .nullish();

const resultSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  rank: z.string(),
  iconic_taxon_name: z.string().nullish(),
  preferred_common_name: z.string().nullish(),
  english_common_name: z.string().nullish(),
  matched_term: z.string().nullish(),
  default_photo: photoSchema,
});

export const inaturalistAutocompleteSchema = z.object({
  total_results: z.number().int(),
  results: z.array(z.unknown()),
});

export type PickerRank = "subspecies" | "species" | "genus" | "family";

export interface InaturalistCandidate {
  inaturalistId: number;
  scientificName: string;
  rank: PickerRank;
  className: "Mammalia" | "Aves";
  englishName: string | null;
  /** iNaturalist's Danish name, when it differs from the English one. */
  danishName: string | null;
  /** The name that matched the query, when it is not the scientific name. */
  matchedTerm: string | null;
  photo: { url: string; attribution: string; licence: string } | null;
}

const pickerRanks: readonly string[] = [
  "subspecies",
  "species",
  "genus",
  "family",
];

/**
 * Maps a response to candidates the form can use: mammals and birds at
 * species, subspecies, genus or family rank. Hybrids, complexes, tribes and
 * ranks above family are left out, because the record cannot hold them.
 * Malformed entries are skipped rather than failing the whole list.
 */
export function mapInaturalistAutocomplete(
  response: unknown,
): InaturalistCandidate[] {
  const parsed = inaturalistAutocompleteSchema.safeParse(response);
  if (!parsed.success) return [];
  return parsed.data.results.flatMap((entry): InaturalistCandidate[] => {
    const result = resultSchema.safeParse(entry);
    if (!result.success) return [];
    const taxon = result.data;
    if (!pickerRanks.includes(taxon.rank)) return [];
    if (
      taxon.iconic_taxon_name !== "Mammalia" &&
      taxon.iconic_taxon_name !== "Aves"
    ) {
      return [];
    }
    const english = collectionCommonName(taxon.english_common_name);
    const preferred = collectionCommonName(taxon.preferred_common_name);
    const photo = taxon.default_photo;
    const usablePhoto =
      photo?.square_url &&
      photo.license_code &&
      photo.license_code.startsWith("cc") &&
      photo.attribution &&
      inaturalistPhotoHosts.some((host) =>
        photo.square_url!.startsWith(`${host}/`),
      )
        ? {
            url: photo.square_url,
            attribution: photo.attribution,
            licence: photo.license_code.toUpperCase(),
          }
        : null;
    const matched = taxon.matched_term?.trim() || null;
    return [
      {
        inaturalistId: taxon.id,
        scientificName: taxon.name,
        rank: taxon.rank as PickerRank,
        className: taxon.iconic_taxon_name,
        englishName: english,
        danishName:
          preferred && preferred.toLowerCase() !== english?.toLowerCase()
            ? preferred
            : null,
        matchedTerm:
          matched && matched.toLowerCase() !== taxon.name.toLowerCase()
            ? matched
            : null,
        photo: usablePhoto,
      },
    ];
  });
}
