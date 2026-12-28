import Image from "next/image";
import { useLayoutEffect, useRef } from "react";
import {
  fieldSweep,
  redrawEvery,
  sweepJoint,
  sweepPosition,
  sweepSheet,
} from "@/domain/home/motion";
import { getHeroDepthPresentation, slots } from "@/domain/home/depth";
import type { FieldSubject } from "@/data/home";
import { fieldInterval, onFieldFrame } from "./fieldClock";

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

type View = readonly [sheet: HTMLImageElement, index: number];

function paint(
  ctx: CanvasRenderingContext2D,
  [sheet, index]: View,
  inset = 0,
  width: number = fieldSweep.frameWidth,
  height: number = fieldSweep.frameHeight,
) {
  const { columns, frameWidth, frameHeight } = fieldSweep;
  ctx.drawImage(
    sheet,
    (index % columns) * frameWidth,
    Math.floor(index / columns) * frameHeight,
    frameWidth,
    frameHeight,
    inset,
    inset,
    width,
    height,
  );
}

// Room around each view for its shadow, in canvas pixels.
const margin = 48;
const canvasWidth = fieldSweep.frameWidth + 2 * margin;
const canvasHeight = fieldSweep.frameHeight + 2 * margin;
const canvasStyle = {
  left: (-margin / fieldSweep.frameWidth) * 100 + "%",
  top: (-margin / fieldSweep.frameHeight) * 100 + "%",
  width: (canvasWidth / fieldSweep.frameWidth) * 100 + "%",
  height: (canvasHeight / fieldSweep.frameHeight) * 100 + "%",
};

/**
 * Applies the stylesheet's depth filter to single views. A filter on a moving
 * layer runs again for every frame at full screen size. Two small filtered
 * views last for a whole half-degree step. Safari has no canvas filter and
 * keeps using the stylesheet.
 */
function depthTone(slot: number, width: number) {
  const { brightness, contrast, blurPx } = getHeroDepthPresentation(
    slots[slot]!.depth,
  );
  const scale = fieldSweep.frameWidth / width;
  const filter =
    `brightness(${brightness}) contrast(${contrast}) blur(${blurPx * scale}px) ` +
    `drop-shadow(0 ${10 * scale}px ${12 * scale}px #0006)`;
  const held = [0, 1].map(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    return { ctx: canvas.getContext("2d"), view: null as View | null };
  });
  if (held.some(({ ctx }) => !ctx || !("filter" in ctx))) return null;
  const same = (a: View | null, b: View) => a?.[0] === b[0] && a[1] === b[1];
  return (view: View, other: View) => {
    const found = held.find((h) => same(h.view, view));
    if (found) return found.ctx!.canvas;
    const free = held.find((h) => !same(h.view, other))!;
    const ctx = free.ctx!;
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    ctx.filter = filter;
    paint(ctx, view, margin);
    free.view = view;
    return ctx.canvas;
  };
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
  const root = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const hit = useRef<HTMLSpanElement>(null);
  // Runs before the browser paints, so handing the filter back to the
  // stylesheet never shows an unfiltered or doubly filtered frame.
  useLayoutEffect(() => {
    const scene = root.current;
    const canvas = ref.current;
    const sources = scan.sweeps;
    if (!playing || !sources || !canvas || !scene?.offsetWidth) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const mask = maskContext();
    const target = hit.current;
    const outlines = new Map<number, string>();
    const sheets = new Map<number, HTMLImageElement | null>();
    const every = redrawEvery(scene.offsetWidth, slot, fieldInterval);
    const tone = depthTone(slot, scene.offsetWidth);
    let pose: { from: View; to: View; mix: number } | null = null;
    let hitFrame = -1;
    let skipped: number = every;
    let disposed = false;

    function load(index: number) {
      if (sheets.has(index)) return;
      sheets.set(index, null);
      const image = new window.Image();
      image.fetchPriority = "low";
      image.src = sources![index]!;
      void image
        .decode()
        .then(() => {
          if (!disposed && sheets.has(index)) sheets.set(index, image);
        })
        .catch(() => {
          // Keep the poster or last good pose if a sheet is unavailable.
        });
    }

    function draw(toned: boolean) {
      if (!pose || !ctx) return;
      const { from, to, mix } = pose;
      ctx.clearRect(0, 0, canvasWidth, canvasHeight);
      ctx.globalCompositeOperation = "lighter";
      for (const [view, other, share] of [
        [from, to, 1 - mix],
        [to, from, mix],
      ] as const) {
        if (!share) continue;
        ctx.globalAlpha = share;
        if (toned && tone) ctx.drawImage(tone(view, other), 0, 0);
        else paint(ctx, view, margin);
      }
    }

    const stop = onFieldFrame((passed) => {
      const ahead = elapsed.current + passed;
      const next = sweepPosition(ahead, slot);
      const { sheet, view, upcoming } = sweepSheet(next);
      const image = sheets.get(sheet);
      if (!image) {
        // Hold the pose until the sheet is ready instead of skipping ahead.
        load(sheet);
        return;
      }
      elapsed.current = ahead;
      if (upcoming !== null) load(upcoming);
      if (++skipped < every) return;
      skipped = 0;
      const index = Math.floor(view);
      // The other side returns after half a cycle, from the browser's cache.
      if (index)
        for (const held of sheets.keys())
          if (held >> 1 !== sheet >> 1 && held !== upcoming)
            sheets.delete(held);
      // Always draw a shared view from the same sheet. The two copies differ in
      // compression noise, which would flicker when the sheets change.
      const joint = index ? null : sweepJoint(sheet);
      const shared = joint && sheets.get(joint.sheet);
      pose = {
        from: shared ? [shared, joint.view] : [image, index],
        to: [image, index + 1],
        mix: view - index,
      };
      draw(true);
      if (!canvas.dataset.ready) canvas.dataset.ready = "true";
      if (tone && !canvas.dataset.toned) canvas.dataset.toned = "true";
      // Refresh the hit area every two degrees, away from the visible canvas.
      // Each change repaints, so do it only for a pointer that can use it.
      const nearest = Math.round(view / 4) * 4;
      const key = sheet * fieldSweep.steps + nearest;
      if (
        mask &&
        key !== hitFrame &&
        target?.closest(".specimen-field:hover")
      ) {
        hitFrame = key;
        if (!outlines.has(key)) {
          mask.clearRect(0, 0, maskWidth, maskHeight);
          paint(mask, [image, nearest], 0, maskWidth, maskHeight);
          outlines.set(key, silhouette(mask) ?? "");
        }
        target.style.clipPath = outlines.get(key) ?? "";
      }
    });
    return () => {
      disposed = true;
      stop();
      // The stylesheet's depth or highlight filter applies to a resting scan.
      draw(false);
      delete canvas.dataset.toned;
    };
  }, [scan.sweeps, slot, playing]);
  return (
    <div className="field-scan" ref={root}>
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
        width={canvasWidth}
        height={canvasHeight}
        style={canvasStyle}
        aria-hidden="true"
      />
    </div>
  );
}
