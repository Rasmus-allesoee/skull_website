"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

import type { TurntableMedia } from "@/domain/models/model";
import { containRect, turntableFrameAt } from "@/domain/models/turntable";

/** Pointer must rest this long before a hover starts downloading the sheet. */
const HOVER_INTENT_MS = 140;
/** Decoded sheets are large; release one this long after the last use. */
const RELEASE_AFTER_MS = 10_000;
/** Horizontal travel before a touch gesture becomes a scrub instead of a tap. */
const TOUCH_SLOP_PX = 8;

interface SheetDownload {
  blob: Promise<Blob>;
  progress: number | null;
  listeners: Set<(progress: number | null) => void>;
}

// Compressed sheets are shared across cards and catalog modes for the page
// lifetime; each card decodes its own bitmap only while in use.
const downloads = new Map<string, SheetDownload>();

function downloadSheet(src: string) {
  const existing = downloads.get(src);
  if (existing) return existing;
  const entry: SheetDownload = {
    progress: 0,
    listeners: new Set(),
    blob: Promise.resolve(new Blob()),
  };
  const report = (progress: number | null) => {
    entry.progress = progress;
    entry.listeners.forEach((listener) => listener(progress));
  };
  entry.blob = (async () => {
    const response = await fetch(src);
    if (!response.ok) throw new Error(`Turntable returned ${response.status}`);
    const total = Number(response.headers.get("content-length"));
    if (!response.body) return response.blob();
    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      report(total > 0 ? Math.min(1, received / total) : null);
    }
    report(1);
    return new Blob(chunks, { type: "image/webp" });
  })();
  entry.blob.catch(() => downloads.delete(src));
  downloads.set(src, entry);
  return entry;
}

