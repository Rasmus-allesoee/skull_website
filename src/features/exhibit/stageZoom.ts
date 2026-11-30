/**
 * Zoom and pan for a gallery photograph drawn through an SVG `viewBox`.
 *
 * The SVG keeps its CSS box (the "frame") and `xMidYMid meet`; only the
 * viewBox changes. At zoom 1 the viewBox is the subject's alpha bounds, so the
 * skull fills the frame exactly as before. Zooming narrows the viewBox around
 * `center`, an image-space point that is always drawn at the frame centre.
 * The SVG overflows its frame, so enlarged pixels fill the whole stage.
 */

export interface Point {
  x: number;
  y: number;
}
export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** The SVG element's screen box, as from getBoundingClientRect(). */
export interface Frame {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface ZoomState {
  zoom: number;
  center: Point;
}

export const minimumZoom = 1;
export const maximumZoom = 6;
/** Zoom used by double-click and double-tap. */
export const detailZoom = 2.5;
/** Zoom factor per button press or +/- key. */
export const zoomStep = 1.5;

export function initialZoom(bounds: Bounds): ZoomState {
  return {
    zoom: minimumZoom,
    center: {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    },
  };
}

export function isZoomed(state: ZoomState) {
  return state.zoom > minimumZoom + 1e-3;
}

/**
 * Clamp zoom, then keep the centre close enough to the subject that the
 * enlarged view never drifts into empty background. The allowed offset grows
 * from zero at 1× towards the subject's edges at high zoom.
 */
export function constrain(state: ZoomState, bounds: Bounds): ZoomState {
  const zoom = Math.min(maximumZoom, Math.max(minimumZoom, state.zoom));
  const middle = initialZoom(bounds).center;
  const reachX = (bounds.width / 2) * (1 - 1 / zoom);
  const reachY = (bounds.height / 2) * (1 - 1 / zoom);
  return {
    zoom,
    center: {
      x: Math.min(
        middle.x + reachX,
        Math.max(middle.x - reachX, state.center.x),
      ),
      y: Math.min(
        middle.y + reachY,
        Math.max(middle.y - reachY, state.center.y),
      ),
    },
  };
}

export function viewBoxFor(state: ZoomState, bounds: Bounds) {
  const width = bounds.width / state.zoom;
  const height = bounds.height / state.zoom;
  return [
    state.center.x - width / 2,
    state.center.y - height / 2,
    width,
    height,
  ]
    .map((value) => Number(value.toFixed(3)))
    .join(" ");
}

/** Screen pixels per image pixel at this zoom. */
export function screenScale(frame: Frame, bounds: Bounds, zoom: number) {
  return (
    Math.min(frame.width / bounds.width, frame.height / bounds.height) * zoom
  );
}

function frameCenter(frame: Frame): Point {
  return { x: frame.left + frame.width / 2, y: frame.top + frame.height / 2 };
}

/** The image point drawn at a screen point. */
export function imagePointAt(
  state: ZoomState,
  bounds: Bounds,
  frame: Frame,
  screen: Point,
): Point {
  const scale = screenScale(frame, bounds, state.zoom);
  const middle = frameCenter(frame);
  return {
    x: state.center.x + (screen.x - middle.x) / scale,
    y: state.center.y + (screen.y - middle.y) / scale,
  };
}

/**
 * Zoom so the image point under `screen` (default: the frame centre) stays
 * under it.
 */
export function zoomAt(
  state: ZoomState,
  bounds: Bounds,
  frame: Frame,
  nextZoom: number,
  screen: Point = frameCenter(frame),
): ZoomState {
  const zoom = Math.min(maximumZoom, Math.max(minimumZoom, nextZoom));
  return keepPointAt(
    { zoom, center: state.center },
    bounds,
    frame,
    imagePointAt(state, bounds, frame, screen),
    screen,
  );
}

/** Place the image point `anchor` at `screen` for the given zoom. */
export function keepPointAt(
  state: ZoomState,
  bounds: Bounds,
  frame: Frame,
  anchor: Point,
  screen: Point,
): ZoomState {
  const scale = screenScale(frame, bounds, state.zoom);
  const middle = frameCenter(frame);
  return constrain(
    {
      zoom: state.zoom,
      center: {
        x: anchor.x - (screen.x - middle.x) / scale,
        y: anchor.y - (screen.y - middle.y) / scale,
      },
    },
    bounds,
  );
}

/** Move the picture by a screen-pixel drag. */
export function panBy(
  state: ZoomState,
  bounds: Bounds,
  frame: Frame,
  dx: number,
  dy: number,
): ZoomState {
  const scale = screenScale(frame, bounds, state.zoom);
  return constrain(
    {
      zoom: state.zoom,
      center: {
        x: state.center.x - dx / scale,
        y: state.center.y - dy / scale,
      },
    },
    bounds,
  );
}

/** Wheel delta in pixels, whatever the event's delta mode. */
export function wheelPixels(
  event: Pick<WheelEvent, "deltaMode" | "deltaX" | "deltaY">,
  pageHeight: number,
) {
  const unit =
    event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? pageHeight : 1;
  return { x: event.deltaX * unit, y: event.deltaY * unit };
}

/**
 * Zoom factor for a modified wheel event. Trackpad pinches arrive as small
 * ctrl-wheel deltas and need more gain than mouse-wheel notches.
 */
export function wheelZoomFactor(deltaY: number, pinch: boolean) {
  return Math.exp(-deltaY * (pinch ? 0.01 : 0.002));
}
