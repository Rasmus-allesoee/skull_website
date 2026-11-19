import { BufferAttribute, BufferGeometry } from "three";
import { MeshBVH } from "three-mesh-bvh";
import type { PickingGeometry } from "./surface-picking";

self.onmessage = ({ data }: MessageEvent<PickingGeometry[]>) => {
  const results = data.map(({ position, index, groups, drawRange }) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    if (index) geometry.setIndex(new BufferAttribute(index, 1));
    geometry.groups = groups;
    geometry.drawRange = drawRange;
    // Indirect mode retains the original triangle order and index buffer.
    const result = MeshBVH.serialize(
      new MeshBVH(geometry, { indirect: true }),
      {
        cloneBuffers: false,
      },
    );
    return { ...result, index: null };
  });
  const transfer = results.flatMap(({ roots, indirectBuffer }) =>
    indirectBuffer ? [...roots, indirectBuffer.buffer as ArrayBuffer] : roots,
  );
  self.postMessage(results, { transfer });
};
