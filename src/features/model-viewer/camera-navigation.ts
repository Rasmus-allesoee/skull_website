import {
  MathUtils,
  OrthographicCamera,
  Quaternion,
  Vector3,
  type PerspectiveCamera,
} from "three";

export type InspectionCamera = PerspectiveCamera | OrthographicCamera;

export function viewDepth(camera: InspectionCamera, point: Vector3) {
  return point
    .clone()
    .sub(camera.position)
    .dot(camera.getWorldDirection(new Vector3()));
}

export function viewHeight(camera: InspectionCamera, depth: number) {
  return camera instanceof OrthographicCamera
    ? (camera.top - camera.bottom) / camera.zoom
    : (2 * depth * Math.tan(MathUtils.degToRad(camera.fov / 2))) / camera.zoom;
}

/** Rotate the eye and its orientation by the same rigid transform. An
 * off-centre pivot then projects to the same pixel throughout the orbit. */
export function orbitAt(
  camera: InspectionCamera,
  pivot: Vector3,
  yaw: number,
  pitch: number,
) {
  const yawRotation = new Quaternion().setFromAxisAngle(
    new Vector3(0, 1, 0).applyQuaternion(camera.quaternion),
    yaw,
  );
  const pitchRotation = new Quaternion().setFromAxisAngle(
    new Vector3(1, 0, 0).applyQuaternion(camera.quaternion),
    pitch,
  );
  rotateAbout(camera, pivot, yawRotation.multiply(pitchRotation));
}

/** Keep world-up yaw and stop before the poles without moving the centre's
 * screen position, even when the visitor has panned away from it. */
export function orbitUprightAt(
  camera: InspectionCamera,
  center: Vector3,
  yaw: number,
  pitch: number,
) {
  const backward = camera.getWorldDirection(new Vector3()).negate();
  const right = new Vector3().crossVectors(camera.up, backward);
  const polar = Math.atan2(right.length(), backward.dot(camera.up));
  const minPolar = 0.0001;
  const nextPolar = MathUtils.clamp(
    polar + pitch,
    minPolar,
    Math.PI - minPolar,
  );
  const rotation = new Quaternion().setFromAxisAngle(camera.up, yaw);
  if (pitch && right.lengthSq() > 1e-12) {
    rotation.multiply(
      new Quaternion().setFromAxisAngle(right.normalize(), nextPolar - polar),
    );
  }
  rotateAbout(camera, center, rotation);
}

function rotateAbout(
  camera: InspectionCamera,
  pivot: Vector3,
  rotation: Quaternion,
) {
  camera.position.sub(pivot).applyQuaternion(rotation).add(pivot);
  camera.quaternion.premultiply(rotation).normalize();
}

/** Scale the distance along the cursor ray or compensate for orthographic
 * magnification with a lateral translation. Ratio < 1 zooms in. */
export function zoomAt(
  camera: InspectionCamera,
  anchor: Vector3,
  ratio: number,
  radius: number,
) {
  const offset = anchor.clone().sub(camera.position);
  if (camera instanceof OrthographicCamera) {
    const nextZoom = MathUtils.clamp(camera.zoom / ratio, 0.05, 80);
    const forward = camera.getWorldDirection(new Vector3());
    offset.addScaledVector(forward, -offset.dot(forward));
    camera.position.addScaledVector(offset, 1 - camera.zoom / nextZoom);
    camera.zoom = nextZoom;
    camera.updateProjectionMatrix();
  } else {
    const depth = viewDepth(camera, anchor);
    if (depth <= 0) return;
    const minDepth = radius * 0.015;
    // At very narrow lenses the fitted view can already be far away.
    const maxDepth = Math.max(
      radius * 20,
      (radius / Math.tan(MathUtils.degToRad(camera.fov / 2))) * 6,
    );
    const nextDepth = MathUtils.clamp(
      depth * ratio,
      Math.min(depth, minDepth),
      Math.max(depth, maxDepth),
    );
    camera.position.addScaledVector(offset, 1 - nextDepth / depth);
  }
}

export function panBy(
  camera: InspectionCamera,
  xPixels: number,
  yPixels: number,
  height: number,
  depth: number,
) {
  const scale = viewHeight(camera, depth) / Math.max(1, height);
  const delta = new Vector3(xPixels, -yPixels, 0)
    .multiplyScalar(-scale)
    .applyQuaternion(camera.quaternion);
  camera.position.add(delta);
}
