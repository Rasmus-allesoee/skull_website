"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import { InspectionHeader } from "@/components/InspectionHeader";
import { useId, useRef, useSyncExternalStore, type MouseEvent } from "react";
import type { GuideMediaAsset } from "@/domain/guides/guide";

const subscribeToHydration = () => () => {};
const getClientHydrationSnapshot = () => true;
const getServerHydrationSnapshot = () => false;

export function PreparationImageLightbox({
  asset,
  label,
  thumbnail = false,
  condition = false,
}: {
  asset: GuideMediaAsset;
  label: string;
  thumbnail?: boolean;
  condition?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLAnchorElement>(null);
  const mounted = useSyncExternalStore(
    subscribeToHydration,
    getClientHydrationSnapshot,
    getServerHydrationSnapshot,
  );
  const titleId = useId();
  const imageSrc = `${asset.publicPath}?v=${asset.bytes}`;

  function openPreview(event: MouseEvent<HTMLAnchorElement>) {
    const dialog = dialogRef.current;
    if (!dialog || typeof dialog.showModal !== "function") return;
    event.preventDefault();
    event.stopPropagation();
    dialog.showModal();
  }

  function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) dialogRef.current?.close();
  }

  return (
    <>
      <a
        ref={triggerRef}
        className={
          condition
            ? "prep-condition-thumbnail"
            : thumbnail
              ? "prep-image-thumbnail-link"
              : "prep-inline-link prep-image-link"
        }
        href={imageSrc}
        aria-label={condition ? `Enlarge ${asset.alt}` : `Show image: ${label}`}
        onClick={openPreview}
      >
        {thumbnail || condition ? (
          <Image
            className={condition ? undefined : "prep-image-thumbnail"}
            src={imageSrc}
            width={asset.width}
            height={asset.height}
            alt=""
            unoptimized
          />
        ) : (
          label
        )}
      </a>
      {mounted &&
        createPortal(
          <dialog
            ref={dialogRef}
            className={`collection-preview-dialog prep-viewer ${condition ? "prep-condition-lightbox" : "prep-image-lightbox"}`}
            style={{
              width: `min(54rem, max(20rem, 70dvh * ${asset.width / asset.height}))`,
            }}
            aria-labelledby={titleId}
            onClick={closeOnBackdrop}
            onClose={() => triggerRef.current?.focus({ preventScroll: true })}
          >
            <div className="prep-viewer-frame">
              <InspectionHeader
                titleId={titleId}
                title={condition ? label : "Preparation photograph"}
                closeLabel="Close image"
                context={
                  <a href={imageSrc} target="_blank" rel="noreferrer">
                    Full size ↗
                  </a>
                }
              />
              <Image
                src={imageSrc}
                width={asset.width}
                height={asset.height}
                alt={asset.alt}
                unoptimized
              />
              <p>
                {asset.caption}
                {asset.provenance === "owner-photograph" && (
                  <span> Photo by {asset.credit}</span>
                )}
              </p>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
