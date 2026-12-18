import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import { getCollection } from "@/data/collection";
import { ValidationError } from "@/domain/content/types";
import { pointPrecisionChoices } from "@/domain/vocabulary/choices";
import type { MediaAsset } from "@/domain/content/types";

import {
  collectionFoxAnswers,
  communityCrowAnswers,
  communityGullAnswers,
  communityLynxAnswers,
  lynxMatch,
  photo,
  proposal,
  today,
} from "../../../tests/fixtures/submissions/answers";
import { answersFromRecord } from "../../../tests/fixtures/submissions/records";
import {
  loadCountryBorders,
  compileWithIngest,
  loadMediaSources,
  loadSpecimenSources,
  loadTaxonSources,
  rulesConfig,
} from "../../../tests/fixtures/submissions/repository";
import { altName, durationInUnit, IngestError, ingestProposal } from "./ingest";
import type { IngestContext, IngestResult } from "./ingest";
import { buildReferenceRanges } from "./plausibility";
import type { PublishedPhotoFingerprints } from "./rules/types";
import type { Proposal } from "./schema";

const goldenRoot = path.join(
  process.cwd(),
  "tests/fixtures/submissions/ingest",
);

/** The golden baseline collection, so new specimens never shift IDs. */
let context: IngestContext;
/** The collection as it is now. */
let liveContext: IngestContext;

beforeAll(() => {
  const shared = {
    today,
    config: rulesConfig,
    ranges: buildReferenceRanges(getCollection()),
    borders: loadCountryBorders(),
  };
  context = {
    ...shared,
    taxa: loadTaxonSources({ baseline: true }),
    specimens: loadSpecimenSources({ baseline: true }),
  };
  liveContext = {
    ...shared,
    taxa: loadTaxonSources(),
    specimens: loadSpecimenSources(),
  };
});

/**
 * Golden cases: each output file must equal the committed file byte for
 * byte. Regenerate deliberately with `UPDATE_GOLDEN=1 pnpm test` and review
 * the diff.
 */
const goldenCases: Record<string, () => Proposal> = {
  "collection-mammal-existing-taxon": () =>
    proposal(collectionFoxAnswers(), { record_source: "collection" }),
  "community-mammal-new-species": () => proposal(communityLynxAnswers()),
  "community-bird-new-genus": () => proposal(communityCrowAnswers()),
  // P7: an exact pin for a threatened species, published generalized.
  "community-mammal-threatened": () => {
    const answers = communityLynxAnswers();
    answers.location!.point = {
      latitude: 63.2457,
      longitude: 14.6312,
      precision: "exact",
    };
    return proposal(answers, { iucn_category: "EN" });
  },
  "community-bird-family": () =>
    proposal(communityGullAnswers(), {
      identified_by_curator: true,
      confidence: "medium",
      non_standard_views: ["lateral"],
      new_taxon: { english_name: "Gull or tern" },
    }),
};

function expectGolden(name: string, result: IngestResult) {
  const directory = path.join(goldenRoot, name);
  if (process.env.UPDATE_GOLDEN) {
    for (const file of result.files) {
      const target = path.join(directory, file.path);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, file.contents);
    }
  }
  for (const file of result.files) {
    expect(file.contents, file.path).toBe(
      readFileSync(path.join(directory, file.path), "utf8"),
    );
  }
}

