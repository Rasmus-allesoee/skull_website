"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as maplibregl from "maplibre-gl";
import type {
  FilterSpecification,
  GeoJSONSource,
  LngLatLike,
  MapLayerMouseEvent,
  MapLayerTouchEvent,
  Map as MapLibreMap,
  MapTouchEvent,
  SymbolLayerSpecification,
} from "maplibre-gl";

import {
  createUncertaintyPolygon,
  isMappedRecord,
} from "@/domain/map/projection";
import type {
  MapFeatureCollection,
  MapPolygonFeatureCollection,
  MapRecord,
} from "@/domain/map/types";

import { markerImage } from "./ClassMarker";
import type { SpecimenCardRecord } from "@/domain/catalog/queries";
import { ClusterMapPopup, IndividualMapPopup } from "./MapPopup";
import { getMapStyle, type MapStyleKey } from "./provider";

maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

export interface MapCanvasProps {
  cards: Map<string, SpecimenCardRecord>;
  onVisible: (ids: Set<string> | null) => void;
  records: MapRecord[];
  selectedSpecimenId: string | null;
  styleKey: MapStyleKey;
  showUncertainty: boolean;
  resetToken: number;
  fitOnPopupClose: boolean;
  onSelect: (specimenId: string) => void;
  onClearSelection: () => void;
  onStatus: (message: string) => void;
}

type PopupState =
  | { kind: "record"; record: MapRecord; longitude: number; latitude: number }
  | {
      kind: "cluster";
      records: MapRecord[];
      longitude: number;
      latitude: number;
    }
  | null;

interface AccessibleCluster {
  id: number;
  count: number;
  birds: number;
  mammals: number;
  longitude: number;
  latitude: number;
  x: number;
  y: number;
}

interface CameraView {
  center: [number, number];
  zoom: number;
  bearing: number;
  pitch: number;
}

const pointSourceId = "specimen-points";
const uncertaintySourceId = "specimen-uncertainty";
const clusterLayerId = "specimen-clusters";
const clusterCountLayerId = "specimen-cluster-count";
const mammalLayerId = "specimen-mammals";
const birdLayerId = "specimen-birds";
const otherLayerId = "specimen-other";
const approximateLayerId = "specimen-approximate";
const selectedLayerId = "specimen-selected";
// MapLibre measures this in screen pixels; keep it close to the marker footprint.
const mapClusterRadius = 24;
// Keep coincident approximate points clustered until their deterministic
// presentation offsets have enough screen distance to be individually usable.
const mapClusterMaxZoom = 16;
const defaultMapCenter: [number, number] = [9.2, 56.05];
const defaultMapZoom = 6.1;
const pointLayerIds = [
  mammalLayerId,
  birdLayerId,
  otherLayerId,
  approximateLayerId,
];