async function decodeSheet(blob: Blob): Promise<CanvasImageSource> {
  if (typeof createImageBitmap === "function") return createImageBitmap(blob);
  const url = URL.createObjectURL(blob);
  try {
    const image = new window.Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function prefersSavingData() {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  return connection?.saveData === true;
}

/**
 * Model poster that turns the skull when scrubbed horizontally, on catalog
 * cards and in the specimen gallery. Frame 0
 * of the sheet is the poster itself, so the poster stays visible until the
 * pointer moves at least half a frame and the switch is seamless.
 */
export function ModelTurntablePreview({
  poster,
  turntable,
  label,
}: {
  poster: string;
  turntable: Omit<TurntableMedia, "bytes"> | null;
  label?: string;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = root.current;
    const view = canvas.current;
    if (!turntable || !host || !view) return;
    // Non-null bindings for the hoisted helpers below.
    const element: HTMLSpanElement = host;
    const surface: HTMLCanvasElement = view;
    const keyboardTarget = label ? element : element.closest("a");
    const sheet = turntable;
    let source: CanvasImageSource | null = null;
    let decoding: Promise<CanvasImageSource | null> | null = null;
    let disposed = false;
    let intent = 0;
    let release = 0;
    let frame = 0;
    let shown = false;
    // Scrub reference: the frame and pointer x when the current gesture began.
    let startFrame = 0;
    let startX = 0;
    let lastX = 0;
    let hovering = false;
    let touch: { id: number; x: number; y: number; scrubbing: boolean } | null =
      null;
    let suppressClick = false;

    const setPhase = (phase: "idle" | "loading" | "ready" | "failed") => {
      element.dataset.turntable = phase;
    };
    const setProgress = (progress: number | null) => {
      element.style.setProperty(
        "--turntable-progress",
        progress === null ? "" : String(progress),
      );
      element.dataset.turntableIndeterminate = String(progress === null);
    };

    function draw(index: number) {
      frame = index;
      const show = index !== 0 && source !== null;
      if (show && source) {
        const ratio = window.devicePixelRatio || 1;
        const width = Math.round(surface.clientWidth * ratio);
        const height = Math.round(surface.clientHeight * ratio);
        if (surface.width !== width || surface.height !== height) {
          surface.width = width;
          surface.height = height;
        }
        const context = surface.getContext("2d");
        if (!context) return;
        const box = containRect(
          width,
          height,
          sheet.frameWidth / sheet.frameHeight,
        );
        context.clearRect(0, 0, width, height);
        context.imageSmoothingQuality = "high";
        context.drawImage(
          source,
          (index % sheet.columns) * sheet.frameWidth,
          Math.floor(index / sheet.columns) * sheet.frameHeight,
          sheet.frameWidth,
          sheet.frameHeight,
          box.x,
          box.y,
          box.width,
          box.height,
        );
      }
      if (show !== shown) {
        shown = show;
        element.dataset.turntableFrame = show ? "turned" : "poster";
      }
    }

    function scheduleRelease() {
      window.clearTimeout(release);
      release = window.setTimeout(() => {
        if (hovering || touch) return;
        if (source && "close" in source) source.close();
        source = null;
        decoding = null;
        draw(0);
        surface.width = surface.height = 0;
        setPhase("idle");
      }, RELEASE_AFTER_MS);
    }

    function ensureLoaded() {
      window.clearTimeout(release);
      if (source || decoding) return;
      const download = downloadSheet(sheet.src);
      const listener = (progress: number | null) => setProgress(progress);
      download.listeners.add(listener);
      setProgress(download.progress);
      setPhase("loading");
      decoding = download.blob
        .then(decodeSheet)
        .then((decoded) => {
          if (disposed) {
            if ("close" in decoded) decoded.close();
            return null;
          }
          source = decoded;
          setPhase("ready");
          // Continue from wherever the pointer is now, without a jump.
          startFrame = frame;
          startX = lastX;
          if (frame !== 0) draw(frame);
          return decoded;
        })
        .catch(() => {
          decoding = null;
          if (!disposed) setPhase("failed");
          return null;
        })
        .finally(() => download.listeners.delete(listener));
    }

    function resetToPoster() {
      startFrame = 0;
      draw(0);
      scheduleRelease();
    }

    const onPointerEnter = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      hovering = true;
      lastX = startX = event.clientX;
      startFrame = 0;
      if (source) return;
      if (prefersSavingData()) return;
      window.clearTimeout(intent);
      intent = window.setTimeout(() => {
        if (hovering) ensureLoaded();
      }, HOVER_INTENT_MS);
    };
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      hovering = false;
      window.clearTimeout(intent);
      resetToPoster();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch" || !event.isPrimary) return;
      touch = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        scrubbing: false,
      };
      suppressClick = false;
      lastX = event.clientX;
      ensureLoaded();
    };
    const onPointerMove = (event: PointerEvent) => {
      lastX = event.clientX;
      const width = element.clientWidth;
      if (event.pointerType === "touch") {
        if (!touch || touch.id !== event.pointerId) return;
        if (!touch.scrubbing) {
          const dx = event.clientX - touch.x;
          if (
            Math.abs(dx) < TOUCH_SLOP_PX ||
            Math.abs(dx) <= Math.abs(event.clientY - touch.y)
          )
            return;
          touch.scrubbing = true;
          suppressClick = true;
          startFrame = frame;
          startX = event.clientX;
        }
      } else if (!hovering) return;
      if (source)
        draw(
          turntableFrameAt(
            startFrame,
            event.clientX - startX,
            width,
            sheet.frames,
          ),
        );
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (touch?.id !== event.pointerId) return;
      touch = null;
      // A touched card keeps its turned pose; the decoded sheet is released later.
      scheduleRelease();
    };
    const onClick = (event: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return;
      if (event.key === "Escape" && frame !== 0) {
        resetToPoster();
        return;
      }
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      const next = (frame + step + sheet.frames) % sheet.frames;
      ensureLoaded();
      frame = next;
      if (source) draw(next);
    };
    const onBlur = () => {
      if (!hovering && !touch) resetToPoster();
    };

    element.addEventListener("pointerenter", onPointerEnter);
    element.addEventListener("pointerleave", onPointerLeave);
    element.addEventListener("pointerdown", onPointerDown);
    element.addEventListener("pointermove", onPointerMove);
    element.addEventListener("pointerup", onPointerEnd);
    element.addEventListener("pointercancel", onPointerEnd);
    element.addEventListener("click", onClick, true);
    keyboardTarget?.addEventListener("keydown", onKeyDown);
    keyboardTarget?.addEventListener("blur", onBlur);
    setPhase("idle");
    return () => {
      disposed = true;
      window.clearTimeout(intent);
      window.clearTimeout(release);
      if (source && "close" in source) source.close();
      element.removeEventListener("pointerenter", onPointerEnter);
      element.removeEventListener("pointerleave", onPointerLeave);
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointermove", onPointerMove);
      element.removeEventListener("pointerup", onPointerEnd);
      element.removeEventListener("pointercancel", onPointerEnd);
      element.removeEventListener("click", onClick, true);
      keyboardTarget?.removeEventListener("keydown", onKeyDown);
      keyboardTarget?.removeEventListener("blur", onBlur);
    };
  }, [turntable, label]);

  // A span, so the preview is valid inside a button as well as a link.
  return (
    <span
      ref={root}
      tabIndex={label ? 0 : undefined}
      role={label ? "group" : undefined}
      aria-label={label}
      className="model-turntable"
      data-turntable={turntable ? "idle" : undefined}
      data-turntable-frame="poster"
    >
      <Image src={poster} alt="" fill unoptimized />
      {turntable && (
        <>
          <canvas
            ref={canvas}
            className="model-turntable-canvas"
            aria-hidden="true"
            width={0}
            height={0}
          />
          <span className="model-turntable-progress" aria-hidden="true" />
        </>
      )}
    </span>
  );
}
