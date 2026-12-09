import { submissionIdPattern } from "@/domain/content/vocabulary";

/** Crockford base-32: digits and letters without I, L, O and U. */
const crockford = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export type RandomBytes = (length: number) => Uint8Array;

const defaultRandomBytes: RandomBytes = (length) =>
  globalThis.crypto.getRandomValues(new Uint8Array(length));

/**
 * A new `SUB-` identifier: ten Crockford base-32 characters, 50 random bits.
 * It names a submission in links and the review repository; it grants no
 * access on its own (status links carry a signed token).
 */
export function generateSubmissionId(
  randomBytes: RandomBytes = defaultRandomBytes,
): string {
  const bytes = randomBytes(10);
  let id = "SUB-";
  for (let index = 0; index < 10; index += 1) {
    id += crockford[(bytes[index] ?? 0) & 31];
  }
  return id;
}

/** Accepts lower case and the look-alikes I, L (as 1) and O (as 0), per Crockford. */
export function normalizeSubmissionId(input: string): string | null {
  const compact = input
    .trim()
    .toUpperCase()
    .replace(/^SUB-?/, "");
  const normalized = compact
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0")
    .replace(/-/g, "");
  const id = `SUB-${normalized}`;
  return submissionIdPattern.test(id) ? id : null;
}

/**
 * The next unused stable ID after every existing or reserved one, such as
 * `TAX-0016`. IDs are never reused, so gaps stay gaps. Callers pass IDs from
 * `main` and from open ingest branches (plan section 8.3).
 */
export function nextStableId(
  prefix: "TAX" | "SPEC",
  existing: Iterable<string>,
): string {
  const pattern = new RegExp(`^${prefix}-(\\d{4,})$`);
  let highest = 0;
  for (const id of existing) {
    const match = pattern.exec(id);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `${prefix}-${String(highest + 1).padStart(4, "0")}`;
}

const transliterations: Record<string, string> = {
  æ: "ae",
  ø: "o",
  å: "a",
  ß: "ss",
  œ: "oe",
  ð: "d",
  þ: "th",
  ł: "l",
};

/** A URL slug: lower-case ASCII words joined by hyphens. */
export function slugify(value: string): string {
  return value
    .toLocaleLowerCase("en")
    .replace(/[æøåßœðþł]/g, (letter) => transliterations[letter] ?? letter)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
