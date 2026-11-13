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
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { ViewerSettings } from "./settings";

import {
  fitInspectionCamera,
  inspectionViewFit,
  type InspectionFrame as Frame,
} from "./camera-fit";

/** Swap true cameras without reloading geometry or replaying a camera command. */
export function useCameraProjection(
  settings: ViewerSettings,
  frame: Frame,
  loaded: boolean,
  controls: RefObject<OrbitControls | null>,
) {
  const { camera, set, size, invalidate } = useThree();
  const cameras = useMemo(
    () => ({
      perspective: Object.assign(new PerspectiveCamera(35), { manual: true }),
      orthographic: Object.assign(new OrthographicCamera(), { manual: true }),
    }),
    [],
  );
  const previous = useRef<{ frame: Frame; fov: number; aspect: number } | null>(
    null,
  );
  const target = useRef(new Vector3());
  const orthoHeight = useRef(1);
  const fitView = useCallback(
    (direction: Vector3) => {
      if (!(
        camera instanceof PerspectiveCamera ||
        camera instanceof OrthographicCamera
      ))
        return;
      orthoHeight.current = fitInspectionCamera(
        camera,
        frame,
        direction,
        size.width / Math.max(1, size.height),
      );
      const orbit = controls.current;
      if (orbit) {
        orbit.target.copy(frame.center);
        applyProps(orbit, {
          maxDistance: Math.max(
            frame.radius * 10,
            camera.position.distanceTo(frame.center) * 5,
          ),
        });
      }
      invalidate();
    },
    [camera, frame, size.width, size.height, controls, invalidate],
  );
  useLayoutEffect(() => {
    if (!loaded || frame.corners.length === 0) return;
    const next = cameras[settings.projection];
    const fresh = previous.current?.frame !== frame;
    const fov = Math.max(1, Math.min(179, settings.fov));
    const tangent = Math.tan(MathUtils.degToRad(fov / 2));
    if (fresh) {
      target.current.copy(frame.center);
      if (next instanceof PerspectiveCamera) applyProps(next, { fov });
      orthoHeight.current = fitInspectionCamera(
        next,
        frame,
        new Vector3(0.35, 0.2, 2.5),
        size.width / Math.max(1, size.height),
      );
      applyProps(next, { zoom: 1 });
    } else {
      if (controls.current) target.current.copy(controls.current.target);
      const distance = camera.position.distanceTo(target.current);
      if (next !== camera) {
        next.position.copy(camera.position);
        next.up.copy(camera.up);
        applyProps(next, { zoom: 1 });
        if (camera instanceof PerspectiveCamera)
          orthoHeight.current =
            (distance * 2 * Math.tan(MathUtils.degToRad(camera.fov / 2))) /
            camera.zoom;
        if (
          next instanceof PerspectiveCamera &&
          camera instanceof OrthographicCamera
        ) {
          const halfHeight = (camera.top - camera.bottom) / 2 / camera.zoom;
          next.position
            .sub(target.current)
            .setLength(Math.max(frame.radius * 1.1, halfHeight / tangent))
            .add(target.current);
        }
      } else if (
        next instanceof PerspectiveCamera &&
        previous.current?.fov !== fov
      ) {
        const oldTangent = Math.tan(MathUtils.degToRad(next.fov / 2));
        next.position
          .sub(target.current)
          .setLength(
            Math.max(frame.radius * 1.1, (distance * oldTangent) / tangent),
          )
          .add(target.current);
      }
    }
    const aspect = size.width / Math.max(1, size.height);
    if (!fresh && previous.current && previous.current.aspect !== aspect) {
      const direction = next.position.clone().sub(target.current).normalize();
      const oldFit = inspectionViewFit(
        frame,
        direction,
        previous.current.aspect,
        next instanceof PerspectiveCamera ? fov : null,
        target.current,
      );
      const newFit = inspectionViewFit(
        frame,
        direction,
        aspect,
        next instanceof PerspectiveCamera ? fov : null,
        target.current,
      );
      const ratio =
        next instanceof PerspectiveCamera
          ? newFit.distance / oldFit.distance
          : newFit.height / oldFit.height;
      if (next instanceof PerspectiveCamera) {
        const distance = next.position.distanceTo(target.current);
        next.position
          .sub(target.current)
          .setLength(Math.max(frame.radius * 0.15, distance * ratio))
          .add(target.current);
      } else orthoHeight.current *= ratio;
    }
    if (next instanceof PerspectiveCamera) {
      applyProps(next, { fov, aspect });
    } else {
      const half = orthoHeight.current / 2;
      applyProps(next, {
        top: half,
        bottom: -half,
        left: -half * aspect,
        right: half * aspect,
      });
    }
    const distance = next.position.distanceTo(target.current);
    applyProps(next, {
      near: frame.radius / 1000,
      far: Math.max(frame.radius * 100, distance * 20),
    });
    next.lookAt(target.current);
    next.updateProjectionMatrix();
    if (controls.current?.object === next) {
      controls.current.target.copy(target.current);
      applyProps(controls.current, {
        maxDistance: Math.max(frame.radius * 10, distance * 5),
      });
    }
    previous.current = { frame, fov, aspect };
    if (camera !== next) set({ camera: next });
    invalidate();
  }, [
    loaded,
    cameras,
    camera,
    frame,
    settings.projection,
    settings.fov,
    size.width,
    size.height,
    controls,
    set,
    invalidate,
  ]);
  return fitView;
}
