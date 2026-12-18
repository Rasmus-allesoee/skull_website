"use client";

import {
  Canvas,
  applyProps,
  useFrame,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Bloom,
  BrightnessContrast,
  EffectComposer,
  HueSaturation,
  SSAO,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import {
  BlendFunction,
  Effect,
  EffectAttribute,
  ToneMappingMode,
} from "postprocessing";
import {
  Box3,
  CanvasTexture,
  Color,
  Euler,
  Group,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshMatcapMaterial,
  MeshNormalMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  LoadingManager,
  Object3D,
  NeutralToneMapping,
  PMREMGenerator,
  OrthographicCamera,
  PerspectiveCamera,
  Quaternion,
  SRGBColorSpace,
  Texture,
  Uniform,
  Vector2,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import type { ModelRecord, Point3 } from "@/domain/models/model";
import {
  isDirectDisplay,
  type CameraAction,
  type NavigationMode,
  type ViewerSettings,
} from "./settings";
import { useCameraProjection } from "./useCameraProjection";
import { InspectionNavigation } from "./InspectionNavigation";
import { prepareSurfacePicking } from "./surface-picking";
import { updateInspectionClipping } from "./camera-fit";
import { createUvChecker } from "./uv-checker";
import { poseJaw, rigJaw, type JawRig } from "./articulation";
import {
  fitTurntableCamera,
  turntableCameraDirection,
  turntableSpec,
  turntableYaw,
  type TurntableFit,
} from "@/domain/models/turntable";

declare global {
  interface Window {
    /** Local draft-preview capture hook driven by `pnpm models:turntable`. */
    __skullTurntable?: {
      spec: typeof turntableSpec;
      capture: (index: number, field?: boolean) => string;
    };
  }
}

/** Evenly strided world-space surface vertices for a stable camera fit. */
function sampleSurface(root: Object3D, limit: number) {
  const meshes: Mesh[] = [];
  let total = 0;
  root.traverse((object) => {
    if (object instanceof Mesh) {
      meshes.push(object);
      total += object.geometry.attributes.position!.count;
    }
  });
  const stride = Math.max(1, Math.ceil(total / limit));
  const points: number[] = [];
  const point = new Vector3();
  for (const mesh of meshes) {
    const position = mesh.geometry.attributes.position!;
    for (let i = 0; i < position.count; i += stride) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      points.push(point.x, point.y, point.z);
    }
  }
  return points;
}

export interface ModelRuntimeProps {
  transparent?: boolean;
  model: ModelRecord;
  settings: ViewerSettings;
  navigationMode: NavigationMode;
  command: { action: CameraAction; serial: number };
  onPhase: (phase: string, percent?: number | null) => void;
  onFailure: (message: string) => void;
  onInteraction: () => void;
  maintenance: boolean;
  rotation: Point3;
  onPick: (point: Point3) => void;
}

function disposeModel(scene: Group) {
  const textures = new Set<Texture>();
  const materials = new Set<Material>();
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.boundsTree = undefined;
    object.geometry.dispose();
    for (const material of Array.isArray(object.material)
      ? object.material
      : [object.material]) {
      materials.add(material);
      for (const value of Object.values(material))
        if (value instanceof Texture) textures.add(value);
    }
  });
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => {
    t.dispose();
    if (typeof ImageBitmap !== "undefined" && t.image instanceof ImageBitmap)
      t.image.close();
  });
}

async function download(
  url: string,
  signal: AbortSignal,
  onProgress: (n: number | null) => void,
) {
  const response = await fetch(url, { signal });
  if (!response.ok)
    throw new Error(`Model download returned ${response.status}`);
  const total = Number(response.headers.get("content-length"));
  if (!response.body) return response.arrayBuffer();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(total > 0 ? Math.min(100, (received / total) * 100) : null);
  }
  const buffer = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  return buffer.buffer;
}

