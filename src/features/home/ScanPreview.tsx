import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { arc, arcFrames } from "@/domain/home/motion";
import type { FieldSubject } from "@/data/home";

// The same-origin render has real transparency. Sample each horizontal span
// once so transparent corners don't steal hits from the next plane.
function silhouette(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 80;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(image, 0, 0, 80, 48);
  const bytes = ctx.getImageData(0, 0, 80, 48).data;
  const left: string[] = [],
    right: string[] = [];
  for (let y = 0; y < 48; y++) {
    let a = 80,
      b = -1;
    for (let x = 0; x < 80; x++)
      if (bytes[(y * 80 + x) * 4 + 3]! > 96) {
        a = Math.min(a, x);
        b = x;
      }
    if (b >= 0) {
      left.push((a / 80) * 100 + "% " + (y / 48) * 100 + "%");
      right.unshift(((b + 1) / 80) * 100 + "% " + ((y + 1) / 48) * 100 + "%");
    }
  }
  if (left.length) return "polygon(" + left.concat(right).join(",") + ")";
}

export function ScanPreview({
  scan,
  slot,
  playing,
  focused,
}: {
  scan: NonNullable<FieldSubject["scan"]>;
  slot: number;
  playing: boolean;
  focused: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const [clip, setClip] = useState<string>();
  useEffect(() => {
    const canvas = ref.current;
    if (!playing || !scan.motion || !canvas || !canvas.offsetWidth) return;
    const ctx = canvas.getContext("2d");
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
      const time = elapsed.current / (2650 + slot * 127);
      const position =
        arc.middle + (slot % 2 ? 1 : -1) * Math.sin(time) * (arc.middle - 1);
      const index = Math.floor(position);
      const mix = position - index;
      ctx!.clearRect(0, 0, arc.width, arc.height);
      // Alpha-weight adjacent half-degree renders for sub-frame movement.
      ctx!.globalCompositeOperation = "lighter";
      for (const i of [index, Math.min(index + 1, arcFrames - 1)]) {
        ctx!.globalAlpha = i === index ? 1 - mix : mix;
        ctx!.drawImage(
          sheet,
          (i % arc.columns) * arc.width,
          Math.floor(i / arc.columns) * arc.height,
          arc.width,
          arc.height,
          0,
          0,
          arc.width,
          arc.height,
        );
      }
      if (!canvas!.dataset.ready) canvas!.dataset.ready = "true";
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
      <span style={{ clipPath: focused ? undefined : clip }} />
      <Image
        src={scan.poster}
        alt=""
        width={1000}
        height={580}
        unoptimized
        loading={slot < 3 ? "eager" : "lazy"}
        onLoad={(event) => {
          if (scan.motion) setClip(silhouette(event.currentTarget));
        }}
      />
      <canvas
        ref={ref}
        width={arc.width}
        height={arc.height}
        aria-hidden="true"
      />
    </div>
  );
}
