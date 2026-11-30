import { createHash } from "node:crypto";
import sharp from "sharp";

export const sha256 = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");

export function inspectGlb(bytes: Buffer) {
  if (
    bytes.readUInt32LE(0) !== 0x46546c67 ||
    bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.length
  )
    throw new Error("Invalid glTF 2 binary header");
  const length = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a)
    throw new Error("Missing GLB JSON chunk");
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString("utf8"));
  const accessors = json.accessors ?? [];
  let triangles = 0;
  let vertices = 0;
  for (const mesh of json.meshes ?? [])
    for (const p of mesh.primitives) {
      if ((p.mode ?? 4) !== 4) throw new Error("Expected triangle mesh");
      vertices += accessors[p.attributes.POSITION].count;
      triangles +=
        (p.indices !== undefined
          ? accessors[p.indices].count
          : accessors[p.attributes.POSITION].count) / 3;
    }
  const unsafe = [...(json.images ?? []), ...(json.buffers ?? [])].some(
    (r) => r.uri,
  );
  if (unsafe)
    throw new Error(
      "Baseline GLB must be self-contained; undeclared external resources are forbidden",
    );
  return {
    bytes: bytes.length,
    sha256: sha256(bytes),
    triangles,
    vertices,
    requiredExtensions: json.extensionsRequired ?? [],
    materials: json.materials?.length ?? 0,
    nodes: json.nodes,
    images: (json.images ?? []).map(
      (im: { mimeType: string; bufferView: number }) => ({
        mime: im.mimeType,
        bytes: json.bufferViews[im.bufferView].byteLength,
      }),
    ),
  };
}

/** Public facts extracted during maintenance; normal builds need no source GLB. */
export async function inspectStatistics(bytes: Buffer) {
  const inspection = inspectGlb(bytes);
  const length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString("utf8"));
  const binary = bytes.subarray(28 + length);
  let uvSets = 0;
  let vertexColors = false;
  for (const mesh of json.meshes ?? [])
    for (const primitive of mesh.primitives) {
      uvSets = Math.max(
        uvSets,
        Object.keys(primitive.attributes).filter((key) =>
          /^TEXCOORD_\d+$/.test(key),
        ).length,
      );
      vertexColors ||= "COLOR_0" in primitive.attributes;
    }
  const textures = await Promise.all(
    (json.images ?? []).map(async (image: { bufferView: number }) => {
      const view = json.bufferViews[image.bufferView];
      const { width, height, format } = await sharp(
        binary.subarray(
          view.byteOffset ?? 0,
          (view.byteOffset ?? 0) + view.byteLength,
        ),
      ).metadata();
      if (!width || !height || !format)
        throw new Error("Model texture dimensions could not be inspected");
      return { width, height, format };
    }),
  );
  return {
    sourceFormat: "glb" as const,
    triangles: inspection.triangles,
    vertices: inspection.vertices,
    meshes: json.meshes?.length ?? 0,
    materials: inspection.materials,
    uvSets,
    vertexColors,
    animations: json.animations?.length ?? 0,
    textures,
  };
}
