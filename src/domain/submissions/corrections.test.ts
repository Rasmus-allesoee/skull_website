import { describe, expect, it } from "vitest";
import {
  specimenSourceSchema,
  taxonSourceSchema,
  type SpecimenSource,
} from "@/domain/content/sources";
import {
  proposal,
  today,
  communityLynxAnswers,
} from "../../../tests/fixtures/submissions/answers";
import {
  loadTaxonSources,
  loadSpecimenSources,
  loadMediaSources,
  rulesConfig,
} from "../../../tests/fixtures/submissions/repository";
import { correctionBase } from "./correctionBase";
import { ingestProposal, type IngestContext } from "./ingest";
import { factChanges } from "./corrections";
import type { SubmissionAnswers } from "./schema";

function setup() {
  return {
    taxa: loadTaxonSources({ baseline: true }),
    specimens: loadSpecimenSources({ baseline: true }),
    media: loadMediaSources(),
    config: rulesConfig,
    today,
  };
}
function edit(record: SpecimenSource): SubmissionAnswers {
  const { answers, ...base } = correctionBase(record);
  return {
    ...answers,
    correction: {
      specimen_id: base.specimen_id,
      base_sha256: base.base_sha256,
      reason: "Confirmed against the original field notes.",
    },
    consents: { privacy: true, licence: true },
  };
}
function move(ctx: IngestContext, id: string, to: string) {
  const answers = edit(ctx.specimens.find((s) => s.specimen_id === id)!);
  answers.identification = {
    taxon: { kind: "collection", taxon_id: to },
    confidence: "high",
  };
  return proposal(answers, { replacement_label: "reviewed-9" });
}
describe("corrections", () => {
  it("round trips every published record without fabricating a new credit, pin or upload", () => {
    const ctx = {
      ...setup(),
      taxa: loadTaxonSources(),
      specimens: loadSpecimenSources(),
    };
    for (const source of ctx.specimens.filter(
      (s) => s.publication_status === "published",
    )) {
      const a = edit(source);
      expect(factChanges(correctionBase(source).answers, a)).toEqual([]);
      a.location = { ...a.location, story: "Updated collection history." };
      const p = proposal(a);
      p.submission_id = "SUB-0000000000";
      const result = ingestProposal(p, ctx);
      expect(result.photos).toEqual([]);
      expect(result.files).toHaveLength(1);
      expect(JSON.parse(result.files[0]!.contents)).toEqual({
        ...source,
        collection_history: "Updated collection history.",
        correction_ids: [...(source.correction_ids ?? []), p.submission_id],
      });
    }
  });
  it("keeps the original source and protects the pin when the owner corrects a community skull", () => {
    const ctx = setup();
    const source = ctx.specimens.find((s) => s.specimen_id === "SPEC-0003")!;
    Object.assign(source, {
      record_source: "community",
      submission_id: "SUB-0000000001",
      contributor_credit: "Example",
      data_rights: "contributor_licence_v1",
      media_rights: "contributor_licence_v1",
    });
    const answers = edit(source);
    answers.location = {
      ...answers.location,
      story: "Updated collection history.",
    };
    const p = proposal(answers, {
      record_source: "collection",
      iucn_category: "EN",
    });
    const result = ingestProposal(p, ctx);
    const changed = specimenSourceSchema.parse(
      JSON.parse(result.files[0]!.contents),
    );
    expect(changed).toMatchObject({
      record_source: "community",
      submission_id: source.submission_id,
      contributor_credit: "Example",
      media_rights: "contributor_licence_v1",
      coordinate_generalization: "threatened_species",
      coordinate_uncertainty_m: 10000,
    });
    const second = edit(changed);
    second.location!.point!.latitude += 0.1;
    ctx.specimens = ctx.specimens.map((s) => (s === source ? changed : s));
    const retry = proposal(second);
    retry.submission_id = "SUB-0000000002";
    expect(() => ingestProposal(retry, ctx)).toThrow(/protected/);
  });
  it("refuses stale, empty, credit and media changes", () => {
    const ctx = setup(),
      source = ctx.specimens[0]!;
    const a = edit(source);
    expect(() => ingestProposal(proposal(a), ctx)).toThrow(/at least one fact/);
    a.location = { ...a.location, story: "Changed" };
    expect(() =>
      ingestProposal(proposal({ ...a, credit: { name: "Other" } }), ctx),
    ).toThrow(/cannot replace/);
    expect(() => ingestProposal(proposal({ ...a, photos: {} }), ctx)).toThrow(
      /cannot replace/,
    );
    source.collection_history = "Another change";
    expect(() => ingestProposal(proposal(a), ctx)).toThrow(/has changed/);
  });
  it("moves an existing skull, archives the empty taxon and can return without a loop", () => {
    const ctx = setup();
    const p = move(ctx, "SPEC-0003", "TAX-0001");
    const result = ingestProposal(p, ctx);
    expect(result.specimenId).toBe("SPEC-0003");
    expect(result.photos).toEqual([]);
    for (const file of result.files) {
      const data = JSON.parse(file.contents);
      if (file.path.includes("/taxa/")) {
        expect(data.publication_status).toBe("archived");
        ctx.taxa = ctx.taxa.map((t) =>
          t.taxon_id === data.taxon_id ? taxonSourceSchema.parse(data) : t,
        );
      } else if (file.path.includes("/specimens/")) {
        expect(data.previous_taxon_ids).toEqual(["TAX-0003"]);
        ctx.specimens = ctx.specimens.map((s) =>
          s.specimen_id === data.specimen_id
            ? specimenSourceSchema.parse(data)
            : s,
        );
      } else expect(data.assets[0].alt).not.toContain("domestic cat");
    }
    expect(() => ingestProposal(p, ctx)).toThrow(/already been published/);
    const back = move(ctx, "SPEC-0003", "TAX-0003");
    back.submission_id = "SUB-0000000009";
    const restored = ingestProposal(back, ctx);
    const records = restored.files.map((file) => JSON.parse(file.contents));
    expect(
      records.find((r) => r.specimen_id && r.taxon_id).previous_taxon_ids,
    ).toEqual(["TAX-0001"]);
    expect(records.find((r) => r.default_specimen_id)).toMatchObject({
      taxon_id: "TAX-0003",
      publication_status: "published",
      default_specimen_id: "SPEC-0003",
    });
  });
  it("reassigns the old default and creates a new taxon without issuing a new specimen ID", () => {
    const ctx = setup();
    const group = ctx.taxa.find(
      (t) =>
        t.class_name === "Mammalia" &&
        ctx.specimens.filter(
          (s) =>
            s.taxon_id === t.taxon_id && s.publication_status === "published",
        ).length > 1,
    )!;
    const source = ctx.specimens.find(
      (s) => s.specimen_id === group.default_specimen_id,
    )!;
    const a = edit(source);
    a.identification = communityLynxAnswers().identification;
    const result = ingestProposal(proposal(a), ctx);
    expect(result.newTaxon).toBe(true);
    const taxa = result.files
      .filter((f) => f.path.includes("/taxa/"))
      .map((f) => JSON.parse(f.contents));
    expect(
      taxa.find((t) => t.taxon_id === group.taxon_id).default_specimen_id,
    ).not.toBe(source.specimen_id);
    expect(
      taxa.find((t) => t.taxon_id !== group.taxon_id).default_specimen_id,
    ).toBe(source.specimen_id);
  });
});