export function MapCanvas({
  cards,
  onVisible,
  records,
  selectedSpecimenId,
  styleKey,
  showUncertainty,
  resetToken,
  fitOnPopupClose,
  onSelect,
  onClearSelection,
  onStatus,
}: MapCanvasProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const popupAnchorRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const cameraRef = useRef<CameraView | null>(null);
  const recordsRef = useRef(records);
  const onSelectRef = useRef(onSelect);
  const onStatusRef = useRef(onStatus);
  const lastFocusedSpecimenRef = useRef<string | null>(null);
  const popupRef = useRef<PopupState>(null);
  const popupOpenerRef = useRef<HTMLElement | null>(null);
  const accessibleClusterSignatureRef = useRef("");
  const appliedRecordSignatureRef = useRef("");
  const [ready, setReady] = useState(false);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [popup, setPopup] = useState<PopupState>(null);
  const [accessibleClusters, setAccessibleClusters] = useState<
    AccessibleCluster[]
  >([]);
  const [canvasContainer, setCanvasContainer] = useState<HTMLElement | null>(
    null,
  );

  useEffect(() => {
    recordsRef.current = records;
  }, [records]);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    onStatusRef.current = onStatus;
  }, [onStatus]);
  useEffect(() => {
    popupRef.current = popup;
  }, [popup]);

  const mappedRecords = useMemo(
    () => records.filter(isMappedRecord),
    [records],
  );
  const recordsById = useMemo(
    () => new Map(records.map((record) => [record.specimenId, record])),
    [records],
  );
  const recordSignature = useMemo(
    () =>
      [...records]
        .sort((first, second) =>
          first.specimenId.localeCompare(second.specimenId, "en"),
        )
        .map(
          (record) =>
            `${record.specimenId}:${record.longitude ?? ""}:${record.latitude ?? ""}:${record.coordinatePrecision}`,
        )
        .join("|"),
    [records],
  );
  const lastReset = useRef(0);
  const recordSignatureRef = useRef(recordSignature);
  useEffect(() => {
    recordSignatureRef.current = recordSignature;
  }, [recordSignature]);
  const visibleUncertaintyCount = records.filter(
    (record) =>
      record.coordinatePrecision === "approximate" &&
      (record.coordinateUncertaintyM ?? 0) > 0 &&
      (showUncertainty || record.specimenId === selectedSpecimenId),
  ).length;

  const updatePopupPosition = useCallback(() => {
    const map = mapRef.current;
    const currentPopup = popupRef.current;
    if (!map || !currentPopup || map.getContainer().clientWidth < 580) return;
    const point = map.project([currentPopup.longitude, currentPopup.latitude]);
    const anchor = popupAnchorRef.current;
    if (!anchor) return;
    const { clientWidth, clientHeight } = map.getContainer();
    const { offsetWidth: width, offsetHeight: height } = anchor;
    const x = point.x >= width + 38 ? point.x - width - 30 : point.x + 30;
    anchor.style.left =
      Math.max(8, Math.min(x, clientWidth - width - 8)) + "px";
    anchor.style.top =
      Math.max(8, Math.min(point.y - height / 2, clientHeight - height - 30)) +
      "px";
  }, []);

  const updateMapView = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const center = map.getCenter();
    cameraRef.current = {
      center: [center.lng, center.lat],
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch(),
    };
    const frame = frameRef.current;
    if (frame) {
      frame.dataset.mapCenter = `${center.lng.toFixed(6)},${center.lat.toFixed(6)}`;
      frame.dataset.mapZoom = map.getZoom().toFixed(4);
    }
    updatePopupPosition();
  }, [updatePopupPosition]);

  const rememberPopupOpener = useCallback((element?: HTMLElement | null) => {
    const candidate = element ?? document.activeElement;
    if (
      candidate instanceof HTMLElement &&
      candidate !== document.body &&
      candidate.isConnected
    ) {
      popupOpenerRef.current = candidate;
    }
  }, []);

  const restorePopupFocus = useCallback(() => {
    const opener = popupOpenerRef.current;
    popupOpenerRef.current = null;
    if (!opener?.isConnected) return;
    window.requestAnimationFrame(() => opener.focus({ preventScroll: true }));
  }, []);

  const closeRecordPopup = useCallback(() => {
    const map = mapRef.current;
    map?.stop();
    setPopup(null);
    onClearSelection();
    if (fitOnPopupClose && map) {
      fitRecords(map, recordsRef.current, prefersReducedMotion());
    }
    restorePopupFocus();
  }, [fitOnPopupClose, onClearSelection, restorePopupFocus]);

  const openCluster = useCallback(
    (
      clusterId: number,
      pointCount: number,
      longitude: number,
      latitude: number,
    ) => {
      const map = mapRef.current;
      const source = map?.getSource(pointSourceId) as GeoJSONSource | undefined;
      if (!source) return;
      const signature = recordSignatureRef.current;
      void source
        .getClusterLeaves(clusterId, pointCount, 0)
        .then((leaves) => {
          if (signature !== recordSignatureRef.current) return;
          const ids = leaves.map((leaf) => String(leaf.properties?.specimenId));
          const clusterRecords = ids.flatMap((id) => {
            const record = recordsRef.current.find(
              (candidate) => candidate.specimenId === id,
            );
            return record ? [record] : [];
          });
          if (map !== mapRef.current || clusterRecords.length !== pointCount)
            return;
          setPopup({
            kind: "cluster",
            records: clusterRecords,
            longitude,
            latitude,
          });
          onStatusRef.current(
            `${clusterRecords.length} specimens are available in the selected map cluster.`,
          );
        })
        .catch(() => {
          if (map === mapRef.current)
            onStatusRef.current(
              "The cluster changed. Select it again to see its specimens.",
            );
        });
    },
    [],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let loaded = false;
    let disposed = false;
    let map: MapLibreMap | null = null;
    let failTimer: number | null = null;

    setReady(false);
    setProviderError(null);
    setCanvasContainer(null);

    const initializeMap = () => {
      if (disposed || map) return;
      const bounds = container.getBoundingClientRect();
      // Client-side route transitions can render the map island before the
      // grid has assigned its track height. Constructing MapLibre against a
      // zero-sized container prevents the initial style load from completing;
      // wait for the first real measurement instead.
      if (bounds.width <= 0 || bounds.height <= 0) return;

      const savedCamera = cameraRef.current;
      const instance = new maplibregl.Map({
        container,
        style: getMapStyle(styleKey).styleUrl,
        center: savedCamera?.center ?? defaultMapCenter,
        zoom: savedCamera?.zoom ?? defaultMapZoom,
        bearing: savedCamera?.bearing ?? 0,
        pitch: savedCamera?.pitch ?? 0,
        attributionControl: false,
        maxPitch: 0,
        pitchWithRotate: false,
        dragRotate: false,
        touchPitch: false,
        cooperativeGestures: false,
      });
      map = instance;
      mapRef.current = instance;
      setCanvasContainer(instance.getCanvasContainer());
      instance.setMissingStyleImageResolver((id) => {
        if (!instance.hasImage(id)) {
          instance.addImage(id, transparentImage());
        }
      });
      instance.addControl(
        new maplibregl.NavigationControl({ showCompass: false }),
        "top-left",
      );
      instance.addControl(
        new maplibregl.ScaleControl({ maxWidth: 96, unit: "metric" }),
        "bottom-right",
      );
      instance.addControl(
        new maplibregl.AttributionControl({ compact: false }),
        "bottom-left",
      );
      instance
        .getCanvas()
        .setAttribute(
          "aria-label",
          "Interactive specimen map. Use the adjacent specimen list for complete keyboard access.",
        );

      instance.on("error", () => {
        // MapLibre reports aborted requests from a Strict Mode teardown and
        // transient provider failures through this event. Binding the event is
        // important: without a listener MapLibre writes the error to the
        // console, which becomes a Next.js development error overlay. The
        // timeout below still owns the user-facing failure state and allows a
        // later request/load event to recover normally.
        if (disposed || loaded || mapRef.current !== instance) return;
      });

      failTimer = window.setTimeout(() => {
        if (!loaded && !disposed && mapRef.current === instance) {
          setProviderError(
            "The basemap provider did not respond. Search, filters, and every exact specimen link remain available.",
          );
        }
      }, 12_000);

      instance.on("load", () => {
        loaded = true;
        if (failTimer !== null) window.clearTimeout(failTimer);
        setProviderError(null);
        void addCollectionLayers(
          instance,
          buildPointCollection(recordsRef.current),
          emptyPolygons(),
        )
          .then(() => {
            if (mapRef.current !== instance) return;
            attachMapInteractions(instance, openCluster, onSelectRef);
            appliedRecordSignatureRef.current = recordSignatureRef.current;
            setReady(true);
            if (!savedCamera) fitRecords(instance, recordsRef.current, false);
            updateMapView();
          })
          .catch(() => {
            if (mapRef.current !== instance) return;
            setProviderError(
              "The collection map could not render its specimen layer. Search, filters, and every exact specimen link remain available.",
            );
          });
      });
      instance.on("move", updateMapView);
      instance.on("resize", updateMapView);
      const updateClusters = () => {
        if (instance.isMoving() || mapRef.current !== instance) return;
        const clusters = renderedClusters(instance);
        const signature = clusters
          .map(
            (cluster) =>
              `${cluster.id}:${cluster.count}:${cluster.birds}:${cluster.mammals}:${cluster.x}:${cluster.y}`,
          )
          .join("|");
        if (signature === accessibleClusterSignatureRef.current) return;
        accessibleClusterSignatureRef.current = signature;
        setAccessibleClusters(clusters);
      };
      const clearClusters = () => {
        accessibleClusterSignatureRef.current = "";
        setAccessibleClusters([]);
      };
      instance.on("idle", updateClusters);
      instance.on("render", updateClusters);
      instance.on("sourcedata", updateClusters);
      instance.on("movestart", clearClusters);
      instance.on("moveend", updateClusters);
    };

    const resizeObserver = new ResizeObserver(() => {
      if (disposed) return;
      if (!map) {
        initializeMap();
        return;
      }
      const bounds = container.getBoundingClientRect();
      if (bounds.width > 0 && bounds.height > 0) {
        map.resize();
        const active = popupRef.current;
        if (active?.kind === "record")
          map.easeTo({
            center: [active.longitude, active.latitude],
            offset: popupOffset(container),
            duration: 0,
          });
      }
    });
    resizeObserver.observe(container);
    initializeMap();

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      if (failTimer !== null) window.clearTimeout(failTimer);

      map?.remove();
      mapRef.current = null;
      setCanvasContainer(null);
      accessibleClusterSignatureRef.current = "";
      setAccessibleClusters([]);
      setReady(false);
    };
  }, [openCluster, retryKey, styleKey, updateMapView]);

  useEffect(() => {
    const map = mapRef.current;
    if (
      !map ||
      !ready ||
      !map.getLayer(selectedLayerId) ||
      appliedRecordSignatureRef.current === recordSignature
    )
      return;
    const source = map.getSource(pointSourceId) as GeoJSONSource | undefined;
    source?.setData(buildPointCollection(records));
    setPopup((current) => (current?.kind === "cluster" ? null : current));
    fitRecords(map, records, prefersReducedMotion());
    appliedRecordSignatureRef.current = recordSignature;
  }, [ready, recordSignature, records]);

  // Project once after a gesture, including points grouped in clusters.
  // This list never feeds into the source or changes the camera.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const update = () => {
      const { clientWidth, clientHeight } = map.getContainer();
      const ids = new Set<string>();
      for (const record of mappedRecords) {
        const { x, y } = map.project([
          record.plotLongitude,
          record.plotLatitude,
        ]);
        if (x >= 0 && x <= clientWidth && y >= 0 && y <= clientHeight)
          ids.add(record.specimenId);
      }
      onVisible(ids);
    };
    update();
    map.on("moveend", update);
    map.on("resize", update);
    return () => {
      map.off("moveend", update);
      map.off("resize", update);
      onVisible(null);
    };
  }, [mappedRecords, onVisible, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !map.getLayer(selectedLayerId)) return;
    const polygons = buildUncertaintyCollection(
      records,
      selectedSpecimenId,
      showUncertainty,
    );
    const source = map.getSource(uncertaintySourceId) as
      GeoJSONSource | undefined;
    source?.setData(polygons);
    map.setFilter(selectedLayerId, [
      "==",
      ["get", "specimenId"],
      selectedSpecimenId ?? "",
    ]);
  }, [ready, records, selectedSpecimenId, showUncertainty]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const synchronize = window.setTimeout(() => {
      if (!selectedSpecimenId) {
        lastFocusedSpecimenRef.current = null;
        setPopup((current) => (current?.kind === "record" ? null : current));
        return;
      }
      const record = recordsById.get(selectedSpecimenId);
      if (!record || !isMappedRecord(record)) return;
      if (!popupRef.current) rememberPopupOpener();
      setPopup({
        kind: "record",
        record,
        longitude: record.plotLongitude,
        latitude: record.plotLatitude,
      });
      if (lastFocusedSpecimenRef.current !== selectedSpecimenId) {
        lastFocusedSpecimenRef.current = selectedSpecimenId;
        map.easeTo({
          center: [record.plotLongitude, record.plotLatitude],
          zoom: Math.max(map.getZoom(), 12.25),
          duration: prefersReducedMotion() ? 0 : 550,
          offset: popupOffset(map.getContainer()),
        });
      }
    }, 0);
    return () => window.clearTimeout(synchronize);
  }, [ready, recordsById, rememberPopupOpener, selectedSpecimenId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || resetToken === lastReset.current) return;
    lastReset.current = resetToken;
    setPopup(null);
    fitRecords(map, recordsRef.current, prefersReducedMotion());
    onStatusRef.current("Map view reset to the current mapped results.");
  }, [ready, resetToken]);

  useEffect(() => {
    const anchor = popupAnchorRef.current;
    if (!popup || !anchor) return;
    updatePopupPosition();
    const observer = new ResizeObserver(updatePopupPosition);
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [popup, updatePopupPosition]);

  useEffect(() => {
    if (!popup) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (popup.kind === "record") {
        closeRecordPopup();
      } else {
        setPopup(null);
        restorePopupFocus();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [closeRecordPopup, popup, restorePopupFocus]);

  const clusterAccessibilityControls = (
    <div
      className="map-cluster-accessibility"
      role="group"
      aria-label="Visible map clusters"
    >
      {accessibleClusters.map((cluster) => (
        <button
          key={cluster.id}
          type="button"
          style={{
            left: cluster.x,
            top: cluster.y,
            width: cluster.count < 5 ? 36 : cluster.count < 12 ? 42 : 48,
            background: `conic-gradient(#96caba ${cluster.birds / cluster.count}turn,#e5bf7d 0 ${(cluster.birds + cluster.mammals) / cluster.count}turn,#e5dfcf 0)`,
          }}
          title={clusterDescription(cluster)}
          aria-label={`Inspect cluster of ${cluster.count} specimens · ${clusterDescription(cluster)}`}
          onClick={(event) => {
            event.stopPropagation();
            rememberPopupOpener(event.currentTarget);
            openCluster(
              cluster.id,
              cluster.count,
              cluster.longitude,
              cluster.latitude,
            );
          }}
        >
          <span>{cluster.count}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div
      ref={frameRef}
      className="map-canvas-frame"
      data-map-style={styleKey}
      data-map-ready={ready}
      data-uncertainty-count={visibleUncertaintyCount}
      data-cluster-radius={mapClusterRadius}
      data-cluster-max-zoom={mapClusterMaxZoom}
    >
      <div ref={containerRef} className="map-canvas" />
      {providerError ? (
        <div className="map-unavailable" role="alert">
          <p className="card-overline">Basemap unavailable</p>
          <h2>The collection list is still available.</h2>
          <p>{providerError}</p>
          <button
            type="button"
            onClick={() => setRetryKey((value) => value + 1)}
          >
            Retry map
          </button>
        </div>
      ) : null}
      {canvasContainer?.isConnected
        ? createPortal(clusterAccessibilityControls, canvasContainer)
        : null}
      {mappedRecords.length === 0 ? (
        <div className="map-empty-overlay" role="status">
          <strong>No matching public coordinates</strong>
          <span>
            Adjust the search or filters; matching unplotted records remain in
            the list.
          </span>
        </div>
      ) : null}
      {popup ? (
        <div ref={popupAnchorRef} className="map-popup-anchor">
          {popup.kind === "record" ? (
            <IndividualMapPopup
              card={cards.get(popup.record.specimenId)!}
              record={popup.record}
              onClose={closeRecordPopup}
            />
          ) : (
            <ClusterMapPopup
              cards={cards}
              onZoom={() => {
                const map = mapRef.current;
                if (!map) return;
                setPopup(null);
                if (selectedSpecimenId) onClearSelection();
                fitRecords(map, popup.records, prefersReducedMotion(), 18);
                map.getCanvas().focus({ preventScroll: true });
              }}
              records={popup.records}
              onSelect={(specimenId) => {
                onSelectRef.current(specimenId);
                const record = recordsRef.current.find(
                  (candidate) => candidate.specimenId === specimenId,
                );
                if (record && isMappedRecord(record)) {
                  setPopup({
                    kind: "record",
                    record,
                    longitude: record.plotLongitude,
                    latitude: record.plotLatitude,
                  });
                }
              }}
              onClose={() => {
                setPopup(null);
                restorePopupFocus();
              }}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

async function addCollectionLayers(
  map: MapLibreMap,
  points: MapFeatureCollection,
  uncertainty: MapPolygonFeatureCollection,
) {
  map.addSource(uncertaintySourceId, { type: "geojson", data: uncertainty });
  map.addLayer({
    id: "specimen-uncertainty-fill",
    type: "fill",
    source: uncertaintySourceId,
    paint: {
      "fill-color": ["case", ["get", "selected"], "#d8b76f", "#7aa89a"],
      "fill-opacity": ["case", ["get", "selected"], 0.2, 0.11],
    },
  });
  map.addLayer({
    id: "specimen-uncertainty-line",
    type: "line",
    source: uncertaintySourceId,
    paint: {
      "line-color": ["case", ["get", "selected"], "#f2d18b", "#8fbdaf"],
      "line-width": ["case", ["get", "selected"], 2.5, 1.25],
      "line-opacity": 0.85,
      "line-dasharray": [2, 2],
    },
  });
  map.addSource(pointSourceId, {
    type: "geojson",
    data: points,
    cluster: true,
    clusterProperties: {
      birds: ["+", ["case", ["==", ["get", "classSlug"], "birds"], 1, 0]],
      mammals: ["+", ["case", ["==", ["get", "classSlug"], "mammals"], 1, 0]],
    },
    clusterMaxZoom: mapClusterMaxZoom,
    clusterRadius: mapClusterRadius,
  });
  for (const [id, slug] of [
    ["mammal-marker", "mammals"],
    ["bird-marker", "birds"],
    ["other-marker", "other"],
  ] as const) {
    map.addImage(id, markerImage(slug), { pixelRatio: 2 });
  }
  map.addLayer({
    id: clusterLayerId,
    type: "circle",
    source: pointSourceId,
    filter: ["has", "point_count"],
    paint: {
      "circle-color": "#d0ad67",
      "circle-radius": ["step", ["get", "point_count"], 14, 5, 17, 12, 20],
      "circle-stroke-color": "#101311",
      "circle-stroke-width": 3,
    },
  });
  map.addLayer({
    id: clusterCountLayerId,
    type: "symbol",
    source: pointSourceId,
    filter: ["has", "point_count"],
    layout: {
      "text-field": ["get", "point_count_abbreviated"],
      "text-size": 13,
      "text-font": ["Noto Sans Regular"],
    },
    paint: {
      "text-color": "#101311",
      "text-halo-color": "#f4ead6",
      "text-halo-width": 0.5,
    },
  });
  map.addLayer({
    id: approximateLayerId,
    type: "circle",
    source: pointSourceId,
    filter: [
      "all",
      ["!", ["has", "point_count"]],
      ["==", ["get", "coordinatePrecision"], "approximate"],
    ],
    paint: {
      "circle-radius": 16,
      "circle-color": "rgba(0,0,0,0)",
      "circle-stroke-color": "#f4ead6",
      "circle-stroke-width": 2,
      "circle-stroke-opacity": 0.95,
    },
  });
  map.addLayer(pointLayer(mammalLayerId, "mammals", "mammal-marker"));
  map.addLayer(pointLayer(birdLayerId, "birds", "bird-marker"));
  map.addLayer(pointLayer(otherLayerId, "__other__", "other-marker", true));
  map.addLayer({
    id: selectedLayerId,
    type: "circle",
    source: pointSourceId,
    filter: ["==", ["get", "specimenId"], ""],
    paint: {
      "circle-radius": 20,
      "circle-color": "rgba(0,0,0,0)",
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2.5,
    },
  });
}

function pointLayer(
  id: string,
  classSlug: string,
  icon: string,
  fallback = false,
): SymbolLayerSpecification {
  const filter = (
    fallback
      ? [
          "all",
          ["!", ["has", "point_count"]],
          [
            "!",
            ["in", ["get", "classSlug"], ["literal", ["mammals", "birds"]]],
          ],
        ]
      : [
          "all",
          ["!", ["has", "point_count"]],
          ["==", ["get", "classSlug"], classSlug],
        ]
  ) as FilterSpecification;
  return {
    id,
    type: "symbol" as const,
    source: pointSourceId,
    filter,
    layout: {
      "icon-image": icon,
      "icon-size": 0.78,
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  };
}

function transparentImage(): ImageData {
  return new ImageData(new Uint8ClampedArray(4), 1, 1);
}

function attachMapInteractions(
  map: MapLibreMap,
  openCluster: (
    clusterId: number,
    pointCount: number,
    longitude: number,
    latitude: number,
  ) => void,
  onSelectRef: React.MutableRefObject<(specimenId: string) => void>,
) {
  let touchStart: { x: number; y: number } | null = null;
  let touchMoved = false;
  let touchCount = 0;
  let lastTouchActivation = Number.NEGATIVE_INFINITY;
  const touchMoveThreshold = 10;
  const touchClickSuppressionMs = 500;

  const activateCluster = (event: MapLayerMouseEvent | MapLayerTouchEvent) => {
    const feature = event.features?.[0];
    const clusterId = Number(feature?.properties?.cluster_id);
    const pointCount = Number(feature?.properties?.point_count);
    if (!Number.isFinite(clusterId) || !Number.isFinite(pointCount)) return;
    openCluster(clusterId, pointCount, event.lngLat.lng, event.lngLat.lat);
  };
  const activatePoint = (event: MapLayerMouseEvent | MapLayerTouchEvent) => {
    const id = String(event.features?.[0]?.properties?.specimenId ?? "");
    if (id) onSelectRef.current(id);
  };
  const isTouchTap = (event: MapTouchEvent) => {
    if (
      !touchStart ||
      touchMoved ||
      touchCount !== 1 ||
      event.points.length !== 1
    ) {
      return false;
    }
    return performance.now() - lastTouchActivation >= touchClickSuppressionMs;
  };
  const rememberTouchActivation = () => {
    lastTouchActivation = performance.now();
    touchStart = null;
    touchMoved = true;
    touchCount = 0;
  };
  const handleTouchStart = (event: MapTouchEvent) => {
    touchCount = event.points.length;
    touchMoved = touchCount !== 1;
    touchStart = touchMoved ? null : { x: event.point.x, y: event.point.y };
  };
  const handleTouchMove = (event: MapTouchEvent) => {
    if (!touchStart || event.points.length !== 1) {
      touchMoved = true;
      return;
    }
    const distance = Math.hypot(
      event.point.x - touchStart.x,
      event.point.y - touchStart.y,
    );
    if (distance > touchMoveThreshold) touchMoved = true;
  };
  const handleTouchCancel = () => {
    touchStart = null;
    touchMoved = true;
    touchCount = 0;
  };

  map.on("touchstart", handleTouchStart);
  map.on("touchmove", handleTouchMove);
  map.on("touchcancel", handleTouchCancel);

  map.on("click", clusterLayerId, (event) => {
    if (performance.now() - lastTouchActivation < touchClickSuppressionMs)
      return;
    activateCluster(event);
  });
  map.on("touchend", clusterLayerId, (event) => {
    if (!isTouchTap(event)) return;
    rememberTouchActivation();
    activateCluster(event);
  });
  for (const layerId of pointLayerIds) {
    map.on("click", layerId, (event) => {
      if (performance.now() - lastTouchActivation < touchClickSuppressionMs)
        return;
      activatePoint(event);
    });
    map.on("touchend", layerId, (event) => {
      if (!isTouchTap(event)) return;
      rememberTouchActivation();
      activatePoint(event);
    });
  }
  for (const layerId of [clusterLayerId, ...pointLayerIds]) {
    map.on("mouseenter", layerId, () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", layerId, () => {
      map.getCanvas().style.cursor = "";
    });
  }
}

function renderedClusters(map: MapLibreMap): AccessibleCluster[] {
  if (!map.isStyleLoaded() || !map.getLayer(clusterLayerId)) return [];
  const rendered = map.queryRenderedFeatures({ layers: [clusterLayerId] });
  const features = rendered.length
    ? rendered
    : map.querySourceFeatures(pointSourceId);
  const clusters = new Map<number, AccessibleCluster>();
  for (const feature of features) {
    if (feature.geometry.type !== "Point") continue;
    if (feature.properties?.point_count === undefined) continue;
    const id = Number(feature.properties?.cluster_id);
    const count = Number(feature.properties?.point_count);
    const [longitude, latitude] = feature.geometry.coordinates;
    if (
      !Number.isFinite(id) ||
      !Number.isFinite(count) ||
      longitude === undefined ||
      latitude === undefined
    )
      continue;
    const point = map.project([longitude, latitude]);
    const { clientWidth, clientHeight } = map.getContainer();
    if (
      point.x < -40 ||
      point.x > clientWidth + 40 ||
      point.y < -40 ||
      point.y > clientHeight + 40
    )
      continue;
    clusters.set(id, {
      id,
      count,
      birds: Number(feature.properties.birds ?? 0),
      mammals: Number(feature.properties.mammals ?? 0),
      longitude,
      latitude,
      x: point.x,
      y: point.y,
    });
  }
  return [...clusters.values()].sort((first, second) => first.id - second.id);
}

function buildPointCollection(records: MapRecord[]): MapFeatureCollection {
  return {
    type: "FeatureCollection",
    features: records.filter(isMappedRecord).map((record) => ({
      type: "Feature",
      id: record.specimenId,
      geometry: {
        type: "Point",
        coordinates: [record.plotLongitude, record.plotLatitude],
      },
      properties: {
        specimenId: record.specimenId,
        taxonId: record.taxonId,
        classSlug: record.classSlug,
        coordinatePrecision: record.coordinatePrecision,
      },
    })),
  };
}

function buildUncertaintyCollection(
  records: MapRecord[],
  selectedSpecimenId: string | null,
  showAll: boolean,
): MapPolygonFeatureCollection {
  return {
    type: "FeatureCollection",
    features: records.flatMap((record) => {
      const selected = record.specimenId === selectedSpecimenId;
      if (!showAll && !selected) return [];
      const polygon = createUncertaintyPolygon(record, selected);
      return polygon ? [polygon] : [];
    }),
  };
}

function emptyPolygons(): MapPolygonFeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

function fitRecords(
  map: MapLibreMap,
  records: MapRecord[],
  immediate: boolean,
  maxZoom = 10.5,
) {
  const mapped = records.filter(isMappedRecord);
  if (mapped.length === 0) {
    map.easeTo({
      center: defaultMapCenter,
      zoom: defaultMapZoom,
      duration: immediate ? 0 : 350,
    });
    return;
  }
  if (mapped.length === 1) {
    map.easeTo({
      center: [mapped[0]!.plotLongitude, mapped[0]!.plotLatitude],
      zoom: 10.5,
      duration: immediate ? 0 : 350,
    });
    return;
  }
  const bounds = new maplibregl.LngLatBounds();
  for (const record of mapped)
    bounds.extend([record.plotLongitude, record.plotLatitude] as LngLatLike);
  map.fitBounds(bounds, {
    padding: { top: 48, right: 48, bottom: 48, left: 48 },
    maxZoom,
    duration: immediate ? 0 : 450,
  });
}

function popupOffset(container: HTMLElement): [number, number] {
  // Offsets keep fitBounds independent of the last open card, even after
  // a resize. Reserve the space below the pin for the narrow layout.
  return container.clientWidth < 580
    ? [0, -Math.min(190, Math.max(0, container.clientHeight / 2 - 60))]
    : [120, 0];
}

function clusterDescription({ count, birds, mammals }: AccessibleCluster) {
  const other = count - birds - mammals;
  return [
    birds && `${birds} ${birds === 1 ? "bird" : "birds"}`,
    mammals && `${mammals} ${mammals === 1 ? "mammal" : "mammals"}`,
    other && `${other} other`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
