import { applyProps } from "@react-three/fiber";
import {
  MathUtils,
  OrthographicCamera,
  PerspectiveCamera,
  Vector3,
} from "three";

export interface InspectionFrame {
  center: Vector3;
  radius: number;
  corners: Vector3[];
}

/** Keep depth precision when a narrow lens moves the camera far away. */
export function updateInspectionClipping(
  camera: PerspectiveCamera | OrthographicCamera,
  frame: InspectionFrame,
) {
  const depth = frame.center
    .clone()
    .sub(camera.position)
    .dot(camera.getWorldDirection(new Vector3()));
  const near = Math.max(frame.radius / 1000, depth - frame.radius * 3);
  const far = Math.max(near + frame.radius, depth + frame.radius * 4);
  if (
    Math.abs(camera.near - near) + Math.abs(camera.far - far) <
    frame.radius * 1e-5
  )
    return;
  applyProps(camera, { near, far });
  camera.updateProjectionMatrix();
}

export function inspectionViewFit(
  frame: InspectionFrame,
  direction: Vector3,
  aspect: number,
  fov: number | null,
  target = frame.center,
) {
  const outward = direction.clone().normalize();
  const right = new Vector3()
    .crossVectors(new Vector3(0, 1, 0), outward)
    .normalize();
  const up = new Vector3().crossVectors(outward, right).normalize();
  const tangent = fov === null ? 1 : Math.tan(MathUtils.degToRad(fov / 2));
  let halfHeight = 0;
  let distance = frame.radius * 1.1;
  for (const corner of frame.corners) {
    const relative = corner.clone().sub(target);
    const half =
      1.08 *
      Math.max(
        Math.abs(relative.dot(up)),
        Math.abs(relative.dot(right)) / aspect,
      );
    halfHeight = Math.max(halfHeight, half);
    distance = Math.max(distance, relative.dot(outward) + half / tangent);
  }
  return { distance, height: halfHeight * 2 };
}

/** Fit the complete reviewed bounds in either a narrow or wide viewport. */
export function fitInspectionCamera(
  camera: PerspectiveCamera | OrthographicCamera,
  frame: InspectionFrame,
  direction: Vector3,
  aspect: number,
) {
  const { distance, height } = inspectionViewFit(
    frame,
    direction,
    aspect,
    camera instanceof PerspectiveCamera ? camera.fov : null,
  );
  const halfHeight = height / 2;
  const outward = direction.clone().normalize();
  camera.position.copy(frame.center).add(outward.multiplyScalar(distance));
  if (camera instanceof PerspectiveCamera) applyProps(camera, { aspect });
  else
    applyProps(camera, {
      left: -halfHeight * aspect,
      right: halfHeight * aspect,
      top: halfHeight,
      bottom: -halfHeight,
      zoom: 1,
    });
  applyProps(camera, {
    near: frame.radius / 1000,
    far: Math.max(frame.radius * 100, distance * 20),
  });
  camera.lookAt(frame.center);
  updateInspectionClipping(camera, frame);
  camera.updateProjectionMatrix();
  return halfHeight * 2;
}
