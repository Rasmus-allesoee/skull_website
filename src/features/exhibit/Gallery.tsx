"use client";

import Image from "next/image";
import { useState, useSyncExternalStore } from "react";

import { EmbeddedModelFrame } from "./EmbeddedModelFrame";
import { GalleryPhotoStage, type GalleryNavigation } from "./GalleryPhotoStage";
import { canonicalViewLabels, type MediaAsset } from "@/domain/content/types";

const modelFragment = "#specimen-3d";

function subscribeToFragment(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

function hasModelFragment() {
  return window.location.hash === modelFragment;
}

function setModelFragment(active: boolean) {
  if (hasModelFragment() === active) return;
  const url = new URL(window.location.href);
  url.hash = active ? modelFragment : "";
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

export function Gallery({
  assets,
  commonName,
  model = null,
}: {
  assets: MediaAsset[];
  commonName: string;
  model?: {
    href: string;
    title: string;
    poster: string;
    downloadBytes: number;
  } | null;
}) {
  // A native fragment link preserves an early click while the gallery hydrates.
  const modelRequested = useSyncExternalStore(
    subscribeToFragment,
    hasModelFragment,
    () => false,
  );
  const [requestedIndex, setActiveIndex] = useState(0);
  const viewCount = assets.length + (model ? 1 : 0);
  const modelActive = !!model && modelRequested;
  const activeIndex = modelActive
    ? assets.length
    : requestedIndex % Math.max(1, assets.length);
  const activeAsset =
    assets[modelActive ? Math.max(0, assets.length - 1) : activeIndex];

  function selectIndex(index: number) {
    const next = (index + viewCount) % viewCount;
    const nextModel = !!model && next === assets.length;
    if (model) setModelFragment(nextModel);
    if (!nextModel) setActiveIndex(next);
  }

  function navigate(to: GalleryNavigation) {
    selectIndex(
      to === "first"
        ? 0
        : to === "last"
          ? viewCount - 1
          : activeIndex + (to === "next" ? 1 : -1),
    );
  }

  if (!activeAsset) {
    return (
      <section
        className="gallery gallery-empty"
        aria-labelledby="gallery-title"
      >
        <h2 id="gallery-title">Specimen photography</h2>
        <p>No reviewed media is available for this specimen.</p>
      </section>
    );
  }

  return (
    <section className="gallery" aria-labelledby="gallery-title">
      <div className="gallery-heading">
        <h2 id="gallery-title">Specimen photography</h2>
        {model && (
          <a
            className="gallery-model-entry"
            aria-label="Explore in 3D"
            title="Explore in 3D"
            href={model.href}
          >
            3D ↗
          </a>
        )}
        <p className="gallery-count" aria-live="polite">
          {activeIndex + 1} / {viewCount} ·{" "}
          {modelActive ? "3D model" : canonicalViewLabels[activeAsset.view]}
        </p>
      </div>

      <div className="gallery-viewer">
        <div
          id={model ? modelFragment.slice(1) : undefined}
          className="gallery-main"
        >
          {modelActive && model ? (
            <>
              <EmbeddedModelFrame
                key={model.href}
                href={model.href}
                title={model.title}
              />
              <div
                className="gallery-controls"
                role="group"
                aria-label="Gallery controls"
              >
                <button type="button" onClick={() => navigate("previous")}>
                  <span aria-hidden="true">←</span> Previous
                </button>
                <button type="button" onClick={() => selectIndex(0)}>
                  Photographs
                </button>
                <button type="button" onClick={() => navigate("next")}>
                  Next <span aria-hidden="true">→</span>
                </button>
              </div>
            </>
          ) : (
            <GalleryPhotoStage
              asset={activeAsset}
              commonName={commonName}
              onNavigate={navigate}
            />
          )}
        </div>

        <div className="gallery-thumbnails" aria-label="Choose specimen view">
          {assets.map((asset, index) => (
            <button
              type="button"
              key={asset.view}
              className={index === activeIndex ? "is-selected" : undefined}
              aria-pressed={index === activeIndex}
              aria-label={`Show ${canonicalViewLabels[asset.view].toLowerCase()} view`}
              onClick={() => selectIndex(index)}
            >
              <Image
                src={asset.publicPath}
                alt=""
                width={asset.width}
                height={asset.height}
                sizes="220px"
                quality={70}
              />
              <span>{canonicalViewLabels[asset.view]}</span>
            </button>
          ))}
          {model && (
            <a
              href={modelFragment}
              className={
                modelActive
                  ? "is-selected gallery-model-thumbnail"
                  : "gallery-model-thumbnail"
              }
              aria-current={modelActive || undefined}
              aria-label={`Show 3D model (${(model.downloadBytes / 1e6).toFixed(1)} MB)`}
              onClick={(event) => {
                // Leave native navigation available before hydration and for
                // modified clicks. Once ready, the embedded stage owns scroll.
                if (
                  event.altKey ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.shiftKey
                )
                  return;
                event.preventDefault();
                selectIndex(assets.length);
              }}
            >
              <Image
                src={model.poster}
                alt=""
                width={1000}
                height={580}
                unoptimized
              />
              <span>3D model</span>
            </a>
          )}
        </div>
      </div>

      <noscript>
        <div className="no-script-gallery">
          <p>All specimen views (interactive controls require JavaScript):</p>
          <ol>
            {assets.map((asset) => (
              <li key={asset.view}>
                <Image
                  src={asset.publicPath}
                  alt={asset.alt}
                  width={asset.width}
                  height={asset.height}
                />
                <span>{canonicalViewLabels[asset.view]}</span>
              </li>
            ))}
          </ol>
        </div>
      </noscript>
    </section>
  );
}
