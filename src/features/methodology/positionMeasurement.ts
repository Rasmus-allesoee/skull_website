/** Work in layout pixels even when the visible viewport is pinch-zoomed. */
export function positionMeasurement(panel: HTMLElement, trigger: SVGGElement) {
  const viewport = window.visualViewport;
  const scale = viewport?.scale ?? 1;
  const gap = 10 / scale;
  const left = (viewport?.offsetLeft ?? 0) + gap;
  const top = (viewport?.offsetTop ?? 0) + gap;
  const right =
    left + (viewport?.width ?? document.documentElement.clientWidth) - gap * 2;
  const bottom = top + (viewport?.height ?? innerHeight) - gap * 2;
  const badge = trigger
    .querySelector(".measurement-number-backdrop")!
    .getBoundingClientRect();
  const line = trigger
    .querySelector(".measurement-line")!
    .getBoundingClientRect();
  const centerX = badge.left + badge.width / 2,
    centerY = badge.top + badge.height / 2;
  const clamp = (n: number, min: number, max: number) =>
    Math.max(min, Math.min(n, max));
  panel.style.setProperty("--measurement-detail-scale", String(1 / scale));
  const ideal = Math.min(328 / scale, right - left);
  const available = Math.max(
    badge.left - left - gap,
    right - badge.right - gap,
  );
  // Allow a narrower card alongside a long vertical measurement on a tablet.
  const width =
    line.height > line.width && available >= 212 / scale
      ? Math.min(ideal, available)
      : ideal;
  panel.style.width = width * scale + "px";
  panel.style.maxHeight = (bottom - top) * scale + "px";
  const height = panel.getBoundingClientRect().height;
  const x = clamp(centerX - width / 2, left, right - width);
  const y = clamp(centerY - height / 2, top, bottom - height);
  // Protect the complete drawing where possible, then the dimension and
  // its number. On a very small screen always leave the number accessible.
  function placement(bounds: DOMRect) {
    const l = Math.min(bounds.left, badge.left) - gap - width;
    const r = Math.max(bounds.right, badge.right) + gap;
    const t = Math.min(bounds.top, badge.top) - gap - height;
    const b = Math.max(bounds.bottom, badge.bottom) + gap;
    return [
      { x: l, y },
      { x: r, y },
      { x, y: t },
      { x, y: b },
    ]
      .filter(
        (p) =>
          p.x >= left &&
          p.y >= top &&
          p.x + width <= right + 0.1 &&
          p.y + height <= bottom + 0.1,
      )
      .sort(
        (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      )[0];
  }
  const point =
    placement(trigger.getBoundingClientRect()) ??
    placement(line) ??
    placement(badge);
  if (point) {
    panel.style.left = point.x + "px";
    panel.style.top = point.y + "px";
  } else {
    const above = badge.top - top > bottom - badge.bottom;
    const space = above ? badge.top - top - gap : bottom - badge.bottom - gap;
    const h = Math.min(height, Math.max(64 / scale, space));
    panel.style.maxHeight = h * scale + "px";
    panel.style.left = x + "px";
    panel.style.top = (above ? top : bottom - h) + "px";
  }
}