function Scene(props: ModelRuntimeProps) {
  const {
    model,
    settings,
    navigationMode,
    command,
    onPhase,
    onFailure,
    onInteraction,
    maintenance,
    rotation,
    onPick,
  } = props;
  const { gl, camera, scene, invalidate, size } = useThree();
  const [loaded, setLoaded] = useState<Group | null>(null);
  const [frame, setFrame] = useState({
    center: new Vector3(),
    radius: 1,
    corners: [] as Vector3[],
  });
  const root = useRef<Group>(null);
  const controls = useRef<InspectionNavigation | null>(null);
  const visible = useRef(true);
  const originalMaterials = useRef(new Map<Mesh, Material | Material[]>());
  const frames = useRef(0);
  const commandSerial = useRef(-1);
  const jawRig = useRef<JawRig | null>(null);
  const [pivot] = useState(() => new Vector3());
  const fitView = useCameraProjection(settings, frame, pivot, controls);

  useEffect(() => {
    const abort = new AbortController();
    const sources = originalMaterials.current;
    let cancelled = false;
    let indexFrame = 0;
    let ownedScene: Group | null = null;
    const draco = new DRACOLoader()
      .setDecoderPath("/model-decoders/draco/gltf/")
      .setWorkerLimit(2);
    const manager = new LoadingManager();
    const failedResources: string[] = [];
    manager.onError = (url) => failedResources.push(url);
    const base = model.assetUrl.slice(0, model.assetUrl.lastIndexOf("/") + 1);
    const allowed = new Set(
      model.resources.map((resource) => new URL(resource.path, base).href),
    );
    manager.setURLModifier((url) => {
      if (url.startsWith("blob:") || url.startsWith("data:")) return url;
      const resolved = new URL(url, window.location.origin);
      if (
        allowed.has(resolved.href) ||
        (resolved.origin === window.location.origin &&
          resolved.pathname.startsWith("/model-decoders/"))
      )
        return resolved.href;
      throw new Error(
        "Model attempted to load an undeclared external resource",
      );
    });
    const loader = new GLTFLoader(manager).setDRACOLoader(draco);
    const start = performance.now();
    void (async () => {
      if (model.requiredExtensions.includes("KHR_texture_basisu"))
        throw new Error(
          "This texture package requires a CSP-compatible Basis transcoder before it can be used. The full-quality JPEG package remains the supported primary model.",
        );
      if (model.requiredExtensions.some((e) => e.includes("meshopt"))) {
        const decoderUrl = "/model-decoders/meshopt_decoder.module.js";
        const decoder = await import(/* webpackIgnore: true */ decoderUrl);
        loader.setMeshoptDecoder(decoder.MeshoptDecoder);
      }
      onPhase("downloading", 0);
      const data = await download(model.assetUrl, abort.signal, (n) => {
        if (!cancelled) onPhase("downloading", n);
      });
      if (cancelled) return;
      if (model.entry.endsWith(".glb")) {
        const digest = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
        )
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        if (
          digest !== model.resources.find((r) => r.path === model.entry)?.sha256
        )
          throw new Error(
            "Downloaded model differs from its approved revision",
          );
      }
      onPhase("preparing");
      const result = await loader.parseAsync(
        data,
        model.assetUrl.slice(0, model.assetUrl.lastIndexOf("/") + 1),
      );
      ownedScene = result.scene;
      if (failedResources.length)
        throw new Error(
          "A model texture or geometry resource could not be loaded. Try again to preserve the complete photographic appearance.",
        );
      if (cancelled) {
        disposeModel(ownedScene);
        ownedScene = null;
        return;
      }
      jawRig.current = null;
      if (model.articulation) {
        const parser = result.parser;
        jawRig.current = rigJaw(
          result.scene,
          (object) => parser.associations.get(object)?.nodes,
          model.articulation,
          model.orientation,
        );
        if (!jawRig.current)
          throw new Error(
            "The declared skull and mandible parts were not found in this model.",
          );
      }
      sources.clear();
      let triangles = 0;
      result.scene.traverse((object) => {
        if (object instanceof Mesh) {
          sources.set(object, object.material);
          triangles +=
            (object.geometry.index?.count ??
              object.geometry.attributes.position!.count) / 3;
        }
      });
      if (model.preview) {
        gl.domElement.setAttribute("data-triangles", String(triangles));
        gl.domElement.setAttribute(
          "data-load-milliseconds",
          String(Math.round(performance.now() - start)),
        );
      }
      setLoaded(result.scene);
      invalidate();
      // Show the specimen before copying input for the index. The first
      // gesture can still use exact triangle picking while the worker runs.
      indexFrame = requestAnimationFrame(() => {
        indexFrame = requestAnimationFrame(() => {
          const indexStart = performance.now();
          void prepareSurfacePicking(result.scene, abort.signal).then(
            (indexed) => {
              if (!cancelled && model.preview) {
                gl.domElement.setAttribute(
                  "data-spatial-index",
                  indexed ? "bvh" : "raycast",
                );
                gl.domElement.setAttribute(
                  "data-index-milliseconds",
                  String(Math.round(performance.now() - indexStart)),
                );
              }
            },
          );
        });
      });
    })().catch((error: unknown) => {
      if (!cancelled)
        onFailure(
          error instanceof Error
            ? error.message
            : "The model could not be prepared.",
        );
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(indexFrame);
      abort.abort();
      draco.dispose();
      if (ownedScene) {
        // Restore source materials before disposing the asset's textures once.
        sources.forEach((material, mesh) => {
          mesh.material = material;
        });
        disposeModel(ownedScene);
      }
    };
  }, [model, gl, onPhase, onFailure, invalidate]);

  useEffect(() => {
    const room = new RoomEnvironment();
    const pmrem = new PMREMGenerator(gl);
    const target = pmrem.fromScene(room, 0.04);
    applyProps(scene, { environment: target.texture });
    pmrem.dispose();
    room.dispose();
    invalidate();
    return () => {
      applyProps(scene, { environment: null });
      target.dispose();
    };
  }, [gl, scene, invalidate]);

  const orientation = useMemo(
    () =>
      new Quaternion()
        .setFromEuler(
          new Euler(...(rotation.map(MathUtils.degToRad) as Point3)),
        )
        .multiply(new Quaternion(...model.orientation)),
    [rotation, model.orientation],
  );
  useLayoutEffect(() => {
    if (!root.current || !loaded) return;
    root.current.updateWorldMatrix(true, true);
    const box = new Box3().setFromObject(root.current, true);
    const geometricCenter = box.getCenter(new Vector3());
    const center = geometricCenter.clone();
    if (model.orientationReference) {
      const midline = new Vector3();
      for (const point of model.orientationReference.landmarks)
        midline.add(new Vector3(...point));
      root.current.localToWorld(midline.multiplyScalar(1 / 3));
      center.z = midline.z;
    }
    const offset = center.clone().sub(geometricCenter);
    offset.set(Math.abs(offset.x), Math.abs(offset.y), Math.abs(offset.z));
    const radius = box
      .getSize(new Vector3())
      .multiplyScalar(0.5)
      .add(offset)
      .length();
    if (!Number.isFinite(radius) || radius <= 0) {
      onFailure("The model has no usable bounds.");
      return;
    }
    const corners: Vector3[] = [];
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z])
          corners.push(new Vector3(x, y, z));
    setFrame({ center, radius, corners });
    onPhase("ready");
    invalidate();
  }, [
    loaded,
    orientation,
    model.scale,
    model.orientationReference,
    invalidate,
    onFailure,
    onPhase,
  ]);

  useLayoutEffect(() => {
    if (
      !root.current ||
      !frame.corners.length ||
      !(
        camera instanceof PerspectiveCamera ||
        camera instanceof OrthographicCamera
      )
    )
      return;
    const navigation = new InspectionNavigation(
      camera,
      gl.domElement,
      root.current,
      frame,
      pivot,
      invalidate,
      onInteraction,
      model.preview,
      navigationMode,
    );
    controls.current = navigation;
    const visibility = () => {
      visible.current = !document.hidden;
      invalidate();
    };
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => {
      navigation.dispose();
      controls.current = null;
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [
    camera,
    gl,
    invalidate,
    frame,
    pivot,
    onInteraction,
    model.preview,
    navigationMode,
  ]);

  useEffect(() => {
    const navigation = controls.current;
    if (
      !navigation ||
      frame.corners.length === 0 ||
      commandSerial.current === command.serial
    )
      return;
    if (
      camera instanceof OrthographicCamera !==
      (settings.projection === "orthographic")
    )
      return;
    commandSerial.current = command.serial;
    const { action } = command;
    navigation.clearZoomAnchor();
    if (action === "in") navigation.zoom(1 / 1.2);
    else if (action === "out") navigation.zoom(1.2);
    else if (action === "left" || action === "right")
      navigation.rotate(action === "left" ? 0.12 : -0.12, 0);
    else if (action === "up" || action === "down")
      navigation.rotate(0, action === "up" ? 0.12 : -0.12);
    else if (action.startsWith("pan-")) {
      const distance = size.height * 0.05;
      navigation.pan(
        action === "pan-left"
          ? distance
          : action === "pan-right"
            ? -distance
            : 0,
        action === "pan-up" ? distance : action === "pan-down" ? -distance : 0,
      );
    } else {
      const directions: Partial<Record<CameraAction, Point3>> = {
        reset: [0.35, 0.2, 2.5],
        lateral: [0, 0, 2.5],
        opposite: [0, 0, -2.5],
        frontal: [2.5, 0, 0],
        dorsal: [0, 2.5, 0.001],
        ventral: [0, -2.5, 0.001],
      };
      const direction = directions[action];
      if (direction) fitView(new Vector3(...direction));
    }
  }, [command, camera, frame, settings.projection, fitView, size.height]);

  useEffect(() => {
    const rig = jawRig.current;
    if (!loaded || !rig) return;
    poseJaw(rig, {
      showSkull: settings.showSkull,
      showMandible: settings.showMandible,
      jawOpen: settings.jawOpen,
    });
    if (model.preview) {
      gl.domElement.setAttribute("data-jaw-open", String(settings.jawOpen));
      gl.domElement.setAttribute(
        "data-visible-parts",
        [settings.showSkull && "skull", settings.showMandible && "mandible"]
          .filter(Boolean)
          .join(" "),
      );
    }
    invalidate();
  }, [
    loaded,
    settings.showSkull,
    settings.showMandible,
    settings.jawOpen,
    model.preview,
    gl,
    invalidate,
  ]);

  useEffect(() => {
    // Draft preview only exists in local maintenance (the build rejects it on
    // Vercel), so production pages never expose this capture hook.
    const group = root.current;
    if (!model.preview || !loaded || !group || !frame.corners.length) return;
    let fit: TurntableFit | null = null;
    const spec = turntableSpec;
    const api = {
      spec,
      capture(index: number, field = false) {
        const baseQuaternion = group.quaternion.clone();
        const basePosition = group.position.clone();
        const background = scene.background;
        const previousSize = gl.getSize(new Vector2());
        const previousRatio = gl.getPixelRatio();
        try {
          if (!fit) {
            group.updateWorldMatrix(true, true);
            fit = fitTurntableCamera(
              sampleSurface(group, 60_000),
              frame.center.toArray(),
            );
          }
          // Turn the skull about the vertical axis through its centre; the
          // camera and studio lights stay fixed like a physical turntable.
          const yaw = new Quaternion().setFromAxisAngle(
            new Vector3(0, 1, 0),
            turntableYaw(index, spec.frames),
          );
          group.position
            .copy(basePosition)
            .sub(frame.center)
            .applyQuaternion(yaw)
            .add(frame.center);
          group.quaternion.copy(yaw).multiply(baseQuaternion);
          group.updateWorldMatrix(true, true);
          const camera = new PerspectiveCamera(
            spec.fov,
            spec.renderWidth / spec.renderHeight,
            Math.max(fit.distance - fit.radius * 1.5, fit.distance * 0.01),
            fit.distance + fit.radius * 1.5,
          );
          camera.position
            .fromArray(fit.target)
            .addScaledVector(
              new Vector3(...turntableCameraDirection()),
              fit.distance,
            );
          camera.lookAt(...fit.target);
          camera.updateMatrixWorld();
          scene.background = field ? null : new Color(spec.background);
          gl.setPixelRatio(1);
          gl.setSize(
            field ? 1000 : spec.renderWidth,
            field ? 580 : spec.renderHeight,
            false,
          );
          gl.render(scene, camera);
          // Read before the browser composites; no preserved buffer needed.
          return gl.domElement.toDataURL("image/png");
        } finally {
          group.position.copy(basePosition);
          group.quaternion.copy(baseQuaternion);
          scene.background = background;
          gl.setPixelRatio(previousRatio);
          gl.setSize(previousSize.x, previousSize.y, false);
          invalidate();
        }
      },
    };
    window.__skullTurntable = api;
    return () => {
      if (window.__skullTurntable === api) delete window.__skullTurntable;
    };
  }, [model.preview, loaded, frame, gl, scene, invalidate]);

  useEffect(() => {
    if (!loaded) return;
    const checkerCanvas = settings.material === "uv" ? createUvChecker() : null;
    const checkerTextures: Texture[] = [];
    let matcap: CanvasTexture | null = null;
    if (settings.material === "matcap") {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext("2d")!;
      const gradient = ctx.createRadialGradient(85, 70, 5, 128, 128, 175);
      gradient.addColorStop(0, "#fff8e8");
      gradient.addColorStop(0.4, "#b9afa0");
      gradient.addColorStop(1, "#282b2b");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
      matcap = new CanvasTexture(canvas);
      matcap.colorSpace = SRGBColorSpace;
    }
    const materials: Material[] = [];
    originalMaterials.current.forEach((source, mesh) => {
      const converted = (Array.isArray(source) ? source : [source]).map(
        (original) => {
          let material: Material;
          if (settings.material === "photographic") material = original.clone();
          else if (
            settings.material === "unlit" ||
            settings.material === "uv"
          ) {
            const source = original as MeshStandardMaterial;
            let map = source.map;
            if (checkerCanvas) {
              // Retain the source texture's UV channel, transform and glTF flipY.
              // Texture.clone() shares its Source; replacing clone.image would
              // mutate the archival map in this session. Own a fresh Source.
              map = new CanvasTexture(checkerCanvas);
              map.flipY = source.map?.flipY ?? false;
              if (source.map) {
                map.channel = source.map.channel;
                map.offset.copy(source.map.offset);
                map.repeat.copy(source.map.repeat);
                map.center.copy(source.map.center);
                map.rotation = source.map.rotation;
                map.matrixAutoUpdate = source.map.matrixAutoUpdate;
                map.matrix.copy(source.map.matrix);
                map.wrapS = source.map.wrapS;
                map.wrapT = source.map.wrapT;
                map.magFilter = source.map.magFilter;
                map.minFilter = source.map.minFilter;
                map.anisotropy = source.map.anisotropy;
              }
              map.colorSpace = SRGBColorSpace;
              map.needsUpdate = true;
              checkerTextures.push(map);
            }
            material = new MeshBasicMaterial({
              map,
              color: settings.material === "uv" ? "#ffffff" : source.color,
              side: original.side,
              opacity: original.opacity,
              transparent: original.transparent,
              alphaTest: original.alphaTest,
              toneMapped: false,
            });
          } else if (settings.material === "normals")
            material = new MeshNormalMaterial({ side: original.side });
          else if (settings.material === "matcap")
            material = new MeshMatcapMaterial({
              matcap,
              color: settings.surfaceColor,
              side: original.side,
            });
          else
            material = new MeshStandardMaterial({
              color: settings.surfaceColor,
              metalness: 0,
              roughness: settings.roughness,
              side: original.side,
            });
          if (material instanceof MeshStandardMaterial)
            material.roughness = settings.roughness;
          // Some exports disable the dielectric highlight entirely. Restore
          // the studio highlight on the viewer clone so roughness is visible.
          if (
            material instanceof MeshPhysicalMaterial &&
            material.metalness === 0 &&
            material.specularIntensity === 0 &&
            !material.specularIntensityMap
          )
            material.specularIntensity = 1;
          if ("wireframe" in material) material.wireframe = settings.wireframe;
          materials.push(material);
          return material;
        },
      );
      mesh.material = Array.isArray(source) ? converted : converted[0]!;
    });
    invalidate();
    return () => {
      materials.forEach((m) => m.dispose());
      matcap?.dispose();
      checkerTextures.forEach((texture) => texture.dispose());
    };
  }, [
    loaded,
    settings.material,
    settings.surfaceColor,
    settings.roughness,
    settings.wireframe,
    invalidate,
  ]);

  useEffect(() => {
    applyProps(gl, { toneMappingExposure: settings.exposure });
    applyProps(scene, {
      environmentIntensity: settings.environmentIntensity,
      background: props.transparent ? null : new Color(settings.background),
    });
    invalidate();
  }, [
    gl,
    scene,
    settings.exposure,
    settings.environmentIntensity,
    props.transparent,
    settings.background,
    invalidate,
  ]);
  useEffect(() => {
    const lost = (event: Event) => {
      event.preventDefault();
      onFailure(
        "Graphics context was interrupted. Reload the viewer to continue.",
      );
    };
    gl.domElement.addEventListener("webglcontextlost", lost);
    return () => gl.domElement.removeEventListener("webglcontextlost", lost);
  }, [gl, onFailure]);

  useFrame((_state, delta) => {
    const navigation = controls.current;
    if (navigation && settings.autoRotate && visible.current)
      navigation.rotate(
        Math.min(delta, 0.05) * (Math.PI / 30) * settings.rotationSpeed,
        0,
        frame.center,
      );
    if (frame.corners.length) updateInspectionClipping(camera, frame);
    if (model.preview) {
      camera.updateMatrixWorld();
      const extent = Math.max(
        ...frame.corners.map((point) => {
          const projected = point.clone().project(camera);
          return Math.max(Math.abs(projected.x), Math.abs(projected.y));
        }),
      );
      if (frame.corners.length)
        gl.domElement.setAttribute("data-bounds-max", String(extent));
      gl.domElement.setAttribute("data-frames", String(++frames.current));
      gl.domElement.setAttribute(
        "data-projection",
        camera instanceof OrthographicCamera ? "orthographic" : "perspective",
      );
      gl.domElement.setAttribute("data-camera-zoom", String(camera.zoom));
      if (camera instanceof PerspectiveCamera)
        gl.domElement.setAttribute("data-camera-fov", String(camera.fov));
      if (navigation) {
        const canvas = gl.domElement;
        canvas.setAttribute(
          "data-camera-distance",
          String(camera.position.distanceTo(pivot)),
        );
        canvas.setAttribute(
          "data-camera-pose",
          [...camera.position, ...camera.quaternion].join(","),
        );
        canvas.setAttribute("data-pivot-world", pivot.toArray().join(","));
        canvas.setAttribute(
          "data-pivot-screen",
          pivot.clone().project(camera).toArray().join(","),
        );
        canvas.setAttribute("data-navigation-mode", navigationMode);
      }
    }
  });

  const azimuth = MathUtils.degToRad(settings.keyAzimuth),
    elevation = MathUtils.degToRad(settings.keyElevation);
  const lightPosition = frame.center
    .clone()
    .add(
      new Vector3(
        Math.cos(elevation) * Math.sin(azimuth),
        Math.sin(elevation),
        Math.cos(elevation) * Math.cos(azimuth),
      ).multiplyScalar(frame.radius * 4),
    );
  const keyTarget = useMemo(() => {
    const target = new Object3D();
    target.position.copy(frame.center);
    target.updateMatrixWorld();
    return target;
  }, [frame]);
  const hasEffects =
    !isDirectDisplay(settings.material) &&
    !!(
      settings.ao ||
      settings.contrast ||
      settings.saturation ||
      settings.sharpening ||
      settings.bloom ||
      settings.vignette
    );
  function pick(event: ThreeEvent<MouseEvent>) {
    if (!maintenance || !root.current) return;
    event.stopPropagation();
    onPick(root.current.worldToLocal(event.point.clone()).toArray() as Point3);
  }

  return (
    <>
      <ambientLight intensity={settings.fillIntensity} />
      <directionalLight
        position={lightPosition}
        intensity={settings.keyIntensity}
        target={keyTarget}
      />
      <primitive object={keyTarget} />
      <group
        ref={root}
        quaternion={orientation}
        scale={model.scale}
        position={model.translation}
      >
        {loaded && (
          <primitive
            object={loaded}
            dispose={null}
            onDoubleClick={maintenance ? pick : undefined}
          />
        )}
      </group>
      {settings.grid && (
        <gridHelper
          args={[frame.radius * 3, 10, "#718177", "#343a36"]}
          position={[
            frame.center.x,
            frame.center.y - frame.radius * 0.65,
            frame.center.z,
          ]}
        />
      )}
      {settings.axes && (
        <axesHelper args={[frame.radius * 1.5]} position={frame.center} />
      )}
      {hasEffects && (
        <EffectComposer enableNormalPass={settings.ao > 0} multisampling={2}>
          {settings.ao > 0 ? (
            <SSAO
              radius={0.15}
              intensity={settings.ao}
              luminanceInfluence={0.2}
              samples={12}
              rings={4}
            />
          ) : (
            <></>
          )}
          {settings.bloom > 0 ? (
            <Bloom
              intensity={settings.bloom}
              luminanceThreshold={0.9}
              mipmapBlur
            />
          ) : (
            <></>
          )}
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          <BrightnessContrast contrast={settings.contrast} brightness={0} />
          <HueSaturation saturation={settings.saturation} />
          {settings.sharpening > 0 ? (
            <Sharpen
              amount={settings.sharpening}
              width={size.width * gl.getPixelRatio()}
              height={size.height * gl.getPixelRatio()}
            />
          ) : (
            <></>
          )}
          {settings.vignette > 0 ? (
            <Vignette darkness={settings.vignette} offset={0.4} />
          ) : (
            <></>
          )}
        </EffectComposer>
      )}
    </>
  );
}

function Sharpen({
  amount,
  width,
  height,
}: {
  amount: number;
  width: number;
  height: number;
}) {
  const effect = useMemo(
    () =>
      new Effect(
        "SurfaceSharpen",
        `uniform float amount; uniform vec2 texel; void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { vec3 neighbours = texture2D(inputBuffer, uv + vec2(texel.x, 0.0)).rgb + texture2D(inputBuffer, uv - vec2(texel.x, 0.0)).rgb + texture2D(inputBuffer, uv + vec2(0.0, texel.y)).rgb + texture2D(inputBuffer, uv - vec2(0.0, texel.y)).rgb; outputColor = vec4(max(vec3(0.0), inputColor.rgb + amount * (inputColor.rgb - neighbours * 0.25)), inputColor.a); }`,
        {
          blendFunction: BlendFunction.NORMAL,
          attributes: EffectAttribute.CONVOLUTION,
          uniforms: new Map<string, Uniform>([
            ["amount", new Uniform(amount)],
            ["texel", new Uniform(new Vector2(1 / width, 1 / height))],
          ]),
        },
      ),
    [amount, width, height],
  );
  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} dispose={null} />;
}

export function ModelRuntime(props: ModelRuntimeProps) {
  const rendererOptions = useMemo(
    () => ({
      antialias: true,
      toneMapping: NeutralToneMapping,
    }),
    [],
  );
  const cameraOptions = useMemo(
    () => ({ fov: 35, position: [0, 0, 3] as Point3 }),
    [],
  );
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, props.settings.resolution]}
      gl={rendererOptions}
      camera={cameraOptions}
      fallback={
        <p>
          Interactive 3D requires WebGL2. The specimen photographs remain
          available.
        </p>
      }
      onCreated={({ gl }) => {
        gl.domElement.setAttribute("aria-label", "Rendered skull model");
      }}
    >
      <Scene {...props} />
    </Canvas>
  );
}
