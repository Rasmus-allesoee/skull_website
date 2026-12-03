import { describe, expect, it } from "vitest";

import {
  inaturalistAutocompleteUrl,
  mapInaturalistAutocomplete,
} from "./inaturalist";

// Trimmed responses recorded from https://api.inaturalist.org/v1/taxa/autocomplete
// on 2026-12-02 (taxon_id=40151,3, is_active=true, locale=da); only the
// fields the adapter reads are kept.
const badger = {
  total_results: 58,
  results: [
    {
      id: 855297,
      name: "Meles meles",
      rank: "species",
      iconic_taxon_name: "Mammalia",
      preferred_common_name: "Grævling",
      english_common_name: "European Badger",
      matched_term: "Badger",
      default_photo: {
        square_url:
          "https://inaturalist-open-data.s3.amazonaws.com/photos/172054371/square.jpg",
        license_code: "cc-by",
        attribution: "(c) caroline legg, some rights reserved (CC BY)",
      },
    },
    {
      id: 41789,
      name: "Taxidea taxus",
      rank: "species",
      iconic_taxon_name: "Mammalia",
      preferred_common_name: "Amerikansk grævling",
      english_common_name: "American Badger",
      matched_term: "Badger",
      default_photo: {
        square_url:
          "https://static.inaturalist.org/photos/171119048/square.jpg",
        license_code: null,
        attribution: "(c) d_wang, all rights reserved, uploaded by d_wang",
      },
    },
    {
      id: 41770,
      name: "Mustelidae",
      rank: "family",
      iconic_taxon_name: "Mammalia",
      preferred_common_name: "Mårer",
      english_common_name: "Mustelids",
      matched_term: "Weasels, Otters, and Badgers",
      default_photo: null,
    },
    {
      id: 846193,
      name: "Melinae",
      rank: "subfamily",
      iconic_taxon_name: "Mammalia",
      preferred_common_name: null,
      english_common_name: "Eurasian and Hog Badgers",
      matched_term: "Eurasian and Hog Badgers",
      default_photo: null,
    },
  ],
};

const fox = {
  total_results: 9,
  results: [
    {
      id: 42069,
      name: "Vulpes vulpes",
      rank: "species",
      iconic_taxon_name: "Mammalia",
      preferred_common_name: "Ræv",
      english_common_name: "Red Fox",
      matched_term: "Ræv",
      default_photo: null,
    },
    {
      id: 42054,
      name: "Vulpes",
      rank: "genus",
      iconic_taxon_name: "Mammalia",
      preferred_common_name: "Egentlige ræve",
      english_common_name: "Typical Foxes",
      matched_term: "Egentlige ræve",
      default_photo: null,
    },
    {
      id: 9156,
      name: "Passerella iliaca",
      rank: "species",
      iconic_taxon_name: "Aves",
      preferred_common_name: "Rævespurv",
      english_common_name: "Fox Sparrow",
      matched_term: "Rævespurv",
      default_photo: null,
    },
  ],
};

describe("iNaturalist taxon autocomplete", () => {
  it("asks for active mammals and birds with Danish names", () => {
    const url = inaturalistAutocompleteUrl("grævling");
    expect(url.origin).toBe("https://api.inaturalist.org");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: "grævling",
      taxon_id: "40151,3",
      is_active: "true",
      per_page: "10",
      locale: "da",
    });
  });

  it("maps names, ranks and only Creative Commons photos", () => {
    const candidates = mapInaturalistAutocomplete(badger);
    expect(candidates.map((candidate) => candidate.scientificName)).toEqual([
      "Meles meles",
      "Taxidea taxus",
      "Mustelidae",
    ]);
    expect(candidates[0]).toEqual({
      inaturalistId: 855297,
      scientificName: "Meles meles",
      rank: "species",
      className: "Mammalia",
      // The collection writes common names in sentence case.
      englishName: "European badger",
      danishName: "Grævling",
      matchedTerm: "Badger",
      photo: {
        url: "https://inaturalist-open-data.s3.amazonaws.com/photos/172054371/square.jpg",
        attribution: "(c) caroline legg, some rights reserved (CC BY)",
        licence: "CC-BY",
      },
    });
    // All rights reserved: no photo.
    expect(candidates[1]!.photo).toBeNull();
    expect(candidates[2]!.rank).toBe("family");
  });

  it("finds animals by Danish name, including birds", () => {
    const candidates = mapInaturalistAutocomplete(fox);
    expect(
      candidates.map((candidate) => [
        candidate.scientificName,
        candidate.rank,
        candidate.className,
        candidate.danishName,
      ]),
    ).toEqual([
      ["Vulpes vulpes", "species", "Mammalia", "Ræv"],
      ["Vulpes", "genus", "Mammalia", "Egentlige ræve"],
      ["Passerella iliaca", "species", "Aves", "Rævespurv"],
    ]);
  });

  it("skips malformed entries and unexpected responses", () => {
    expect(mapInaturalistAutocomplete(null)).toEqual([]);
    expect(mapInaturalistAutocomplete({ results: "x" })).toEqual([]);
    expect(
      mapInaturalistAutocomplete({
        total_results: 2,
        results: [
          { id: "x" },
          {
            id: 1,
            name: "Anura",
            rank: "order",
            iconic_taxon_name: "Amphibia",
          },
        ],
      }),
    ).toEqual([]);
  });
});
