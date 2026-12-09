/**
 * The collection writes common names in sentence case ("Red fox", "Harbour
 * seal", "Eurasian oystercatcher"). iNaturalist and the IOC bird list write
 * them in title case ("Harbour Porpoise"), so names from those sources are
 * converted before they are shown or stored.
 *
 * Only a name in which every word is capitalized is converted; a name already
 * in sentence case is kept as written, apart from its first letter. The
 * conversion keeps a word capitalized when it is a possessive ("Daubenton's
 * bat"), an abbreviation, or one of the place adjectives below ("Lesser
 * Egyptian jerboa"). A curator still reviews every new taxon's names.
 */
const properWords = new Set([
  "African",
  "Alaskan",
  "Alpine",
  "Amazonian",
  "American",
  "Amur",
  "Andean",
  "Antarctic",
  "Arabian",
  "Arctic",
  "Asian",
  "Atlantic",
  "Australian",
  "Azores",
  "Balearic",
  "Balkan",
  "Baltic",
  "Barbary",
  "Bornean",
  "Brazilian",
  "Californian",
  "Canada",
  "Canadian",
  "Carpathian",
  "Caspian",
  "Caucasian",
  "Chinese",
  "Corsican",
  "Cretan",
  "Cyprus",
  "Egyptian",
  "Ethiopian",
  "Eurasian",
  "European",
  "Faroese",
  "Galapagos",
  "Greenland",
  "Hawaiian",
  "Himalayan",
  "Iberian",
  "Iceland",
  "Indian",
  "Irish",
  "Italian",
  "Japanese",
  "Javan",
  "Madagascar",
  "Malagasy",
  "Malayan",
  "Mediterranean",
  "Mexican",
  "Mongolian",
  "Nile",
  "Norwegian",
  "Pacific",
  "Patagonian",
  "Persian",
  "Philippine",
  "Pyrenean",
  "Russian",
  "Sardinian",
  "Scottish",
  "Siberian",
  "Spanish",
  "Sumatran",
  "Syrian",
  "Tibetan",
  "Turkish",
  "Ussuri",
]);

function keepsCapital(part: string): boolean {
  return (
    /['’]/.test(part) ||
    (part.length > 1 && part === part.toLocaleUpperCase("en")) ||
    properWords.has(part)
  );
}

function lowerFirst(part: string): string {
  return keepsCapital(part)
    ? part
    : `${part.charAt(0).toLocaleLowerCase("en")}${part.slice(1)}`;
}

/** A common name in the collection's sentence case, or null when empty. */
export function collectionCommonName(
  name: string | null | undefined,
): string | null {
  const text = name?.trim().replace(/\s+/g, " ") ?? "";
  if (text === "") return null;
  const words = text.split(" ");
  const titleCase =
    words.length > 1 &&
    words.every((word) => /^\p{Lu}/u.test(word.replace(/^\P{L}+/u, "")));
  const converted = titleCase
    ? words.map((word, wordIndex) =>
        word
          .split("-")
          .map((part, partIndex) =>
            wordIndex === 0 && partIndex === 0 ? part : lowerFirst(part),
          )
          .join("-"),
      )
    : words;
  const [first = "", ...rest] = converted;
  return [
    `${first.charAt(0).toLocaleUpperCase("en")}${first.slice(1)}`,
    ...rest,
  ].join(" ");
}
