"use client";

import { useId, useRef, useState, type ReactNode } from "react";

/** Popover width in rem; matches the `.info-hint` and `.model-hint` CSS. */
const hintWidthRem = 16;

function InfoIcon() {
  return (
    <svg
      className="info-hint-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.01" />
    </svg>
  );
}

/**
 * An information button whose explanation opens as a popover: previewed on
 * mouse hover, pinned by click, tap, Enter or Space, and dismissed by Escape,
 * an outside click or scrolling its button away.
 */
export function InfoHint({
  topic,
  children,
  buttonClassName = "info-hint-button",
  className = "info-hint",
  icon = <InfoIcon />,
}: {
  topic: string;
  children: ReactNode;
  buttonClassName?: string;
  className?: string;
  icon?: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const hovering = useRef(false);
  const anchorTop = useRef(0);
  // Stable, so the scroll listener added on opening can be removed on closing.
  // Scroll events queued before opening must not close it: only a moved button does.
  const [followScroll] = useState(() => () => {
    const popover = note.current;
    const top = button.current?.getBoundingClientRect().top ?? 0;
    if (
      popover?.matches(":popover-open") &&
      Math.abs(top - anchorTop.current) > 2
    )
      popover.hidePopover();
  });
  function hide() {
    const popover = note.current;
    if (popover?.matches(":popover-open")) popover.hidePopover();
  }
  function show() {
    const popover = note.current;
    if (popover && !popover.matches(":popover-open")) popover.showPopover();
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className={buttonClassName}
        aria-label={`About ${topic}`}
        popoverTarget={id}
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return;
          hovering.current = !note.current?.matches(":popover-open");
          show();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "mouse" || !hovering.current) return;
          hovering.current = false;
          hide();
        }}
        onClick={(event) => {
          // A click during the hover preview keeps the note open.
          if (!hovering.current) return;
          hovering.current = false;
          event.preventDefault();
        }}
      >
        {icon}
      </button>
      <div
        ref={note}
        id={id}
        popover="auto"
        className={className}
        onBeforeToggle={(event) => {
          const anchor = button.current?.getBoundingClientRect();
          const popover = note.current;
          if (event.newState !== "open" || !anchor || !popover) return;
          // Placed before display, so this uses the CSS width rather than a measurement.
          const rem = parseFloat(
            getComputedStyle(document.documentElement).fontSize,
          );
          const width = Math.min(hintWidthRem * rem, innerWidth - rem);
          const left = Math.min(
            Math.max(rem / 2, anchor.left + anchor.width / 2 - width / 2),
            innerWidth - width - rem / 2,
          );
          const above = anchor.bottom > innerHeight * 0.6;
          anchorTop.current = anchor.top;
          Object.assign(popover.style, {
            left: `${left}px`,
            top: above ? "auto" : `${anchor.bottom + 6}px`,
            bottom: above ? `${innerHeight - anchor.top + 6}px` : "auto",
          });
          addEventListener("scroll", followScroll, { capture: true });
        }}
        onToggle={(event) => {
          if (event.newState === "open") return;
          hovering.current = false;
          removeEventListener("scroll", followScroll, { capture: true });
        }}
      >
        {children}
      </div>
    </>
  );
}
