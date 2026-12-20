"use client";
import { useEffect, useRef, type ReactNode } from "react";

export function GuideCitation({
  id,
  number,
  children,
}: {
  id: string;
  number: number;
  children: ReactNode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const pinned = useRef(false);
  const timer = useRef<number>(undefined);
  function place() {
    const box = card.current!;
    const rect = trigger.current!.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > innerHeight) {
      box.hidePopover();
      return;
    }
    const gap = 8;
    const left = rect.left + (rect.width - box.offsetWidth) / 2;
    const above = rect.top - box.offsetHeight - gap;
    const top =
      above >= gap
        ? above
        : Math.min(innerHeight - box.offsetHeight - gap, rect.bottom + gap);
    box.style.left =
      Math.max(gap, Math.min(innerWidth - box.offsetWidth - gap, left)) + "px";
    box.style.top = Math.max(gap, top) + "px";
  }
  function preview() {
    clearTimeout(timer.current);
    const box = card.current!;
    if (!box.showPopover || box.matches(":popover-open")) return;
    pinned.current = false;
    box.showPopover();
    place();
  }
  useEffect(() => {
    const box = card.current!;
    function track() {
      const open = box.matches(":popover-open");
      if (open) {
        place();
        window.addEventListener("scroll", place);
        window.addEventListener("resize", place);
      } else stop();
    }
    function stop() {
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    }
    box.addEventListener("toggle", track);
    return () => {
      stop();
      clearTimeout(timer.current);
      box.removeEventListener("toggle", track);
    };
  }, []);
  return (
    <span
      className="prep-citation"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") preview();
      }}
      onPointerLeave={() => {
        timer.current = window.setTimeout(() => {
          if (
            !pinned.current &&
            !card.current?.contains(document.activeElement)
          )
            card.current?.hidePopover?.();
        }, 220);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget))
          card.current?.hidePopover?.();
      }}
    >
      <button
        type="button"
        ref={trigger}
        popoverTarget={id}
        aria-label={`Show reference ${number}`}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) preview();
        }}
        onClick={(e) => {
          if (!card.current?.showPopover) return;
          e.preventDefault();
          if (pinned.current && card.current.matches(":popover-open"))
            card.current.hidePopover();
          else {
            preview();
            pinned.current = true;
          }
        }}
      >
        [{number}]
      </button>
      <span ref={card} id={id} popover="auto" className="prep-citation-popover">
        {children}
      </span>
    </span>
  );
}
