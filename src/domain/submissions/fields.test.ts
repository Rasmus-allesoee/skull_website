import { describe, expect, it } from "vitest";

import {
  collectionFoxAnswers,
  communityCrowAnswers,
} from "../../../tests/fixtures/submissions/answers";
import { applicableFields, assessCompleteness, fieldRegistry } from "./fields";
import type { FieldContext } from "./fields";

const context = (overrides: Partial<FieldContext> = {}): FieldContext => ({
  answers: {},
  mode: "hosted",
  profile: null,
  ...overrides,
});

describe("field registry", () => {
  it("has unique IDs and the ten required answers of OD3", () => {
    const ids = fieldRegistry.map((field) => field.id);
    expect(new Set(ids).size).toBe(ids.length);
    const required = applicableFields(
      context({ answers: collectionFoxAnswers() }),
    )
      .filter((field) => field.tier === "required")
      .map((field) => field.id);
    expect(required).toEqual([
      "identification.taxon",
      "identification.confidence",
      "photos.lateral",
      "photos.lateral.orientation",
      "measurements.values.skull_length_mm",
      "biology.condition",
      "location.country",
      "credit.name",
      "contact.email",
      "consents.photos",
      "consents.licence",
      "consents.possession",
      "consents.not_human",
      "consents.privacy",
    ]);
  });

  it("asks profile-specific questions only for their class", () => {
    const ids = (profile: FieldContext["profile"]) =>
      applicableFields(context({ profile })).map((field) => field.id);
    expect(ids("mammal")).toContain("biology.missing_teeth_count");
    expect(ids("mammal")).toContain("measurements.values.skull_width_mm");
    expect(ids("mammal")).not.toContain("measurements.values.bill_length_mm");
    expect(ids("bird")).toContain("measurements.values.bill_length_mm");
    expect(ids("bird")).not.toContain("biology.missing_teeth_count");
    expect(ids(null)).toContain("measurements.values.bill_length_mm");
  });

  it("asks for email only in hosted mode and orientation only after a lateral photo", () => {
    const ids = (overrides: Partial<FieldContext>) =>
      applicableFields(context(overrides)).map((field) => field.id);
    expect(ids({ mode: "package" })).not.toContain("contact.email");
    expect(ids({})).not.toContain("photos.lateral.orientation");
    expect(ids({ answers: collectionFoxAnswers() })).toContain(
      "photos.lateral.orientation",
    );
  });
});

describe("completeness meter", () => {
  it("is incomplete until every required answer is given", () => {
    expect(assessCompleteness(context()).level).toBe("incomplete");
  });

  it("grades recommended answers as basic, good or excellent", () => {
    const crow = assessCompleteness(
      context({
        answers: communityCrowAnswers(),
        mode: "package",
        profile: "bird",
      }),
    );
    expect(crow.required.done).toBe(crow.required.total);
    expect(crow.level).toBe("basic");

    const fox = assessCompleteness(
      context({
        answers: collectionFoxAnswers(),
        mode: "package",
        profile: "mammal",
      }),
    );
    expect(fox.recommended).toEqual({ done: 9, total: 11 });
    expect(fox.level).toBe("good");

    const answers = collectionFoxAnswers();
    answers.photos!.oblique = answers.photos!.dorsal!;
    answers.photos!.ventral = answers.photos!.dorsal!;
    const complete = assessCompleteness(
      context({ answers, mode: "package", profile: "mammal" }),
    );
    expect(complete.level).toBe("excellent");
    expect(complete.steps.find((step) => step.step === 2)?.recommended).toEqual(
      {
        done: 5,
        total: 5,
      },
    );
  });
});
