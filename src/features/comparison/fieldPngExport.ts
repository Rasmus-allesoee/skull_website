import { colorMatrix, type Edits } from "./fieldEdits";
import type {
  ComparisonCamera,
  ComparisonLayerPlacement,
} from "./workbenchLayout";
import {
  comparisonWorldHeight,
  comparisonWorldPixelsPerMillimetre,
  comparisonWorldWidth,
} from "./workbenchLayout";

export type FieldPngBackground = "black" | "ui";

export interface FieldPngLayer {
  src: string;
  width: number;
  height: number;
  subjectX: number;
  subjectY: number;
  subjectWidth: number;
  subjectHeight: number;
  placement: ComparisonLayerPlacement;
  edit: Edits;
  flipped: boolean;
  subjectIndex: number;
  label: string;
}

export interface FieldPngSnapshot {
  viewport: { width: number; height: number };
  camera: ComparisonCamera;
  layers: FieldPngLayer[];
  showLabels: boolean;
  scaleBar: { x: number; y: number } | null;
  background: FieldPngBackground;
}

const maximumOutputDimension = 6_000;
const maximumOutputPixels = 24_000_000;
const labelColors = ["#8fb8aa", "#c3a66e", "#9b9fca", "#c18475", "#9fb078"];
const labelMarkers = ["●", "■", "▲", "◆", "⬟"];

export async function renderFieldPng(
  snapshot: FieldPngSnapshot,
): Promise<Blob> {
  const { width, height } = snapshot.viewport;
  if (width <= 0 || height <= 0) {
    throw new Error("The field is not ready to export yet.");
  }

  const multiplier = Math.min(
    3,
    maximumOutputDimension / Math.max(width, height),
    Math.sqrt(maximumOutputPixels / (width * height)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * multiplier);
  canvas.height = Math.round(height * multiplier);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("PNG export is unavailable in this browser.");
  context.scale(canvas.width / width, canvas.height / height);
  drawBackground(context, snapshot.background, width, height);

  const images = await Promise.all(
    snapshot.layers.map(async (layer) => {
      const image = new Image();
      // Photos come from their static host (ADR 0021), which sends CORS
      // headers; without this the canvas could not be exported.
      image.crossOrigin = "anonymous";
      image.src = layer.src;
      await image.decode();
      return image;
    }),
  );

  context.save();
  context.translate(
    width / 2 + snapshot.camera.x,
    height / 2 + snapshot.camera.y,
  );
  context.scale(snapshot.camera.zoom, snapshot.camera.zoom);
  context.translate(-comparisonWorldWidth / 2, -comparisonWorldHeight / 2);
  const sorted = snapshot.layers
    .map((layer, index) => ({ layer, image: images[index]!, index }))
    .sort(
      (a, b) => a.layer.placement.z - b.layer.placement.z || a.index - b.index,
    );
  for (const { layer, image } of sorted) {
    context.save();
    context.globalAlpha = layer.edit.opacity / 100;
    const cx = layer.subjectX + layer.subjectWidth / 2,
      cy = layer.subjectY + layer.subjectHeight / 2;
    context.translate(layer.placement.x + cx, layer.placement.y + cy);
    context.rotate((layer.edit.rotation * Math.PI) / 180);
    context.translate(-cx, -cy);
    if (layer.flipped) {
      context.translate(layer.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(
      adjustImage(image, layer.edit),
      0,
      0,
      layer.width,
      layer.height,
    );
    context.restore();
    if (snapshot.showLabels) drawLabel(context, layer, snapshot.camera.zoom);
  }
  context.restore();

  if (snapshot.scaleBar) {
    drawScaleBar(context, snapshot.scaleBar, snapshot.camera.zoom);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("The field image could not be encoded.")),
      "image/png",
    );
  });
}

// Apply the same matrix before scaling, including browsers without canvas filters.
function adjustImage(image: HTMLImageElement, edit: Edits) {
  if (
    !edit.temperature &&
    !edit.exposure &&
    edit.contrast === 100 &&
    edit.saturation === 100
  )
    return image;
  const temp = document.createElement("canvas");
  temp.width = image.naturalWidth;
  temp.height = image.naturalHeight;
  const ctx = temp.getContext("2d");
  if (!ctx) throw new Error("Cannot process image edits.");
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, temp.width, temp.height);
  const data = pixels.data,
    m = colorMatrix(edit);
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!;
    for (let c = 0; c < 3; c++) {
      const j = c * 5;
      data[i + c] = r * m[j]! + g * m[j + 1]! + b * m[j + 2]! + 255 * m[j + 4]!;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return temp;
}

function drawBackground(
  context: CanvasRenderingContext2D,
  background: FieldPngBackground,
  width: number,
  height: number,
): void {
  context.fillStyle = background === "black" ? "#000000" : "#0d100f";
  context.fillRect(0, 0, width, height);
  if (background === "black") return;

  const radius = Math.hypot(width / 2, height * 0.58);
  const radial = context.createRadialGradient(
    width / 2,
    height * 0.42,
    0,
    width / 2,
    height * 0.42,
    radius,
  );
  radial.addColorStop(0, "rgb(113 149 138 / 8%)");
  radial.addColorStop(0.6, "rgb(113 149 138 / 0%)");
  context.fillStyle = radial;
  context.fillRect(0, 0, width, height);

  context.fillStyle = "rgb(255 255 255 / 2%)";
  for (let x = 0; x < width; x += 40) context.fillRect(x, 0, 1, height);
  for (let y = 0; y < height; y += 40) context.fillRect(0, y, width, 1);
}

function drawLabel(
  context: CanvasRenderingContext2D,
  layer: FieldPngLayer,
  zoom: number,
): void {
  const x = layer.placement.x + layer.subjectX + layer.subjectWidth / 2;
  const y = layer.placement.y + layer.subjectY + layer.subjectHeight + 4 / zoom;
  context.save();
  context.translate(x, y);
  context.scale(1 / zoom, 1 / zoom);
  context.font = "600 11px Arial, sans-serif";
  const w = Math.min(
    context.measureText(layer.label).width + 22,
    Math.max(58, layer.subjectWidth * zoom + 8),
  );
  context.fillStyle = "rgb(13 16 15 / 82%)";
  context.fillRect(-w / 2, 0, w, 18);
  context.fillStyle = labelColors[layer.subjectIndex] ?? "#8fb8aa";
  context.fillText(labelMarkers[layer.subjectIndex] ?? "●", 5 - w / 2, 13);
  context.fillStyle = "#e8e1d3";
  context.fillText(layer.label, 16 - w / 2, 13, w - 20);
  context.restore();
}

function drawScaleBar(
  context: CanvasRenderingContext2D,
  position: { x: number; y: number },
  zoom: number,
): void {
  const barWidth = 100 * comparisonWorldPixelsPerMillimetre * zoom;
  context.save();
  context.translate(position.x, position.y);
  context.strokeStyle = "#f3f4f3";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(6, 6);
  context.lineTo(6, 14);
  context.lineTo(barWidth + 6, 14);
  context.lineTo(barWidth + 6, 6);
  context.stroke();
  context.fillStyle = "#f3f4f3";
  context.font = "700 11px Arial, sans-serif";
  context.fillText("100 mm", 6, 28);
  context.restore();
}
