import { describe, expect, it } from "vitest";
import { OrthographicCamera, PerspectiveCamera, Vector3 } from "three";
import {
  orbitAt,
  orbitUprightAt,
  panBy,
  viewDepth,
  zoomAt,
} from "./camera-navigation";

describe.each([
  {
    projection: "perspective",
    camera: () => new PerspectiveCamera(35, 1.5, 0.001, 100),
  },
  {
    projection: "orthographic",
    camera: () => new OrthographicCamera(-1.5, 1.5, 1, -1, 0.001, 100),
  },
])("$projection inspection camera", ({ camera: makeCamera }) => {
  it("keeps a panned skull centred on its own pivot and avoids rolling over the poles", () => {
    const camera = makeCamera();
    camera.position.set(0, 0, 4);
    const center = new Vector3();
    panBy(camera, 60, 30, 400, 4);
    camera.updateMatrixWorld();
    const screen = center.clone().project(camera);
    const distance = center.distanceTo(camera.position);
    for (const pitch of [0.36, -0.7, 0.38, Math.PI, -Math.PI, 0.25]) {
      orbitUprightAt(camera, center, 0.46, pitch);
      camera.updateMatrixWorld();
      const projected = center.clone().project(camera);
      expect(projected.x).toBeCloseTo(screen.x, 10);
      expect(projected.y).toBeCloseTo(screen.y, 10);
      expect(center.distanceTo(camera.position)).toBeCloseTo(distance, 10);
      expect(
        new Vector3(1, 0, 0).applyQuaternion(camera.quaternion).y,
      ).toBeCloseTo(0, 10);
      expect(
        new Vector3(0, 1, 0).applyQuaternion(camera.quaternion).y,
      ).toBeGreaterThan(0);
    }
  });

  it("orbits around the off-centre picked point and keeps its screen position", () => {
    const camera = makeCamera();
    camera.position.set(0, 0, 4);
    camera.updateMatrixWorld();
    const anchor = new Vector3(-0.65, 0.3, 0.25);
    const screen = anchor.clone().project(camera);
    const distance = anchor.distanceTo(camera.position);
    orbitAt(camera, anchor, 0.21, -0.15);
    camera.updateMatrixWorld();
    expect(anchor.clone().project(camera).distanceTo(screen)).toBeLessThan(
      1e-10,
    );
    expect(anchor.distanceTo(camera.position)).toBeCloseTo(distance);
    expect(camera.position.x).not.toBe(0);
  });

  it("zooms about a detail and lets a two-finger midpoint translate it", () => {
    const camera = makeCamera();
    camera.position.set(0, 0, 4);
    camera.updateMatrixWorld();
    const anchor = new Vector3(-0.7, 0.4, 0.2);
    const screen = anchor.clone().project(camera);
    zoomAt(camera, anchor, 0.75, 1);
    camera.updateMatrixWorld();
    const zoomed = anchor.clone().project(camera);
    expect(zoomed.x).toBeCloseTo(screen.x, 10);
    expect(zoomed.y).toBeCloseTo(screen.y, 10);
    const secondPoint = new Vector3(0.6, 0.4, 0.2).project(camera);
    expect(secondPoint.x - zoomed.x).toBeGreaterThan(0.75);
    panBy(camera, -30, 15, 400, viewDepth(camera, anchor));
    camera.updateMatrixWorld();
    const moved = anchor.clone().project(camera);
    expect(moved.x).toBeCloseTo(zoomed.x - 30 / 300);
    expect(moved.y).toBeCloseTo(zoomed.y - 15 / 200);
  });
});

it("stops a perspective dolly in front of its surface in model-relative units", () => {
  const camera = new PerspectiveCamera(35, 1.5, 0.0001, 100);
  camera.position.z = 0.1;
  const surface = new Vector3(0.01, 0.005, 0);
  zoomAt(camera, surface, 1e-7, 0.05);
  expect(viewDepth(camera, surface)).toBeCloseTo(0.00075, 8);
  expect(camera.position.x).toBeGreaterThan(0);
});
