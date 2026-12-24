"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

/** A dot answers from this far away, in CSS pixels. */
const reach = 14;
const gap = 12;

const HideTip = createContext(() => {});
/** Closes the tooltip when its mark is about to disappear. */
export const useHideTip = () => useContext(HideTip);

interface Tip {
  text: string;
  sex: string | null;
  /** The point the tooltip belongs to, in viewport pixels. */
  x: number;
  top: number;
  bottom: number;
}

/** The nearest dot of a chart, so that small marks are easy to hit. */
function nearestDot(chart: SVGSVGElement, x: number, y: number) {
  const scale = chart.clientWidth / chart.viewBox.baseVal.width;
  const box = chart.getBoundingClientRect();
  let best: { dot: SVGCircleElement; distance: number } | null = null;
  for (const dot of chart.querySelectorAll<SVGCircleElement>(
    "circle[data-tip]",
  )) {
    const distance = Math.hypot(
      box.left + dot.cx.baseVal.value * scale - x,
      box.top + dot.cy.baseVal.value * scale - y,
    );
    if (distance <= reach && (!best || distance < best.distance))
      best = { dot, distance };
  }
  return best?.dot ?? null;
}

/**
 * Shows the `data-tip` text of the chart mark under the pointer at once. The
 * marks stay server-rendered. Every fact is also printed beside the marks or
 * in the reference table, so the tooltip is hidden from assistive technology.
 */
export function ChartTips({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const bubble = useRef<HTMLDivElement>(null);
  const active = useRef<Element | null>(null);
  const [current, setCurrent] = useState<Tip | null>(null);

  function select(mark: Element | null) {
    if (mark === active.current) return;
    active.current?.removeAttribute("data-active");
    mark?.setAttribute("data-active", "");
    active.current = mark;
  }
  function hide() {
    select(null);
    setCurrent(null);
  }
  function follow(event: ReactPointerEvent) {
    const target = event.target as Element;
    const chart = target.closest<SVGSVGElement>("svg[data-chart]");
    const direct = target.closest("[data-tip]");
    const mark =
      chart && !direct?.hasAttribute("data-tip-first")
        ? (nearestDot(chart, event.clientX, event.clientY) ?? direct)
        : direct;
    if (!mark) return hide();
    select(mark);
    const box = mark.getBoundingClientRect();
    // Large areas and wide lanes are followed; small marks hold the tooltip.
    const large = box.width > 40;
    const tall = box.height > 80;
    const group = mark.closest("[data-tip-group]");
    const more = group?.getAttribute("data-tip-group");
    const hint =
      mark.closest("[data-place]") &&
      (event.pointerType === "mouse" ? "Click to hide" : "Tap again to hide");
    setCurrent({
      text: [mark.getAttribute("data-tip"), more, hint]
        .filter(Boolean)
        .join("\n"),
      sex: mark.closest("[data-sex]")?.getAttribute("data-sex") ?? null,
      x: large ? event.clientX : box.left + box.width / 2,
      top: tall ? event.clientY : box.top,
      bottom: tall ? event.clientY : box.bottom,
    });
  }

  useLayoutEffect(() => {
    const element = bubble.current;
    if (!element || !current) return;
    const { offsetWidth: width, offsetHeight: height } = element;
    const left = Math.min(
      Math.max(8, current.x - width / 2),
      document.documentElement.clientWidth - width - 8,
    );
    const above = current.top - height - gap;
    element.style.left = `${left}px`;
    element.style.top = `${above < 8 ? current.bottom + gap : above}px`;
  }, [current]);

  const open = current !== null;
  useEffect(() => {
    if (!open) return;
    const close = () => {
      active.current?.removeAttribute("data-active");
      active.current = null;
      setCurrent(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    // A tap elsewhere closes it; a tap on another mark opens that one next.
    const onPress = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") close();
    };
    addEventListener("scroll", close, { capture: true, passive: true });
    addEventListener("pointerdown", onPress);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("scroll", close, { capture: true });
      removeEventListener("pointerdown", onPress);
      removeEventListener("keydown", onKey);
    };
  }, [open]);

  const [title, ...facts] = current?.text.split("\n") ?? [];
  return (
    <div
      className={className}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse") follow(event);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") hide();
      }}
      onPointerUp={(event) => {
        if (event.pointerType !== "mouse") follow(event);
      }}
    >
      <HideTip value={hide}>{children}</HideTip>
      {current && (
        <div
          ref={bubble}
          className={`chart-tip${current.sex ? ` is-${current.sex}` : ""}`}
          aria-hidden="true"
        >
          <strong>{title}</strong>
          {facts.map((fact) => {
            const [label, value] = fact.split("\t");
            return value === undefined ? (
              <span key={fact} className="chart-tip-note">
                {label}
              </span>
            ) : (
              <span key={fact}>
                {label}
                <b>{value}</b>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
