import Image from "next/image";
import { useEffect, useRef } from "react";
import { fieldSweep, sweepPosition } from "@/domain/home/motion";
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

function paint(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  index: number,
) {
  const { columns, frameWidth, frameHeight } = fieldSweep;
  ctx.drawImage(
    image,
    (index % columns) * frameWidth,
    Math.floor(index / columns) * frameHeight,
    frameWidth,
    frameHeight,
    0,
    0,
    ctx.canvas.width,
    ctx.canvas.height,
  );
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
    const sheets = scan.sweeps;
    if (!playing || !sheets || !canvas || !canvas.offsetWidth) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const mask = maskContext();
    const target = hit.current;
    const outlines = new Map<number, string>();
    const images = new Map<number, HTMLImageElement>();
    const pending = new Set<number>();
    let hitFrame = -1;
    let disposed = false;
    let request = 0;
    let previous = 0;

    function load(side: number) {
      if (pending.has(side) || images.has(side)) return;
      pending.add(side);
      const image = new window.Image();
      image.src = sheets![side]!;
      void image
        .decode()
        .then(() => {
          if (disposed) return;
          images.set(side, image);
          if (sweepPosition(elapsed.current, slot).side === side) {
            previous = 0;
            request = requestAnimationFrame(draw);
          }
        })
        .catch(() => {
          // Keep the poster or last good pose if a sheet is unavailable.
        });
    }

    function draw(now: number) {
      if (previous) elapsed.current += Math.min(70, now - previous);
      previous = now;
      const pose = sweepPosition(elapsed.current, slot);
      const { side } = pose;
      const image = images.get(side);
      if (!image) return;
      // Start decoding on the way back, well before crossing the poster.
      if (pose.returning) load(1 - side);
      const index = Math.floor(pose.position);
      const mix = pose.position - index;
      ctx!.clearRect(0, 0, fieldSweep.frameWidth, fieldSweep.frameHeight);
      ctx!.globalCompositeOperation = "lighter";
      ctx!.globalAlpha = 1 - mix;
      paint(ctx!, image, index);
      if (mix > 0) {
        ctx!.globalAlpha = mix;
        paint(ctx!, image, index + 1);
      }
      if (!canvas!.dataset.ready) canvas!.dataset.ready = "true";
      // Refresh the hit area every two degrees, away from the visible canvas.
      const nearest = Math.round(pose.position / 4) * 4;
      const key = side ? nearest : -nearest;
      if (mask && target && key !== hitFrame) {
        hitFrame = key;
        if (!outlines.has(key)) {
          mask.clearRect(0, 0, maskWidth, maskHeight);
          paint(mask, image, nearest);
          outlines.set(key, silhouette(mask) ?? "");
        }
        target.style.clipPath = outlines.get(key) ?? "";
      }
      request = requestAnimationFrame(draw);
    }
    load(sweepPosition(elapsed.current, slot).side);
    return () => {
      disposed = true;
      cancelAnimationFrame(request);
    };
  }, [scan.sweeps, slot, playing]);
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
        width={fieldSweep.frameWidth}
        height={fieldSweep.frameHeight}
        aria-hidden="true"
      />
    </div>
  );
}
