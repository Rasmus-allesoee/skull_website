import { createHash } from "node:crypto";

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
