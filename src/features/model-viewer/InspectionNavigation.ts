import { MathUtils, Raycaster, Vector2, Vector3, type Object3D } from "three";
import { updateInspectionClipping, type InspectionFrame } from "./camera-fit";
import {
  orbitAt,
  orbitUprightAt,
  panBy,
  viewDepth,
  viewHeight,
  zoomAt,
  type InspectionCamera,
} from "./camera-navigation";
import type { NavigationMode } from "./settings";

function point(event: MouseEvent) {
  return new Vector2(event.clientX, event.clientY);
}

function midpoint(a: Vector2, b: Vector2) {
  return a.clone().add(b).multiplyScalar(0.5);
}

/** Input lives on the canvas, independent of settings, parent scrolling and R3F's
 * event raycaster. Surface queries happen at gesture boundaries, not every frame. */
export class InspectionNavigation {
  private readonly listeners = new AbortController();
  private readonly raycaster = Object.assign(new Raycaster(), {
    firstHitOnly: true,
  });
  private readonly pointers = new Map<number, Vector2>();
  private lastSurface: Vector3 | null = null;
  private orbiting = false;
  private panning = false;
  private needsAnchor = false;
  private wheelAnchor: { point: Vector2; time: number } | null = null;
  private gesture: { scale: number } | null = null;
  private mouse: Vector2 | null = null;

  constructor(
    private readonly camera: InspectionCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly specimen: Object3D,
    private readonly frame: InspectionFrame,
    readonly pivot: Vector3,
    private readonly invalidate: () => void,
    private readonly onInteraction: () => void,
    private readonly preview: boolean,
    private readonly mode: NavigationMode,
  ) {
    if (mode === "orbit") pivot.copy(frame.center);
    const signal = this.listeners.signal;
    canvas.addEventListener("pointerdown", this.down, { signal });
    canvas.addEventListener("pointermove", this.move, { signal });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
      canvas.addEventListener(type, this.release, { signal });
    canvas.addEventListener("wheel", this.wheel, { passive: false, signal });
    canvas.addEventListener("contextmenu", (event) => event.preventDefault(), {
      signal,
    });
    // Safari exposes desktop trackpad pinches as native gesture events.
    for (const type of ["gesturestart", "gesturechange", "gestureend"])
      canvas.addEventListener(type, this.trackpad, { passive: false, signal });
  }

  dispose() {
    this.listeners.abort();
    for (const id of this.pointers.keys()) {
      if (this.canvas.hasPointerCapture(id))
        this.canvas.releasePointerCapture(id);
    }
  }

  clearZoomAnchor() {
    this.wheelAnchor = null;
  }

  reset() {
    this.lastSurface = null;
    this.clearZoomAnchor();
  }

  private depth() {
    const pivotDepth = viewDepth(this.camera, this.pivot);
    return pivotDepth > this.camera.near
      ? pivotDepth
      : Math.max(
          this.frame.radius * 0.1,
          viewDepth(this.camera, this.frame.center),
        );
  }

  private anchorAt(position: Vector2, orbit = false) {
    const bounds = this.canvas.getBoundingClientRect();
    const normalized = new Vector2(
      ((position.x - bounds.left) / bounds.width) * 2 - 1,
      1 - ((position.y - bounds.top) / bounds.height) * 2,
    );
    updateInspectionClipping(this.camera, this.frame);
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(normalized, this.camera);
    const forward = this.camera.getWorldDirection(new Vector3());
    const axial = this.raycaster.ray.direction.dot(forward);
    this.raycaster.near = this.camera.near / axial;
    this.raycaster.far = this.camera.far / axial;
    const start = this.preview ? performance.now() : 0;
    // Raycasting ignores visibility; skip parts hidden in the viewer.
    const hit = this.raycaster
      .intersectObject(this.specimen, true)
      .find((candidate) => {
        for (
          let object: Object3D | null = candidate.object;
          object;
          object = object.parent
        )
          if (!object.visible) return false;
        return true;
      });
    if (this.preview) {
      this.canvas.dataset.pickKind = hit ? "surface" : "background";
      this.canvas.dataset.pickMilliseconds = String(performance.now() - start);
    }
    if (hit) {
      this.pivot.copy(hit.point);
      this.lastSurface = hit.point;
    } else if (orbit) {
      const fallback = this.lastSurface ?? this.frame.center;
      this.pivot.copy(fallback);
      if (viewDepth(this.camera, fallback) <= this.camera.near)
        this.pivot
          .copy(this.camera.position)
          .addScaledVector(forward, this.frame.radius * 0.1);
    } else {
      this.raycaster.ray.at(this.depth() / axial, this.pivot);
    }
  }

