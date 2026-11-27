import { Group, Quaternion, Vector3, type Object3D } from "three";

import type { ModelDeclaration, Point3 } from "@/domain/models/model";

type Articulation = NonNullable<ModelDeclaration["articulation"]>;

/**
 * Unit hinge axis whose positive rotation opens the jaw: the mandible's
 * anterior body moves toward the specimen's ventral direction.
 */
export function openingAxis(
  hinge: [Point3, Point3],
  mandibleCentroid: Point3,
  ventral: Point3,
): Point3 {
  const [a, b] = hinge;
  const axis = new Vector3(...b).sub(new Vector3(...a)).normalize();
  const mid = new Vector3(...a).add(new Vector3(...b)).multiplyScalar(0.5);
  const lever = new Vector3(...mandibleCentroid).sub(mid);
  // Positive rotation about `axis` moves the lever along axis × lever.
  const motion = axis.clone().cross(lever);
  if (motion.dot(new Vector3(...ventral)) < 0) axis.negate();
  return axis.toArray() as Point3;
}

export interface JawRig {
  skull: Object3D;
  mandible: Object3D;
  pivot: Group;
  axis: Vector3;
  dispose: () => void;
}

/**
 * Re-parent the mandible under a pivot at the hinge midpoint in source
 * scene-root space. The source transform is preserved exactly at 0°.
 */
export function rigJaw(
  sceneRoot: Object3D,
  nodeOf: (object: Object3D) => number | undefined,
  articulation: Articulation,
  orientation: [number, number, number, number],
): JawRig | null {
  let skull: Object3D | null = null;
  let mandible: Object3D | null = null;
  sceneRoot.traverse((object) => {
    const node = nodeOf(object);
    if (node === articulation.skullNode) skull = object;
    if (node === articulation.mandibleNode) mandible = object;
  });
  if (!skull || !mandible) return null;
  const jaw: Object3D = mandible;
  const parent = jaw.parent ?? sceneRoot;
  sceneRoot.updateWorldMatrix(true, true);
  const centroid = new Vector3();
  let count = 0;
  jaw.traverse((object) => {
    const position = (
      object as { geometry?: { attributes?: { position?: unknown } } }
    ).geometry?.attributes?.position as
      | {
          count: number;
          getX(i: number): number;
          getY(i: number): number;
          getZ(i: number): number;
        }
      | undefined;
    if (!position) return;
    const point = new Vector3();
    const step = Math.max(1, Math.floor(position.count / 5000));
    for (let i = 0; i < position.count; i += step) {
      point
        .set(position.getX(i), position.getY(i), position.getZ(i))
        .applyMatrix4(object.matrixWorld);
      centroid.add(sceneRoot.worldToLocal(point));
      count++;
    }
  });
  if (!count) return null;
  centroid.multiplyScalar(1 / count);
  // Ventral in source space: world down taken back through the declared orientation.
  const ventral = new Vector3(0, -1, 0).applyQuaternion(
    new Quaternion(...orientation).invert(),
  );
  const axis = new Vector3(
    ...openingAxis(
      articulation.hinge,
      centroid.toArray() as Point3,
      ventral.toArray() as Point3,
    ),
  );
  const pivot = new Group();
  pivot.name = "mandible-hinge";
  pivot.position
    .fromArray(articulation.hinge[0])
    .add(new Vector3(...articulation.hinge[1]))
    .multiplyScalar(0.5);
  sceneRoot.add(pivot);
  sceneRoot.updateWorldMatrix(true, true);
  pivot.attach(jaw);
  return {
    skull,
    mandible: jaw,
    pivot,
    axis,
    dispose: () => {
      pivot.quaternion.identity();
      pivot.updateWorldMatrix(true, true);
      parent.attach(jaw);
      pivot.removeFromParent();
    },
  };
}

export function poseJaw(
  rig: JawRig,
  options: { showSkull: boolean; showMandible: boolean; jawOpen: number },
) {
  rig.skull.visible = options.showSkull;
  rig.mandible.visible = options.showMandible;
  rig.pivot.quaternion.setFromAxisAngle(
    rig.axis,
    (options.jawOpen * Math.PI) / 180,
  );
  rig.pivot.updateMatrixWorld(true);
}
