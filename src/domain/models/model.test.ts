import { describe, expect, it } from "vitest";

import source from "../../../content/models/SPEC-0007.json";
import standalone from "../../../content/models/MODEL-0001.json";
import { getExhibit } from "../../data/collection";
import {
  calibrationScale,
  compileModel,
  modelSchema,
  orientModelPoint,
  resolveModelOrigin,
} from "./model";

describe("3D model contract", () => {
  it("binds both Home renders to the declared scan and permits a poster-only fallback", () => {
    expect(() =>
      modelSchema.parse({ ...source, field: standalone.field }),
    ).toThrow(/Field renders/);
    expect(
      modelSchema.parse({ ...source, field: undefined }).field,
    ).toBeUndefined();
  });
  it("keeps the reviewed anatomical midline parallel to the frontal camera plane", () => {
    const model = modelSchema.parse(source);
    const points = model.orientationReference!.landmarks.map((point) =>
      orientModelPoint(point, model.orientation),
    );
    expect(
      Math.max(...points.map((p) => p[2])) -
        Math.min(...points.map((p) => p[2])),
    ).toBeLessThan(1e-10);
    expect(() =>
      modelSchema.parse({ ...source, orientation: [0, 0, 0, 1] }),
    ).toThrow(/midline/);
    expect(() =>
      modelSchema.parse({
        ...source,
        orientationReference: {
          ...source.orientationReference,
          landmarks: [
            source.orientationReference!.landmarks[0],
            source.orientationReference!.landmarks[0],
            source.orientationReference!.landmarks[0],
          ],
        },
      }),
    ).toThrow(/non-collinear/);
  });
  it("keeps the pilot full quality and publishes only with verified delivery", () => {
    const model = modelSchema.parse(source);
    expect(model.publicationStatus).toBe("published");
    expect(model.delivery?.verifiedOrigin).toBe(
      "https://skull-collection-models.skull-collection.workers.dev",
    );
    expect(model.resources[0]?.bytes).toBe(19715188);
    expect(model.sourceHash).toBe(
      "87e91f734e73936ac506157fa235d941a112eda19b640b5ce55aa5414de9b5a4",
    );
    expect(model.resources[0]?.sha256).toBe(
      "f8fb66982ec2377df4afc3c1bcb5ee4089b4f1b63bf4aa149fee3178c81fd904",
    );
    expect(() => modelSchema.parse({ ...source, delivery: null })).toThrow(
      /verified HTTPS/,
    );
  });
  it.each([
    "../model.glb",
    "folder/../../model.glb",
    "https://example.com/model.glb",
    "folder\\model.glb",
    "model%2f.glb",
  ])("rejects unsafe resource path %s", (entry) => {
    expect(() => modelSchema.parse({ ...source, entry })).toThrow();
  });
  it("requires a declared entry, unique resources, and free-host size limits", () => {
    expect(() =>
      modelSchema.parse({ ...source, entry: "missing.glb" }),
    ).toThrow(/declared/);
    expect(() =>
      modelSchema.parse({
        ...source,
        resources: [...source.resources, ...source.resources],
      }),
    ).toThrow(/Duplicate/);
    expect(() =>
      modelSchema.parse({
        ...source,
        resources: [{ ...source.resources[0], bytes: 25 * 1024 * 1024 + 1 }],
      }),
    ).toThrow();
  });
  it("blocks KTX2 publication until a CSP-compatible transcoder is verified", () => {
    expect(() =>
      modelSchema.parse({
        ...source,
        publicationStatus: "published",
        requiredExtensions: [
          "KHR_draco_mesh_compression",
          "KHR_texture_basisu",
        ],
        delivery: {
          verifiedOrigin: "https://models.example.org",
          inventoryHash: "a".repeat(64),
        },
      }),
    ).toThrow(/CSP-compatible/);
  });
  it("restricts local asset delivery to deliberate loopback preview", () => {
    expect(resolveModelOrigin("https://models.example.org")).toBe(
      "https://models.example.org",
    );
    expect(resolveModelOrigin("http://127.0.0.1:4317", true)).toBe(
      "http://127.0.0.1:4317",
    );
    for (const origin of [
      "http://models.example.org",
      "http://127.0.0.1:4317",
      "https://user:pass@models.example.org",
      "https://models.example.org/private",
      "https://models.example.org?x=1",
    ])
      expect(() => resolveModelOrigin(origin)).toThrow();
  });
  it("derives uniform metre scale from canonical endpoints rather than bounds", () => {
    expect(
      calibrationScale(
        [
          [0, 0, 0],
          [2, 0, 0],
        ],
        { status: "measured", value: 98, unit: "mm" },
      ),
    ).toBeCloseTo(0.049);
    expect(() =>
      calibrationScale(
        [
          [0, 0, 0],
          [0, 0, 0],
        ],
        { status: "measured", value: 98, unit: "mm" },
      ),
    ).toThrow();
    expect(() =>
      calibrationScale(
        [
          [0, 0, 0],
          [2, 0, 0],
        ],
        { status: "not_recorded", value: null, unit: "mm" },
      ),
    ).toThrow();
  });
  it("rejects invalid calibration transforms and keeps unverified scale explicit", () => {
    expect(() =>
      modelSchema.parse({ ...source, orientation: [0, 0, 0, 0] }),
    ).toThrow(/quaternion/);
    expect(() =>
      modelSchema.parse({ ...source, translation: [0, Infinity, 0] }),
    ).toThrow();
    const exhibit = getExhibit("european-hare", "SPEC-0007")!;
    const model = compileModel(
      modelSchema.parse({ ...source, calibration: null }),
      exhibit.specimen,
      exhibit.taxon.slug,
      "http://127.0.0.1:4317",
      true,
    );
    expect(model.scaleStatus).toBe("unverified");
    expect(model.assetUrl).toBe(
      `http://127.0.0.1:4317/models/SPEC-0007/${source.revision}/model.glb`,
    );
    expect(model.href).toBe("/species/european-hare/specimens/SPEC-0007/3d");
  });

  it("keeps a model-only scan independent of specimens and of later links", () => {
    const declaration = modelSchema.parse(standalone);
    const model = compileModel(
      declaration,
      null,
      "european-badger",
      "https://models.example.com",
      true,
    );
    expect(model.href).toBe("/3d/MODEL-0001");
    expect(model.referenceLengthMm).toBeNull();
    expect(model.scaleStatus).toBe("unverified");
    expect(() =>
      modelSchema.parse({ ...standalone, calibration: source.calibration }),
    ).toThrow(/linked specimen/);
    expect(() =>
      modelSchema.parse({ ...source, specimenId: "SPEC-0008" }),
    ).toThrow(/match its linked specimen/);

    // Simulates a future link using an existing record as a test fixture.
    const { specimen, taxon } = getExhibit("european-badger", "SPEC-0009")!;
    const linked = compileModel(
      modelSchema.parse({ ...standalone, specimenId: specimen.specimenId }),
      specimen,
      taxon.slug,
      "https://models.example.com",
      true,
    );
    expect(linked.href).toBe("/species/european-badger/specimens/SPEC-0009/3d");
    expect(linked.assetUrl).toBe(model.assetUrl);
  });
});
