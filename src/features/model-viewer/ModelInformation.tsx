import type { ModelRecord } from "@/domain/models/model";

const number = new Intl.NumberFormat("en-GB");

export function ModelInformation({ model }: { model: ModelRecord }) {
  const stats = model.statistics;
  const count = (value: number | null | undefined) =>
    value == null ? "Not recorded" : number.format(value);
  const rows: [string, string][] = [
    ["Triangles", count(stats?.triangles)],
    ["Vertices", count(stats?.vertices)],
    ["Source photographs", count(stats?.captureImageCount)],
    ["Source format", stats ? "GLB (glTF 2.0)" : "Not recorded"],
    [
      "Download size",
      `${(model.resources.reduce((sum, resource) => sum + resource.bytes, 0) / 1e6).toFixed(1)} MB`,
    ],
    [
      "Geometry compression",
      model.requiredExtensions.some((s) => s.includes("draco"))
        ? "Draco"
        : model.requiredExtensions.some((s) => s.includes("meshopt"))
          ? "Meshopt"
          : "None",
    ],
    ["Meshes", count(stats?.meshes)],
    ["Materials", count(stats?.materials)],
    ["Texture images", stats ? count(stats.textures.length) : "Not recorded"],
    [
      "Texture resolution",
      stats?.textures.length
        ? stats.textures
            .map(
              (t) =>
                `${number.format(t.width)} × ${number.format(t.height)} (${t.format.toUpperCase()})`,
            )
            .join(", ")
        : "Not recorded",
    ],
    ["UV sets", count(stats?.uvSets)],
    [
      "Vertex colours",
      stats ? (stats.vertexColors ? "Yes" : "No") : "Not recorded",
    ],
    ["Animations", count(stats?.animations)],
    [
      "Scale reference",
      model.scaleStatus === "unverified"
        ? "Not verified"
        : `${model.referenceLengthMm} mm skull length${model.scaleStatus === "approximate-reference" ? " (approximate)" : ""}`,
    ],
    ["Model by", model.credit],
    ["Rights", "All rights reserved"],
  ];
  return (
    <>
      <p className="model-info-identity">
        {model.title} · {model.specimenId ?? model.modelId}
      </p>
      <dl className="model-facts">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
