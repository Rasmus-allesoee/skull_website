import { describe, expect, it } from "vitest";
import { OrthographicCamera, PerspectiveCamera, Vector3 } from "three";
import {
  fitInspectionCamera,
  inspectionViewFit,
  updateInspectionClipping,
} from "./camera-fit";

describe("inspection camera framing", () => {
  const corners: Vector3[] = [];
  for (const x of [-2, 2])
    for (const y of [-1, 1])
      for (const z of [-0.5, 0.5]) corners.push(new Vector3(x, y, z));
  const frame = { center: new Vector3(0, 0, 0.1), radius: 3, corners };
  it("retains fitted bounds when a landscape inline view expands to a phone viewport", () => {
    const camera = new PerspectiveCamera(35);
    const direction = new Vector3(0.35, 0.2, 2.5).normalize();
    fitInspectionCamera(camera, frame, direction, 1.3);
    const oldFit = inspectionViewFit(frame, direction, 1.3, 35);
    const newFit = inspectionViewFit(frame, direction, 0.53, 35);
    camera.position
      .sub(frame.center)
      .multiplyScalar(newFit.distance / oldFit.distance)
      .add(frame.center);
    camera.aspect = 0.53;
    camera.lookAt(frame.center);
    updateInspectionClipping(camera, frame);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    for (const point of corners) {
      const projected = point.clone().project(camera);
      expect(Math.abs(projected.x)).toBeLessThan(1);
      expect(Math.abs(projected.y)).toBeLessThan(1);
    }
  });
  it("retains depth precision and follows a telephoto camera while zooming", () => {
    const camera = new PerspectiveCamera(1);
    fitInspectionCamera(camera, frame, new Vector3(0, 0, 1), 1.5);
    expect(camera.far / camera.near).toBeLessThan(2);
    camera.position.multiplyScalar(0.5);
    camera.lookAt(frame.center);
    updateInspectionClipping(camera, frame);
    camera.updateMatrixWorld();
    for (const corner of corners)
      expect(Math.abs(corner.clone().project(camera).z)).toBeLessThan(1);
  });
  it.each([0.45, 1.5, 3])(
    "fits all source bounds at viewport aspect %s, including extreme lenses",
    (aspect) => {
      for (const fov of [1, 35, 100, 179]) {
        for (const direction of [
          new Vector3(0.35, 0.2, 2.5),
          new Vector3(1, 0, 0),
          new Vector3(0, 1, 0.001),
        ]) {
          const perspective = new PerspectiveCamera(fov);
          const orthographic = new OrthographicCamera();
          for (const camera of [perspective, orthographic]) {
            fitInspectionCamera(camera, frame, direction, aspect);
            camera.updateMatrixWorld();
            for (const point of corners) {
              const projected = point.clone().project(camera);
              expect(
                Number.isFinite(projected.x + projected.y + projected.z),
              ).toBe(true);
              expect(Math.abs(projected.x)).toBeLessThan(1);
              expect(Math.abs(projected.y)).toBeLessThan(1);
              expect(Math.abs(projected.z)).toBeLessThan(1);
            }
          }
        }
      }
    },
  );
});
