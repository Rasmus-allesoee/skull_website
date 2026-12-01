# ADR 0017: Per-record canonical sources

- **Status:** Accepted. The owner approved it on 2026-12-01 as proposal P1 of [the specimen submission plan](../plans/specimen-submission-system.md).
- **Date:** 2026-12-01.
- **Owners:** Project maintainer.
- **Supersedes:** the source-format part of [ADR 0002](0002-csv-mdx-content-compilation.md). ADR 0002's compiler, MDX and build boundaries are unchanged.

## Context

ADR 0002 kept taxa and specimens in two linked CSVs because the curator edited a spreadsheet. Two of its review triggers have now fired:

- Contributions require a moderation state machine. The owner approved a reviewed submission system ([ADR 0016](0016-reviewed-community-specimen-submissions.md)).
- Automated ingestion will add records in parallel.

With the submission form, nobody edits the files by hand any more. Instead, an ingest step writes them, and a person reviews the diff. Two shared CSV files would make every automated addition touch the same lines. They would also put a row of nearly 100 columns in each review diff and pad each specimen with 27 status columns, most of them `not_applicable`. Contributor text would end up in quoted multi-line cells, which ADR 0002 itself discourages.

## Decision

1. Each taxon is one file, `content/taxa/{taxon-id}.json`, and each specimen is one file, `content/specimens/{specimen-id}.json`. The filename must equal the record's immutable ID.
2. A file states only what is recorded. An omitted field compiles to its documented missing value: `not_recorded`, `unknown`, `not_applicable`, `false`, an empty list or null. A file never states such a default explicitly, so every record has exactly one canonical form.
3. Values are typed. Numbers are JSON numbers, lists are arrays and booleans are booleans. Free text is non-empty and unpadded.
4. Recorded measurements live in a `measurements` object as `{ "value": n, "status": "measured" | "approximate" }`. The linked taxon's class profile decides whether an omitted measurement is `not_recorded` or `not_applicable`. Preparation facts live in a `preparation` object, and the methods decide when a duration is not applicable. A date's format states its precision.
5. The loader converts each file to the flat canonical field map that the compiler, the invalid fixtures and the spreadsheet export share. The compiler's typed records, validation rules and generated artifacts are unchanged.
6. The serializer writes keys in schema order and formats files exactly as Prettier does. A unit test checks that every committed file is already in this form.
7. `pnpm content:table` writes read-only spreadsheet views to ignored `.generated/tables/`. They are never imported back.
8. The schema-8 additions travel with the format change: community provenance, specimen-level identification, the contributor licence, `purchase`, and photo cut-out provenance and quality.

## Consequences

### Positive

- Automated additions create new files and never conflict with each other.
- A review shows one readable record per file, with only the fields that carry information.
- Withdrawing a record deletes one file.
- Class-specific measurements no longer need explicit `not_applicable` padding. A measurement recorded outside its profile still fails validation.
- The `species_name` + `specimen_id_raw` crosswalk from [ADR 0006](0006-curator-facing-specimen-crosswalk.md) survives as optional fields. They remain unique together when present and are never used publicly.

### Costs and constraints

- The owner can no longer edit a spreadsheet in place. They browse the generated tables and change records through the submission form or by editing JSON.
- The migration had to be proven loss-free. The compiled collection, media manifest, search index and map records of v1.2.0 match exactly, apart from the schema-8 fields (project status section 0.44).
- `species_name` and `specimen_id_raw` are optional for new records, because the form has no legacy spreadsheet label to carry.

## Alternatives considered

- **Keep the two CSVs:** the cheapest migration, but ingests must be strictly serialized, every review diff stays unreadable, and multi-line contributor text needs quoting.
- **YAML per record:** more readable, but implicit typing turns values such as the country code `NO` into `false` with YAML 1.1 parsers. All other declarations in the repository are JSON.
- **A database:** rejected in ADR 0016 for the same reasons as in ADR 0002.

## Review triggers

- A curator again needs bulk in-place editing that the form and the generated tables cannot serve.
- Record counts make per-file loading measurably slow in builds.
