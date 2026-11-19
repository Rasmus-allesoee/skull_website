import {
  BufferAttribute,
  Mesh,
  type BufferGeometry,
  type Object3D,
} from "three";
import {
  acceleratedRaycast,
  MeshBVH,
  type SerializedBVH,
} from "three-mesh-bvh";

export type PickingGeometry = Pick<BufferGeometry, "groups" | "drawRange"> & {
  position: Float32Array;
  index: Uint16Array | Uint32Array | null;
};

/** Build indexes only for large, static triangle meshes. The worker sees cloned
 * positions/indices, never the live buffers or any texture/normal data. */
export async function prepareSurfacePicking(
  specimen: Object3D,
  signal: AbortSignal,
) {
  const meshes: Mesh[] = [];
  const geometries = new Map<BufferGeometry, PickingGeometry>();
  specimen.traverse((object) => {
    if (
      !(object instanceof Mesh) ||
      object.type !== "Mesh" ||
      object.geometry.morphAttributes.position?.length
    )
      return;
    const geometry = object.geometry;
    const position = geometry.getAttribute("position");
    const index = geometry.index?.array ?? null;
    if (
      !(position instanceof BufferAttribute) ||
      !(position.array instanceof Float32Array) ||
      position.normalized ||
      position.itemSize !== 3 ||
      (index &&
        !(index instanceof Uint16Array || index instanceof Uint32Array)) ||
      (index?.length ?? position.count) < 300_000
    )
      return;
    geometries.set(geometry, {
      position: position.array,
      index,
      groups: geometry.groups,
      drawRange: geometry.drawRange,
    });
    meshes.push(object);
  });
  if (!meshes.length || signal.aborted) return false;

  let worker: Worker | undefined;
  try {
    worker = new Worker(
      new URL("./surface-picking.worker.ts", import.meta.url),
      { type: "module" },
    );
    const indexWorker = worker;
    let abort: () => void = () => {};
    const results = await new Promise<SerializedBVH[] | null>((resolve) => {
      abort = () => resolve(null);
      signal.addEventListener("abort", abort, { once: true });
      indexWorker.onmessage = (event: MessageEvent<SerializedBVH[]>) =>
        resolve(event.data);
      indexWorker.onerror = (event) => {
        event.preventDefault();
        resolve(null);
      };
      indexWorker.postMessage([...geometries.values()]);
    }).finally(() => signal.removeEventListener("abort", abort));
    if (signal.aborted || !results || results.length !== geometries.size)
      return false;
    [...geometries.keys()].forEach((geometry, index) => {
      geometry.boundsTree = MeshBVH.deserialize(results[index]!, geometry, {
        setIndex: false,
      });
    });
    for (const mesh of meshes) mesh.raycast = acceleratedRaycast;
    return true;
  } catch {
    // Unsupported geometry or workers retain Three.js exact raycasting.
    return false;
  } finally {
    worker?.terminate();
  }
}
