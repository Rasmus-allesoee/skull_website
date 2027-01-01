import { Group, Mesh, BufferGeometry, Float32BufferAttribute } from "three";
import { describe, expect, it } from "vitest";

import { modelSchema, orientModelPoint } from "@/domain/models/model";
import { openingAxis, poseJaw, rigJaw } from "./articulation";
import { readdirSync, readFileSync } from "node:fs";

describe("jaw hinge", () => {
  const hinge: [[number, number, number], [number, number, number]] = [
    [-1, 0, 0.5],
    [-1, 0, -0.5],
  ];

  it("chooses the axis direction that swings the mandible ventrally", () => {
    // Mandible extends rostrally (+X) from a hinge across Z; ventral is -Y.
    const axis = openingAxis(hinge, [0.5, -0.2, 0], [0, -1, 0]);
    expect(axis[2]).toBeCloseTo(-1);
    // Swapping the condyle order yields the same physical opening direction.
    const swapped = openingAxis(
      [hinge[1], hinge[0]],
      [0.5, -0.2, 0],
      [0, -1, 0],
    );
    swapped.forEach((value, i) => expect(value).toBeCloseTo(axis[i]!));
  });

  it("opens about the condyles without moving them and restores at 0°", () => {
    const root = new Group();
    const skull = new Mesh(new BufferGeometry());
    const mandible = new Mesh(
      new BufferGeometry().setAttribute(
        "position",
        new Float32BufferAttribute([-1, 0, 0.5, -1, 0, -0.5, 1, -0.2, 0], 3),
      ),
    );
    root.add(skull, mandible);
    const nodes = new Map([
      [skull, 0],
      [mandible, 1],
    ]);
    const rig = rigJaw(
      root,
      (object) => nodes.get(object as Mesh),
      {
        skullNode: 0,
        mandibleNode: 1,
        hinge,
        maxOpenDegrees: 45,
        note: "test",
      },
      [0, 0, 0, 1],
    )!;
    const tip = () => {
      mandible.updateWorldMatrix(true, false);
      return mandible.localToWorld(mandible.position.clone().set(1, -0.2, 0));
    };
    const condyle = () =>
      mandible.localToWorld(mandible.position.clone().set(-1, 0, 0.5));
    const closedTip = tip();
    poseJaw(rig, { showSkull: false, showMandible: true, jawOpen: 45 });
    expect(tip().y).toBeLessThan(closedTip.y - 0.5);
    expect(
      condyle().distanceTo(new Mesh().position.set(-1, 0, 0.5)),
    ).toBeLessThan(1e-9);
    expect(skull.visible).toBe(false);
    poseJaw(rig, { showSkull: true, showMandible: true, jawOpen: 0 });
    expect(tip().distanceTo(closedTip)).toBeLessThan(1e-9);
    rig.dispose();
    expect(mandible.parent).toBe(root);
  });
});

describe("articulation declaration", () => {
  const fox = JSON.parse(readFileSync("content/models/SPEC-0018.json", "utf8"));

  it("accepts the red fox declaration", () => {
    expect(modelSchema.parse(fox).articulation?.maxOpenDegrees).toBe(45);
  });

  const jointed = readdirSync("content/models")
    .map((file) =>
      modelSchema.parse(
        JSON.parse(readFileSync(`content/models/${file}`, "utf8")),
      ),
    )
    .filter((model) => model.articulation && model.calibration);

  it.each(jointed.map((model) => [model.modelId, model] as const))(
    "%s hinges across the skull, near its rear end",
    (_, { articulation, calibration, orientation }) => {
      const a = orientModelPoint(articulation!.hinge[0], orientation);
      const b = orientModelPoint(articulation!.hinge[1], orientation);
      const width = Math.hypot(...a.map((value, i) => value - b[i]!));
      // Within five degrees of the left-right axis, one joint on each side.
      expect(Math.abs(a[2] - b[2]) / width).toBeGreaterThan(0.996);
      const [front, rear] = calibration!.landmarks.map(
        (point) => orientModelPoint(point, orientation)[0],
      ) as [number, number];
      const along = ((a[0] + b[0]) / 2 - rear) / (front - rear);
      expect(front).toBeGreaterThan(rear);
      expect(along).toBeGreaterThan(0);
      expect(along).toBeLessThan(0.5);
    },
  );

  it("rejects identical parts and coincident condyles", () => {
    expect(() =>
      modelSchema.parse({
        ...fox,
        articulation: { ...fox.articulation, mandibleNode: 0 },
      }),
    ).toThrow();
    expect(() =>
      modelSchema.parse({
        ...fox,
        articulation: {
          ...fox.articulation,
          hinge: [fox.articulation.hinge[0], fox.articulation.hinge[0]],
        },
      }),
    ).toThrow();
  });
});
