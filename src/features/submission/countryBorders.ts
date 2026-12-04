import { countryBorderSchema } from "@/domain/submissions/borders";
import type { CountryBorder } from "@/domain/submissions/borders";

/**
 * The chosen country's border for LOC-OUTSIDE (plan section 5.6). Each code
 * is fetched once from the content build's per-country files and shared
 * through a small external store, so the form re-evaluates when it
 * arrives. A failed or missing file leaves that country unchecked here;
 * ingest checks every country again.
 */
type Entry = CountryBorder | "loading" | "missing";

const cache = new Map<string, Entry>();
const listeners = new Set<() => void>();

export function subscribeCountryBorders(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The loaded border; the same object every time, as a store snapshot must be. */
export function loadedCountryBorder(
  code: string | undefined,
): CountryBorder | undefined {
  const entry = code ? cache.get(code) : undefined;
  return typeof entry === "object" ? entry : undefined;
}

export function loadCountryBorder(code: string): void {
  if (!/^[A-Z]{2}$/.test(code) || cache.has(code)) return;
  cache.set(code, "loading");
  const settle = (entry: Entry) => {
    cache.set(code, entry);
    for (const listener of listeners) listener();
  };
  fetch(`/generated/country-borders/${code}.json`)
    .then((response) => (response.ok ? response.json() : null))
    .then((json: unknown) => {
      const parsed = countryBorderSchema.safeParse(json);
      settle(parsed.success ? parsed.data : "missing");
    })
    .catch(() => settle("missing"));
}
