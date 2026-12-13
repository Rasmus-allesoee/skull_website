"use client";

import { useEffect, useRef, useState } from "react";

import { SubjectImage } from "@/components/SubjectImage";
import type { MediaAsset } from "@/domain/content/types";

/**
 * Changing angles replaces a whole grid at once. Native lazy loading may
 * queue several screens of images ahead of a search, so only mount the
 * replacement near the viewport. The static lateral grid needs no observer.
 */
export function AlternatePhoto({
  asset,
  sizes,
}: {
  asset: MediaAsset;
  sizes: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(
    () => typeof IntersectionObserver === "undefined",
  );
  useEffect(() => {
    if (ready) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          setReady(true);
        }
      },
      { rootMargin: "120px 0px" },
    );
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, [ready]);
  return (
    <div ref={stage} className="collection-card-image">
      {ready ? (
        <SubjectImage asset={asset} sizes={sizes} />
      ) : (
        <span className="visually-hidden">{asset.alt}</span>
      )}
    </div>
  );
}
