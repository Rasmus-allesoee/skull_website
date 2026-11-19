import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  type RefObject,
} from "react";
import { applyProps, useThree } from "@react-three/fiber";
import {
  MathUtils,
  OrthographicCamera,
  PerspectiveCamera,
  Vector3,
} from "three";
import type { ViewerSettings } from "./settings";
import type { InspectionNavigation } from "./InspectionNavigation";
import { viewDepth, viewHeight } from "./camera-navigation";
import {
  fitInspectionCamera,
  inspectionViewFit,
  updateInspectionClipping,
  type InspectionFrame,
} from "./camera-fit";

/** Change the lens without orbiting toward an off-axis inspection pivot. */
export function useCameraProjection(
  settings: ViewerSettings,
  frame: InspectionFrame,
  pivot: Vector3,
  controls: RefObject<InspectionNavigation | null>,
) {
  const { camera, set, size, invalidate } = useThree();
  const cameras = useMemo(
    () => ({
      perspective: Object.assign(new PerspectiveCamera(35), { manual: true }),
      orthographic: Object.assign(new OrthographicCamera(), { manual: true }),
    }),
    [],
  );
  const previous = useRef<{
    frame: InspectionFrame;
    fov: number;
    aspect: number;
  } | null>(null);
  const aspect = size.width / Math.max(1, size.height);
  const fitView = useCallback(
    (direction: Vector3) => {
      if (!(
        camera instanceof PerspectiveCamera ||
        camera instanceof OrthographicCamera
      ))
        return;
      pivot.copy(frame.center);
      controls.current?.reset();
      fitInspectionCamera(camera, frame, direction, aspect);
      invalidate();
    },
    [camera, frame, aspect, pivot, controls, invalidate],
  );

  useLayoutEffect(() => {
    if (!frame.corners.length || aspect <= 0) return;
    const next = cameras[settings.projection];
    const last = previous.current;
    const fov = MathUtils.clamp(settings.fov, 1, 179);
    if (
      last?.frame !== frame ||
      !(
        camera instanceof PerspectiveCamera ||
        camera instanceof OrthographicCamera
      )
    ) {
      pivot.copy(frame.center);
      if (next instanceof PerspectiveCamera) applyProps(next, { fov });
      fitInspectionCamera(next, frame, new Vector3(0.35, 0.2, 2.5), aspect);
    } else if (camera !== next || last.fov !== fov || last.aspect !== aspect) {
      camera.updateMatrixWorld();
      const anchor =
        viewDepth(camera, pivot) > camera.near ? pivot : frame.center;
      const screen = anchor.clone().project(camera);
      const oldDepth = Math.max(
        frame.radius * 0.015,
        viewDepth(camera, anchor),
      );
      let height = viewHeight(camera, oldDepth);
      const direction = camera.getWorldDirection(new Vector3()).negate();
      if (last.aspect !== aspect) {
        // Fit changes are measured against the specimen centre, independent
        // of the cursor's current inspection point.
        const lens = next instanceof PerspectiveCamera ? fov : null;
        const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
        const oldFit = inspectionViewFit(
          frame,
          direction,
          last.aspect,
          lens,
          up,
        );
        const newFit = inspectionViewFit(frame, direction, aspect, lens, up);
        height *=
          lens === null
            ? newFit.height / oldFit.height
            : newFit.distance / oldFit.distance;
      }
      next.quaternion.copy(camera.quaternion);
      next.position.copy(camera.position);
      let depth = oldDepth;
      if (next instanceof PerspectiveCamera) {
        applyProps(next, { fov, aspect });
        depth = height / (2 * Math.tan(MathUtils.degToRad(fov / 2)));
        // Preserve close inspection while keeping the selected point in front.
        depth = Math.max(frame.radius * 0.015, depth);
        height = viewHeight(next, depth);
      } else {
        const half = height / 2;
        applyProps(next, {
          zoom: 1,
          top: half,
          bottom: -half,
          right: half * aspect,
          left: -half * aspect,
        });
      }
      // Solve where the eye must be for the same world point and screen pixel.
      const offset = new Vector3(
        (screen.x * height * aspect) / 2,
        (screen.y * height) / 2,
        -depth,
      );
      next.position.copy(anchor).sub(offset.applyQuaternion(next.quaternion));
      updateInspectionClipping(next, frame);
      next.updateProjectionMatrix();
      controls.current?.clearZoomAnchor();
    }
    previous.current = { frame, fov, aspect };
    if (camera !== next) set({ camera: next });
    invalidate();
  }, [
    cameras,
    camera,
    frame,
    settings.projection,
    settings.fov,
    aspect,
    pivot,
    controls,
    set,
    invalidate,
  ]);
  return fitView;
}
