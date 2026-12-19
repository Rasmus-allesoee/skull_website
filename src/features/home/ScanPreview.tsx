import Image from "next/image";
import { useEffect, useRef } from "react";
import { fieldTurntable, fieldFrames } from "@/domain/home/motion";
import type { FieldSubject } from "@/data/home";

// The same-origin render has real transparency. Sample each horizontal span
// once so transparent corners don't steal hits from the next plane.
const maskWidth = 64;
const maskHeight = 38;

function maskContext() {
  const canvas = document.createElement("canvas");
  canvas.width = maskWidth;
  canvas.height = maskHeight;
  return canvas.getContext("2d", { willReadFrequently: true });
}

function silhouette(ctx: CanvasRenderingContext2D) {
  const bytes = ctx.getImageData(0, 0, maskWidth, maskHeight).data;
  const left: string[] = [],
    right: string[] = [];
  for (let y = 0; y < maskHeight; y++) {
    let a = maskWidth,
      b = -1;
    for (let x = 0; x < maskWidth; x++)
      if (bytes[(y * maskWidth + x) * 4 + 3]! > 96) {
        a = Math.min(a, x);
        b = x;
      }
    if (b >= 0) {
      left.push((a / maskWidth) * 100 + "% " + (y / maskHeight) * 100 + "%");
      right.unshift(
        ((b + 1) / maskWidth) * 100 + "% " + ((y + 1) / maskHeight) * 100 + "%",
      );
    }
  }
  if (left.length) return "polygon(" + left.concat(right).join(",") + ")";
}

export function ScanPreview({
  scan,
  slot,
  playing,
}: {
  scan: NonNullable<FieldSubject["scan"]>;
  slot: number;
  playing: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const hit = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!playing || !scan.motion || !canvas || !canvas.offsetWidth) return;
    const ctx = canvas.getContext("2d");
    const mask = maskContext();
    const target = hit.current;
    const outlines = new Map<number, string>();
    let hitFrame = -1;
    if (!ctx) return;
    const sheet = new window.Image();
    sheet.src = scan.motion;
    let disposed = false,
      request = 0,
      previous = 0;
    function draw(now: number) {
      request = requestAnimationFrame(draw);
      if (previous && now - previous < 32) return;
      if (previous) elapsed.current += Math.min(70, now - previous);
      previous = now;
      // Stretch the period with the sweep so the visual speed stays gentle.
      const time = elapsed.current / (16_000 + slot * 751);
      const amplitude =
        fieldTurntable.sweepDegrees / (2 * fieldTurntable.stepDegrees);
      const yaw = (slot % 2 ? 1 : -1) * Math.sin(time) * amplitude;
      const position = (fieldFrames + yaw) % fieldFrames;
      const index = Math.floor(position);
      const mix = position - index;
      ctx!.clearRect(
        0,
        0,
        fieldTurntable.frameWidth,
        fieldTurntable.frameHeight,
      );
      // Alpha-weight adjacent mesh renders for sub-frame movement.
      ctx!.globalCompositeOperation = "lighter";
      for (const i of [index, (index + 1) % fieldFrames]) {
        ctx!.globalAlpha = i === index ? 1 - mix : mix;
        ctx!.drawImage(
          sheet,
          (i % fieldTurntable.columns) * fieldTurntable.frameWidth,
          Math.floor(i / fieldTurntable.columns) * fieldTurntable.frameHeight,
          fieldTurntable.frameWidth,
          fieldTurntable.frameHeight,
          0,
          0,
          fieldTurntable.frameWidth,
          fieldTurntable.frameHeight,
        );
      }
      if (!canvas!.dataset.ready) canvas!.dataset.ready = "true";
      const closestFrame = Math.round(position) % fieldFrames;
      if (mask && target && closestFrame !== hitFrame) {
        hitFrame = closestFrame;
        if (!outlines.has(hitFrame)) {
          mask.clearRect(0, 0, maskWidth, maskHeight);
          mask.drawImage(
            sheet,
            (hitFrame % fieldTurntable.columns) * fieldTurntable.frameWidth,
            Math.floor(hitFrame / fieldTurntable.columns) *
              fieldTurntable.frameHeight,
            fieldTurntable.frameWidth,
            fieldTurntable.frameHeight,
            0,
            0,
            maskWidth,
            maskHeight,
          );
          outlines.set(hitFrame, silhouette(mask) ?? "");
        }
        target.style.clipPath = outlines.get(hitFrame) ?? "";
      }
    }
    void sheet
      .decode()
      .then(() => {
        if (!disposed) request = requestAnimationFrame(draw);
      })
      .catch(() => {
        /* Keep the high-resolution still. */
      });
    return () => {
      disposed = true;
      cancelAnimationFrame(request);
    };
  }, [scan.motion, slot, playing]);
  return (
    <div className="field-scan">
      <span ref={hit} />
      <Image
        src={scan.poster}
        alt=""
        width={1000}
        height={580}
        unoptimized
        loading={slot < 3 ? "eager" : "lazy"}
        onLoad={(event) => {
          const target = hit.current;
          if (!scan.motion || !target || ref.current?.dataset.ready) return;
          const mask = maskContext();
          if (!mask) return;
          mask.drawImage(event.currentTarget, 0, 0, maskWidth, maskHeight);
          target.style.clipPath = silhouette(mask) ?? "";
        }}
      />
      <canvas
        ref={ref}
        width={fieldTurntable.frameWidth}
        height={fieldTurntable.frameHeight}
        aria-hidden="true"
      />
    </div>
  );
}
