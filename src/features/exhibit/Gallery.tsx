"use client";

import Image from "next/image";
import {
  type KeyboardEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { ExhibitIcon } from "./ExhibitIcon";
import { EmbeddedModelFrame } from "./EmbeddedModelFrame";
import { GalleryPhotoStage, type GalleryNavigation } from "./GalleryPhotoStage";
import { canonicalViewLabels, type MediaAsset } from "@/domain/content/types";
import type { TurntableMedia } from "@/domain/models/model";
import { ModelTurntablePreview } from "@/features/catalog/ModelTurntablePreview";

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

/** The 3D view follows the lateral photograph so it is visible without scrolling the rail. */
function modelSlotFor(assets: MediaAsset[]) {
  const lateral = assets.findIndex((asset) => asset.view === "lateral");
  return lateral >= 0 ? lateral + 1 : Math.min(1, assets.length);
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
    turntable: TurntableMedia | null;
    downloadBytes: number;
  } | null;
}) {
  // A native fragment link preserves an early click while the gallery hydrates.
  const modelRequested = useSyncExternalStore(
    subscribeToFragment,
    hasModelFragment,
    () => false,
  );
  const gallery = useRef<HTMLElement>(null);
  const [wide, setWide] = useState(false);
  const layoutButton = (
    <button
      type="button"
      className="gallery-width"
      aria-pressed={wide}
      title={
        wide
          ? "Restore the record beside the gallery"
          : "Move the record below the gallery"
      }
      onClick={() => {
        setWide(!wide);
        requestAnimationFrame(() =>
          gallery.current?.scrollIntoView({
            block: "start",
            behavior: "instant",
          }),
        );
      }}
    >
      <ExhibitIcon name="wide" />
      Wide view
    </button>
  );
  const [requestedPhoto, setRequestedPhoto] = useState(0);
  // The viewer downloads only after the visitor chooses to load it; once
  // loaded, returning to the 3D view shows it again directly.
  const [modelLoaded, setModelLoaded] = useState(false);
  const modelSlot = model ? modelSlotFor(assets) : -1;
  const viewCount = assets.length + (model ? 1 : 0);
  const modelActive = !!model && modelRequested;
  const photoIndex = requestedPhoto % Math.max(1, assets.length);
  const photoAt = (view: number) =>
    model && view > modelSlot ? view - 1 : view;
  const viewOf = (photo: number) =>
    model && photo >= modelSlot ? photo + 1 : photo;
  const activeIndex = modelActive ? modelSlot : viewOf(photoIndex);
  const activeAsset = assets[photoIndex];
  const megabytes = model ? (model.downloadBytes / 1e6).toFixed(1) : "";

  function selectIndex(index: number) {
    const next = (index + viewCount) % viewCount;
    const nextModel = next === modelSlot;
    if (
      nextModel &&
      document.fullscreenElement?.classList.contains("gallery-main")
    )
      void document.exitFullscreen();
    if (model) setModelFragment(nextModel);
    if (!nextModel) setRequestedPhoto(photoAt(next));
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

  function handleModelKeyDown(event: KeyboardEvent<HTMLElement>) {
    const to = (
      {
        ArrowLeft: "previous",
        ArrowRight: "next",
        Home: "first",
        End: "last",
      } as const
    )[event.key];
    if (!to || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    navigate(to);
  }

  if (!activeAsset) {
    return (
      <section
        className="gallery gallery-empty"
        aria-labelledby="gallery-title"
      >
        <h2 className="visually-hidden" id="gallery-title">
          Specimen views
        </h2>
        <p>No reviewed media is available for this specimen.</p>
      </section>
    );
  }

  function photoThumbnail(asset: MediaAsset, index: number) {
    const selected = !modelActive && index === photoIndex;
    return (
      <button
        type="button"
        key={asset.view}
        className={selected ? "is-selected" : undefined}
        aria-pressed={selected}
        aria-label={`Show ${canonicalViewLabels[asset.view].toLowerCase()} view`}
        onClick={() => selectIndex(viewOf(index))}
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
    );
  }

  const thumbnails = assets.map(photoThumbnail);
  if (model)
    thumbnails.splice(
      modelSlot,
      0,
      <a
        key="model"
        href={modelFragment}
        className={
          modelActive
            ? "is-selected gallery-model-thumbnail"
            : "gallery-model-thumbnail"
        }
        aria-current={modelActive || undefined}
        aria-label={`Show 3D model (${megabytes} MB)`}
        onClick={(event) => {
          // Leave native navigation available before hydration and for
          // modified clicks.
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
            return;
          event.preventDefault();
          selectIndex(modelSlot);
        }}
      >
        <div className="gallery-model-thumbnail-media">
          <ModelTurntablePreview
            poster={model.poster}
            turntable={model.turntable}
          />
        </div>
        <span>3D model</span>
      </a>,
    );

  return (
    <section
      ref={gallery}
      data-wide={wide || undefined}
      className="gallery"
      aria-labelledby="gallery-title"
    >
      <div className="gallery-heading">
        <h2 className="visually-hidden" id="gallery-title">
          Specimen views
        </h2>
        <div className="gallery-heading-meta">
          {model && (
            <a
              className="gallery-model-entry"
              href={model.href}
              title="Open the full-page 3D viewer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M12 3 3 8v8l9 5 9-5V8l-9-5Zm0 10L3 8m9 5 9-5m-9 5v8" />
              </svg>
              Explore in 3D<span aria-hidden="true"> ↗</span>
            </a>
          )}
          <p className="gallery-count" aria-live="polite">
            {activeIndex + 1} / {viewCount} ·{" "}
            {modelActive ? "3D model" : canonicalViewLabels[activeAsset.view]}
          </p>
        </div>
      </div>

      <div className="gallery-viewer">
        <div
          id={model ? modelFragment.slice(1) : undefined}
          className="gallery-main"
        >
          {modelActive && model ? (
            <>
              {modelLoaded ? (
                <EmbeddedModelFrame
                  key={model.href}
                  href={model.href}
                  title={model.title}
                />
              ) : (
                <div
                  className="gallery-stage gallery-model-preview"
                  onKeyDown={handleModelKeyDown}
                >
                  <button
                    type="button"
                    className="gallery-model-load"
                    aria-label={`Load 3D model (${megabytes} MB)`}
                    onClick={() => setModelLoaded(true)}
                  >
                    <ModelTurntablePreview
                      poster={model.poster}
                      turntable={model.turntable}
                    />
                    <span className="gallery-model-caption" aria-hidden="true">
                      3D model
                      {model.turntable && (
                        <>
                          {" · "}
                          <span className="desktop-gallery-hint">
                            Move across to turn
                          </span>
                          <span className="touch-gallery-hint">
                            Swipe to turn
                          </span>
                        </>
                      )}
                    </span>
                    <span
                      className="gallery-model-load-label"
                      aria-hidden="true"
                    >
                      Load 3D model <small>{megabytes} MB</small>
                    </span>
                  </button>
                </div>
              )}
              <div
                className="gallery-controls"
                role="group"
                aria-label="Gallery controls"
              >
                <button type="button" onClick={() => navigate("previous")}>
                  <span aria-hidden="true">←</span> Previous
                </button>
                {layoutButton}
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
              layoutButton={layoutButton}
            />
          )}
          {!modelActive && activeAsset.quality === "non_standard" && (
            <PhotoNote />
          )}
        </div>

        <div className="gallery-thumbnails" aria-label="Choose specimen view">
          {thumbnails}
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
                {asset.quality === "non_standard" && <PhotoNote />}
              </li>
            ))}
          </ol>
        </div>
      </noscript>
    </section>
  );
}

function PhotoNote() {
  return (
    <p className="photo-note">
      Non-standard photograph ·{" "}
      <a href="/contribute/photo-guide" aria-label="See the photo guide">
        ⓘ Photo guide
      </a>
    </p>
  );
}