describe("ingest golden cases", () => {
  for (const [name, build] of Object.entries(goldenCases)) {
    it(`${name} matches its golden files and compiles`, () => {
      const result = ingestProposal(build(), context);
      expectGolden(name, result);
      expect(ingestProposal(build(), context)).toEqual(result);
      const { collection } = compileWithIngest(result.files, {
        baseline: true,
      });
      expect(
        collection.specimens.find(
          (specimen) => specimen.specimenId === result.specimenId,
        )?.publicationStatus,
      ).toBe("published");
    });
  }

  it("links an existing taxon and writes only the specimen and its media", () => {
    const result = ingestProposal(
      goldenCases["collection-mammal-existing-taxon"]!(),
      context,
    );
    expect(result).toEqual(
      expect.objectContaining({
        specimenId: "SPEC-0019",
        taxonId: "TAX-0015",
        newTaxon: false,
      }),
    );
    expect(result.files.map((file) => file.path)).toEqual([
      "content/media/SPEC-0019.json",
      "content/specimens/SPEC-0019.json",
    ]);
    expect(result.photos.map((entry) => entry.target)).toEqual([
      "SPEC-0019__lateral",
      "SPEC-0019__frontal",
      "SPEC-0019__dorsal",
      "SPEC-0019__mandible-dorsal",
    ]);
  });

  it("creates new species, genus and family taxa with fixed slug conventions", () => {
    const paths = (name: string) =>
      ingestProposal(goldenCases[name]!(), context).files.map(
        (file) => file.path,
      );
    expect(paths("community-mammal-new-species")).toEqual([
      "content/media/SPEC-0019.json",
      "content/specimens/SPEC-0019.json",
      "content/taxa/TAX-0016.json",
      "content/taxonomy/snapshots/GBIF-2026-12-01-TAX-0016.json",
    ]);
    const slug = (name: string) =>
      JSON.parse(
        ingestProposal(goldenCases[name]!(), context).files.find((file) =>
          file.path.startsWith("content/taxa/"),
        )!.contents,
      ).slug;
    expect(slug("community-mammal-new-species")).toBe("eurasian-lynx");
    expect(slug("community-bird-new-genus")).toBe("corvus-sp");
    expect(slug("community-bird-family")).toBe("laridae-indet");
  });

  it("allocates IDs after every existing and reserved ID", () => {
    const result = ingestProposal(proposal(communityLynxAnswers()), {
      ...context,
      reservedIds: ["SPEC-0020", "TAX-0031"],
    });
    expect(result.specimenId).toBe("SPEC-0021");
    expect(result.taxonId).toBe("TAX-0032");
  });

  it("links a GBIF match to the existing taxon instead of duplicating it", () => {
    const answers = communityLynxAnswers();
    answers.identification!.taxon = {
      ...lynxMatch,
      match: {
        ...lynxMatch.match,
        usage_key: 5219243,
        canonical_name: "Vulpes vulpes",
        scientific_name: "Vulpes vulpes (Linnaeus, 1758)",
        genus: "Vulpes",
        family: "Canidae",
        species: "Vulpes vulpes",
      },
      entered_name: undefined,
    };
    const result = ingestProposal(proposal(answers), context);
    expect(result.newTaxon).toBe(false);
    expect(result.taxonId).toBe("TAX-0015");
  });

  it("applies the curator's taxon override from the review", () => {
    const result = ingestProposal(
      proposal(
        {
          ...communityGullAnswers(),
          identification: {
            taxon: {
              kind: "unmatched",
              scientific_name: "Larus argentatus",
              family_name: "Laridae",
              class_name: "Aves",
            },
            confidence: "medium",
          },
        },
        { taxon: { kind: "collection", taxon_id: "TAX-0006" } },
      ),
      context,
    );
    expect(result.taxonId).toBe("TAX-0006");
    const specimen = JSON.parse(
      result.files.find((file) => file.path.startsWith("content/specimens/"))!
        .contents,
    );
    expect(specimen.species_name).toBe("Larus sp.");
  });
});

describe("threatened species (P7)", () => {
  const specimenOf = (value: Proposal) =>
    JSON.parse(
      ingestProposal(value, context).files.find((file) =>
        file.path.startsWith("content/specimens/"),
      )!.contents,
    );

  it("publishes a community location at about 10 km, labelled", () => {
    const answers = communityLynxAnswers();
    answers.location!.point = {
      latitude: 63.2457,
      longitude: 14.6312,
      precision: "exact",
    };
    const specimen = specimenOf(proposal(answers, { iucn_category: "EN" }));
    expect(specimen).toMatchObject({
      latitude: 63.25,
      coordinate_precision: "approximate",
      coordinate_uncertainty_m: 10000,
      coordinate_generalization: "threatened_species",
    });
    expect(specimen.longitude).not.toBe(14.6312);
    // A coarser radius the contributor chose stays.
    answers.location!.point.precision = "100km";
    expect(
      specimenOf(proposal(answers, { iucn_category: "VU" })),
    ).toMatchObject({
      coordinate_uncertainty_m: 100000,
      coordinate_generalization: "threatened_species",
    });
  });

  it("trusts GBIF's answer to the server, not the browser's", () => {
    const answers = communityLynxAnswers();
    answers.identification!.taxon = {
      ...lynxMatch,
      match: { ...lynxMatch.match, iucn_category: "EN" },
    };
    const specimen = specimenOf(proposal(answers, { iucn_category: "LC" }));
    expect(specimen.latitude).toBe(63.2);
    expect(specimen.coordinate_generalization).toBeUndefined();
  });

  it("leaves the owner's own specimens as recorded", () => {
    const specimen = specimenOf(
      proposal(collectionFoxAnswers(), {
        record_source: "collection",
        iucn_category: "EN",
      }),
    );
    expect(specimen.coordinate_generalization).toBeUndefined();
  });
});

