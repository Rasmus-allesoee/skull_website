"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/** Own the frame height and the parent-document fullscreen fallback. */
export function EmbeddedModelFrame({
  href,
  title,
}: {
  href: string;
  title: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const [controlsHeight, setControlsHeight] = useState(0);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const element = root.current;
    const bounds = element?.getBoundingClientRect();
    if (bounds && (bounds.top < 0 || bounds.bottom > window.innerHeight))
      element?.scrollIntoView({ block: "start", behavior: "instant" });
    const receive = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== iframe.current?.contentWindow
      )
        return;
      if (
        event.data?.type === "skull-collection:model-expansion" &&
        typeof event.data.expanded === "boolean"
      ) {
        setExpanded(event.data.expanded);
      } else if (
        event.data?.type === "skull-collection:model-controls-height"
      ) {
        const height = event.data.controlsHeight;
        if (
          Number.isInteger(height) &&
          height >= 0 &&
          height <= window.innerHeight
        )
          setControlsHeight(height);
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const scrollY = window.scrollY;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const siblings: { element: HTMLElement; inert: boolean }[] = [];
    let ancestor: HTMLElement | null = root.current;
    while (ancestor?.parentElement) {
      for (const sibling of ancestor.parentElement.children)
        if (sibling instanceof HTMLElement && sibling !== ancestor) {
          siblings.push({ element: sibling, inert: sibling.inert });
          sibling.setAttribute("inert", "");
        }
      if (ancestor.parentElement === document.body) break;
      ancestor = ancestor.parentElement;
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape")
        iframe.current?.contentWindow?.postMessage(
          { type: "skull-collection:model-close-expansion" },
          window.location.origin,
        );
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = oldOverflow;
      for (const { element, inert } of siblings)
        if (!inert) element.removeAttribute("inert");
      document.removeEventListener("keydown", escape);
      window.scrollTo({ top: scrollY, behavior: "instant" });
    };
  }, [expanded]);
  return (
    <div
      ref={root}
      className={["gallery-model-stage", expanded && "gallery-model-expanded"]
        .filter(Boolean)
        .join(" ")}
      style={
        {
          "--gallery-model-controls-height": `${controlsHeight}px`,
        } as CSSProperties
      }
      role={expanded ? "dialog" : undefined}
      aria-modal={expanded || undefined}
      aria-label={expanded ? `${title} expanded viewer` : undefined}
    >
      <iframe
        ref={iframe}
        src={`${href}/embed#load`}
        title={`Interactive 3D model of ${title}`}
        allowFullScreen
      />
      <noscript>
        <a href={href}>Explore the 3D model</a>
      </noscript>
    </div>
  );
}