  private down = (event: PointerEvent) => {
    if (event.button > 2 || this.pointers.size >= 2) return;
    this.onInteraction();
    this.clearZoomAnchor();
    this.gesture = null;
    this.canvas.setPointerCapture(event.pointerId);
    const position = point(event);
    this.pointers.set(event.pointerId, position);
    const [first, second] = this.pointers.values();
    this.panning =
      event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey;
    this.orbiting = !this.panning;
    this.needsAnchor = this.orbiting || !!second;
    // Keep the exact down position for the first rotation. Postpone the raycast
    // until movement so just clicking never changes the camera or does pick work.
    if (this.mode === "auto-depth" && first && second)
      this.anchorAt(midpoint(first, second));
  };

  private move = (event: PointerEvent) => {
    const position = point(event);
    if (event.pointerType !== "touch") this.mouse = position;
    const previous = this.pointers.get(event.pointerId);
    if (!previous || previous.equals(position)) return;
    const other = [...this.pointers].find(
      ([id]) => id !== event.pointerId,
    )?.[1];
    this.pointers.set(event.pointerId, position);
    if (other) {
      const delta = midpoint(position, other).sub(midpoint(previous, other));
      const distance = Math.max(1, position.distanceTo(other));
      zoomAt(
        this.camera,
        this.pivot,
        Math.max(1, previous.distanceTo(other)) / distance,
        this.frame.radius,
      );
      this.pan(delta.x, delta.y);
    } else if (this.orbiting) {
      if (this.mode === "auto-depth" && this.needsAnchor) {
        this.anchorAt(previous, true);
        this.needsAnchor = false;
      }
      const scale = MathUtils.clamp(
        Math.sqrt(
          viewHeight(this.camera, this.depth()) / (this.frame.radius * 2),
        ),
        0.25,
        1,
      );
      const radians = (Math.PI * scale) / Math.max(1, this.canvas.clientHeight);
      this.rotate(
        (previous.x - position.x) * radians,
        (previous.y - position.y) * radians,
      );
    } else if (this.panning) {
      this.pan(position.x - previous.x, position.y - previous.y);
    }
  };

  private release = (event: Event) => {
    if (
      !(event instanceof PointerEvent) ||
      !this.pointers.delete(event.pointerId)
    )
      return;
    this.needsAnchor = this.pointers.size > 0;
  };

  private wheel = (event: WheelEvent) => {
    event.preventDefault();
    if (this.pointers.size || this.gesture || !event.deltaY) return;
    this.onInteraction();
    const cursor = point(event);
    const previous = this.wheelAnchor;
    if (this.mode === "auto-depth") {
      if (
        !previous ||
        event.timeStamp - previous.time > 180 ||
        previous.point.distanceToSquared(cursor) > 4
      ) {
        this.anchorAt(cursor);
        this.wheelAnchor = { point: cursor, time: event.timeStamp };
      } else previous.time = event.timeStamp;
    }
    const unit =
      event.deltaMode === 1
        ? 16
        : event.deltaMode === 2
          ? this.canvas.clientHeight
          : 1;
    this.zoom(
      Math.exp(MathUtils.clamp(event.deltaY * unit * 0.0025, -0.55, 0.55)),
    );
  };

  private trackpad = (event: Event) => {
    if (this.pointers.size) return;
    event.preventDefault();
    const native = event as MouseEvent & { scale: number };
    if (event.type === "gesturestart") {
      this.onInteraction();
      this.clearZoomAnchor();
      if (this.mode === "auto-depth") {
        const bounds = this.canvas.getBoundingClientRect();
        const cursor = point(native);
        this.anchorAt(
          Number.isFinite(cursor.x) &&
            cursor.x >= bounds.left &&
            cursor.x <= bounds.right &&
            Number.isFinite(cursor.y) &&
            cursor.y >= bounds.top &&
            cursor.y <= bounds.bottom
            ? cursor
            : (this.mouse ??
                new Vector2(
                  bounds.left + bounds.width / 2,
                  bounds.top + bounds.height / 2,
                )),
        );
      }
      this.gesture = { scale: native.scale || 1 };
    } else if (
      event.type === "gesturechange" &&
      this.gesture &&
      native.scale > 0
    ) {
      this.zoom(this.gesture.scale / native.scale);
      this.gesture.scale = native.scale;
    } else if (event.type === "gestureend") {
      this.gesture = null;
    }
  };

  rotate(yaw: number, pitch: number, pivot = this.pivot) {
    if (this.mode === "orbit") orbitUprightAt(this.camera, pivot, yaw, pitch);
    else orbitAt(this.camera, pivot, yaw, pitch);
    this.invalidate();
  }

  zoom(ratio: number) {
    zoomAt(this.camera, this.pivot, ratio, this.frame.radius);
    this.invalidate();
  }

  pan(x: number, y: number) {
    panBy(this.camera, x, y, this.canvas.clientHeight, this.depth());
    this.invalidate();
  }
}
