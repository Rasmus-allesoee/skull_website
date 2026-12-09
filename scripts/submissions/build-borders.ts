import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

import { unzipSync } from "fflate";

import {
  countryBordersFileSchema,
  type CountryBorder,
  type CountryBordersFile,
} from "../../src/domain/submissions/borders";
import { countryCodes } from "../../src/domain/vocabulary/countries";
import { buildCountryBorder } from "../lib/borders";
import { fromRepositoryRoot } from "../lib/paths";
import {
  readDbfRecords,
  readShapefilePolygons,
  type Ring,
} from "../lib/shapefile";

/**
 * `pnpm submissions:borders <ne_50m_admin_0_countries.zip>` — builds the
 * reviewed country borders for LOC-OUTSIDE (submission plan section 5.6)
 * from Natural Earth's public-domain 1:50m admin-0 countries, downloaded
 * from https://naciscdn.org/naturalearth/50m/cultural/ne_50m_admin_0_countries.zip
 * into an ignored folder such as `.staging/borders/`.
 *
 * Countries are keyed by `ISO_A2_EH` (Natural Earth's ISO code with its
 * de facto fixes, such as France and Norway). De facto areas without a code
 * join the state that claims them: Somaliland with Somalia and Northern
 * Cyprus with Cyprus, so a pin there never warns for either choice. The
 * disputed Siachen Glacier is left out. Rings are simplified with
 * Douglas–Peucker at `--tolerance-km` (default 3 km) and rounded to
 * `--decimals` places (default 2, about 1 km). Both stay far below the
 * 25 km buffer, and they keep the reviewed file near 0.5 MB: the 1:50m
 * source is already generalized, so a 1 km tolerance keeps 69% of its
 * vertices (1 MB) while 3 km keeps 39%.
 */

const usage =
  "Usage: pnpm submissions:borders <ne_50m_admin_0_countries.zip> [--tolerance-km 3] [--decimals 2]";
const sourceUrl =
  "https://naciscdn.org/naturalearth/50m/cultural/ne_50m_admin_0_countries.zip";
const claimedBy: Record<string, string> = { SOL: "SO", CYN: "CY" };
/**
 * Territories with their own ISO code that Natural Earth draws inside
 * another country's shape. Each was checked with a point in the territory
 * (2026-12-04): Cayenne, Saint-Denis, Basse-Terre, Fort-de-France and
 * Mamoudzou lie in France's shape, Longyearbyen in Norway's, Kralendijk in
 * the Netherlands', and the Cocos and Christmas Islands in Australia's.
 * Bouvet Island, Tokelau and the US Minor Outlying Islands are not in the
 * data, and Gibraltar falls inside Spain's shape, so those codes get no
 * border and never warn.
 */
const aliases: Record<string, string> = {
  BQ: "NL",
  CC: "AU",
  CX: "AU",
  GF: "FR",
  GP: "FR",
  MQ: "FR",
  RE: "FR",
  SJ: "NO",
  YT: "FR",
};

const argumentsList = process.argv.slice(2);
const option = (name: string) => {
  const index = argumentsList.indexOf(name);
  return index >= 0 ? argumentsList[index + 1] : undefined;
};
const zipPath = argumentsList.find(
  (argument, index) =>
    !argument.startsWith("--") &&
    !["--tolerance-km", "--decimals"].includes(argumentsList[index - 1] ?? ""),
);
const toleranceKm = Number(option("--tolerance-km") ?? 3);
const decimals = Number(option("--decimals") ?? 2);
if (
  !zipPath ||
  !(toleranceKm > 0) ||
  !Number.isInteger(decimals) ||
  decimals < 1 ||
  decimals > 7
) {
  console.error(usage);
  process.exit(1);
}

const zip = new Uint8Array(await readFile(zipPath));
const files = unzipSync(zip);
const entry = (suffix: string) => {
  const name = Object.keys(files).find((file) => file.endsWith(suffix));
  if (!name) throw new Error(`The archive has no ${suffix} file.`);
  return files[name]!;
};
const version = new TextDecoder().decode(entry(".VERSION.txt")).trim();
const polygons = readShapefilePolygons(entry(".shp"));
const attributes = readDbfRecords(entry(".dbf"));
if (polygons.length !== attributes.length) {
  throw new Error(
    `${polygons.length} shapes but ${attributes.length} attribute records.`,
  );
}

const known = new Set(countryCodes);
const ringsByCode = new Map<string, Ring[]>();
const skipped: string[] = [];
attributes.forEach((record, index) => {
  const code =
    record.ISO_A2_EH && record.ISO_A2_EH !== "-99"
      ? record.ISO_A2_EH
      : claimedBy[record.ADM0_A3 ?? ""];
  if (!code || !known.has(code)) {
    skipped.push(`${record.NAME} (${record.ADM0_A3})`);
    return;
  }
  ringsByCode.set(code, [
    ...(ringsByCode.get(code) ?? []),
    ...polygons[index]!,
  ]);
});

let sourceVertices = 0;
let keptVertices = 0;
const countries: Record<string, CountryBorder> = {};
for (const code of [...ringsByCode.keys()].sort()) {
  const rings = ringsByCode.get(code)!;
  sourceVertices += rings.reduce((sum, ring) => sum + ring.length, 0);
  const border = buildCountryBorder(rings, toleranceKm, decimals);
  keptVertices += border.rings.reduce((sum, ring) => sum + ring.length / 2, 0);
  countries[code] = border;
}

const file: CountryBordersFile = countryBordersFileSchema.parse({
  schema_version: 1,
  source: {
    name: "Natural Earth 1:50m Cultural Vectors, Admin 0 – Countries",
    version,
    url: sourceUrl,
    sha256: createHash("sha256").update(zip).digest("hex"),
    licence:
      "Public domain (https://www.naturalearthdata.com/about/terms-of-use/)",
  },
  simplification_km: toleranceKm,
  coordinate_decimals: decimals,
  countries,
  aliases,
});

// One country per line keeps the file reviewable and its diffs small.
const { countries: _countries, ...header } = file;
void _countries;
const lines = Object.entries(file.countries).map(
  ([code, border]) => `    ${JSON.stringify(code)}: ${JSON.stringify(border)}`,
);
const headerJson = JSON.stringify(header, null, 2).replace(/\n}$/, "");
const output = `${headerJson},\n  "countries": {\n${lines.join(",\n")}\n  }\n}\n`;
countryBordersFileSchema.parse(JSON.parse(output));
const target = fromRepositoryRoot(
  "content",
  "submissions",
  "country-borders.json",
);
await writeFile(target, output, "utf8");

const missing = countryCodes.filter(
  (code) => !countries[code] && !aliases[code],
);
console.log(
  `Wrote ${Object.keys(countries).length} countries (${keptVertices.toLocaleString("en")} of ${sourceVertices.toLocaleString("en")} vertices, ${(output.length / 1024).toFixed(0)} KB) from Natural Earth ${version}.`,
);
console.log(`Left out: ${skipped.join(", ") || "none"}.`);
console.log(
  `Codes without a Natural Earth polygon (no warning for them): ${missing.join(" ")}.`,
);