describe("ingest refusals", () => {
  const refuses = (
    proposalValue: Proposal,
    message: RegExp,
    ingestContext = context,
  ) =>
    expect(() => ingestProposal(proposalValue, ingestContext)).toThrow(message);

  it("refuses a proposal with blocking findings and lists them", () => {
    const answers = communityLynxAnswers();
    delete answers.biology!.condition;
    try {
      ingestProposal(proposal(answers), context);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(IngestError);
      expect(
        (error as IngestError).findings.map((finding) => finding.rule),
      ).toEqual(["REQ-FIELD"]);
    }
  });

  it("refuses an unresolved name until the curator resolves it", () => {
    refuses(
      proposal({
        ...communityGullAnswers(),
        identification: {
          taxon: {
            kind: "unmatched",
            scientific_name: "Larus argentatus",
            family_name: "Laridae",
            class_name: "Aves",
          },
          confidence: "medium",
        },
      }),
      /was not found/,
    );
  });

  it("refuses a photo without transparency unless processing made a cut-out", () => {
    const answers = communityCrowAnswers();
    answers.photos!.lateral = photo("lateral", {
      orientation: "right",
      has_alpha: false,
      media_type: "image/jpeg",
      file: "photos/lateral.jpg",
    });
    refuses(proposal(answers), /no transparent background/);
    const result = ingestProposal(
      proposal(answers, { cutouts: { lateral: "birefnet-lite@1.0" } }),
      context,
    );
    const media = JSON.parse(
      result.files.find((file) => file.path.startsWith("content/media/"))!
        .contents,
    );
    expect(media.assets[0]).toEqual(
      expect.objectContaining({
        cutout_source: "automatic",
        cutout_method: "birefnet-lite@1.0",
      }),
    );
  });

  it("refuses a community location whose Red List status GBIF has not checked (P7)", () => {
    refuses(
      proposal(communityLynxAnswers(), { iucn_category: undefined }),
      /has not been checked with GBIF/,
    );
  });

  it("refuses a reviewed slug that is already used", () => {
    refuses(
      proposal(communityLynxAnswers(), { new_taxon: { slug: "red-fox" } }),
      /already used/,
    );
  });

  it("refuses a classification that conflicts with the collection", () => {
    const answers = communityLynxAnswers();
    answers.identification!.taxon = {
      ...lynxMatch,
      match: { ...lynxMatch.match, order: "Rodentia", family: "Canidae" },
    };
    refuses(
      proposal(answers),
      /GBIF places family Canidae in Rodentia, but the collection has it in Carnivora/,
    );
  });

  it("refuses a link to an unpublished taxon", () => {
    refuses(
      proposal(collectionFoxAnswers(), { record_source: "collection" }),
      /not published/,
      {
        ...context,
        taxa: context.taxa.map((taxon) =>
          taxon.taxon_id === "TAX-0015"
            ? { ...taxon, publication_status: "draft" as const }
            : taxon,
        ),
      },
    );
  });
});

