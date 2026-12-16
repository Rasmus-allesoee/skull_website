import type { SpecimenCardRecord } from "@/domain/catalog/queries";
import { countryName } from "@/domain/vocabulary/countries";
import type { MapState } from "./mapState";

type Location = SpecimenCardRecord["specimen"]["location"];
export type Place = Pick<MapState, "country" | "locality">;
export type PlaceOption = Place & { label: string; count: number };

export function matchesPlace({ countryCode, label }: Location, place: Place) {
  return (
    (!place.country || countryCode === place.country) &&
    (!place.locality || label === place.locality)
  );
}

// Countries come only from recorded codes. Never infer a country from a
// label or reverse-geocode a public point, which may have been generalized.
export function placeOptions(cards: SpecimenCardRecord[]) {
  const groups = new Map<string, PlaceOption>();
  function add(country: string | null, locality: string | null, label: string) {
    const key = JSON.stringify([country, locality]);
    const entry = groups.get(key);
    if (entry) entry.count++;
    else groups.set(key, { country, locality, label, count: 1 });
  }
  for (const {
    specimen: {
      location: { countryCode, label },
    },
  } of cards) {
    if (countryCode) add(countryCode, null, countryName(countryCode));
    if (label) add(countryCode, label, label);
  }
  return Array.from(groups.values()).sort(
    (a, b) =>
      Number(!!a.locality) - Number(!!b.locality) ||
      a.label.localeCompare(b.label, "en"),
  );
}
function fold(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ø", "o")
    .replaceAll("æ", "ae");
}
export function searchPlaces(options: PlaceOption[], query: string) {
  const text = fold(query.trim());
  return options.filter(
    (option) =>
      fold(option.label).includes(text) || fold(option.country ?? "") === text,
  );
}