describe("ingest of the published collection", () => {
  it("reproduces every published specimen from the answers that describe it", () => {
    const fingerprints = JSON.parse(
      readFileSync(
        path.join(
          process.cwd(),
          ".generated/submission-photo-fingerprints-v1.json",
        ),
        "utf8",
      ),
    ) as PublishedPhotoFingerprints;
    const assets = JSON.parse(
      readFileSync(
        path.join(process.cwd(), ".generated/media-manifest.json"),
        "utf8",
      ),
    ) as MediaAsset[];
    const declarations = new Map(
      loadMediaSources().map((source) => [source.specimen_id, source]),
    );
    const others = liveContext.specimens.filter(
      (specimen) => specimen.publication_status === "published",
    );
    expect(others.length).toBeGreaterThanOrEqual(19);

    for (const original of others) {
      const answers = answersFromRecord(
        original,
        declarations.get(original.specimen_id)!,
        assets,
        fingerprints,
      );
      const result = ingestProposal(
        proposal(answers, {
          record_source: original.record_source,
          ...(original.is_type_or_reference_specimen
            ? { reference_specimen: true }
            : {}),
        }),
        {
          ...liveContext,
          // As if newly submitted: the record and its photos are not yet published.
          specimens: liveContext.specimens.filter(
            (entry) => entry !== original,
          ),
          publishedPhotos: {
            ...fingerprints,
            photos: fingerprints.photos.filter(
              (entry) => entry.specimen_id !== original.specimen_id,
            ),
          },
        },
      );
      expect(result.evaluation.blocking, original.specimen_id).toEqual([]);
      // Every published point lies in or near its recorded country, and
      // every published skull's measurements match its photos' shape.
      expect(
        result.evaluation.findings.filter((finding) =>
          ["LOC-OUTSIDE", "MEAS-PHOTO"].includes(finding.rule),
        ),
        original.specimen_id,
      ).toEqual([]);

      const produced = JSON.parse(
        result.files.find((file) => file.path.startsWith("content/specimens/"))!
          .contents,
      );
      const expected: Record<string, unknown> = {
        ...original,
        specimen_id: result.specimenId,
        submission_id: produced.submission_id,
        uploaded_on: today,
      };
      // Not expressible in the form: legacy unassessed confidence, curated
      // public notes and references.
      if (!original.identification_confidence) {
        expected.identification_confidence = produced.identification_confidence;
      }
      // Replaying an original submission cannot reproduce later decisions.
      delete expected.correction_ids;
      delete expected.previous_taxon_ids;
      if (original.correction_ids)
        expected.identified_by = produced.identified_by;
      delete expected.public_notes;
      delete expected.source_references;
      // An exact point has no uncertainty radius in the form; one legacy
      // record states a radius of 0 m.
      if (
        original.coordinate_precision === "exact" &&
        original.coordinate_uncertainty_m === 0
      ) {
        delete expected.coordinate_uncertainty_m;
      }
      // The form's slider offers fixed radii; a legacy radius between them
      // (8 km) becomes the next coarser one.
      const radius = original.coordinate_uncertainty_m;
      if (
        original.coordinate_precision === "approximate" &&
        radius !== undefined
      ) {
        expected.coordinate_uncertainty_m = pointPrecisionChoices
          .map((choice) => choice.uncertaintyM)
          .find((stop) => stop !== null && stop >= radius);
      }
      expect(produced, original.specimen_id).toEqual(expected);
    }
  });
});

describe("cleaning times", () => {
  it("convert weeks and days exactly, and keep their status", () => {
    expect(durationInUnit({ value: 2, unit: "weeks" }, "days")).toEqual({
      value: 14,
      status: "measured",
    });
    expect(
      durationInUnit({ value: 1.5, unit: "weeks", approximate: true }, "days"),
    ).toEqual({ value: 10.5, status: "approximate" });
    expect(durationInUnit({ value: 2, unit: "days" }, "hours")).toEqual({
      value: 48,
      status: "measured",
    });
    expect(durationInUnit({ value: 36, unit: "hours" }, "hours")).toEqual({
      value: 36,
      status: "measured",
    });
  });

  it("record months as approximate whole days at the average month", () => {
    expect(durationInUnit({ value: 6, unit: "months" }, "days")).toEqual({
      value: 183,
      status: "approximate",
    });
    expect(durationInUnit({ value: 1, unit: "months" }, "days")).toEqual({
      value: 30,
      status: "approximate",
    });
  });

  it("refuse a unit the record cannot hold", () => {
    expect(() => durationInUnit({ value: 2, unit: "months" }, "hours")).toThrow(
      IngestError,
    );
  });
});

describe("alt text names", () => {
  it("keeps proper adjectives capitalized and lowers common names", () => {
    const taxon = {
      scientific_name: "Vulpes vulpes",
      identification_qualifier: "confirmed" as const,
      taxon_rank: "species" as const,
    };
    expect(altName({ ...taxon, english_name: "Red fox" })).toBe("red fox");
    expect(altName({ ...taxon, english_name: "European badger" })).toBe(
      "European badger",
    );
    expect(altName({ ...taxon, english_name: "Eurasian lynx" })).toBe(
      "Eurasian lynx",
    );
    expect(altName({ ...taxon, english_name: "Domestic cat" })).toBe(
      "domestic cat",
    );
    expect(altName({ ...taxon, english_name: "Arctic fox" })).toBe(
      "Arctic fox",
    );
    expect(
      altName({
        scientific_name: "Laridae",
        identification_qualifier: "indet",
        taxon_rank: "family",
      }),
    ).toBe("Laridae, genus undetermined");
  });
});

it("reports the compiler's diagnostics when output would not build", () => {
  const result = ingestProposal(proposal(communityCrowAnswers()), context);
  const broken = result.files.map((file) =>
    file.path.startsWith("content/specimens/")
      ? { ...file, contents: file.contents.replace('"Corvus sp."', '"Corvus"') }
      : file,
  );
  expect(() => compileWithIngest(broken, { baseline: true })).toThrow(
    ValidationError,
  );
});
