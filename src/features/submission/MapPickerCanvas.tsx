"use client";

import * as maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";

import type { Coordinates } from "@/domain/submissions/coordinates";
import { getMapStyle } from "@/features/map/provider";

/**
 * The detailed Standard style rather than the site's muted museum style:
 * roads, paths, villages and coastlines make it easier to place a pin where
 * the skull was found. Pin and radius use a deeper brass that holds its
 * contrast on the light map.
 */
const pickerStyle = getMapStyle("liberty");
const pinColour = "#8a6424";

maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

export interface MapPickerCanvasProps {
  point: Coordinates | null;
  /** Uncertainty radius drawn around the pin; null for an exact point. */
  radiusM: number | null;
  onPlace: (coordinates: Coordinates) => void;
}

const circleSource = "submission-uncertainty";

function circleBounds(
  circle: ReturnType<typeof circlePolygon>,
): [[number, number], [number, number]] {
  const ring = circle.geometry.coordinates[0]!;
  const longitudes = ring.map(([longitude]) => longitude);
  const latitudes = ring.map(([, latitude]) => latitude);
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ];
}

interface CircleCollection {
  type: "FeatureCollection";
  features: ReturnType<typeof circlePolygon>[];
}

/** A geodesic circle as a GeoJSON polygon (spherical Earth, 64 steps). */
export function circlePolygon(
  center: Coordinates,
  radiusM: number,
): {
  type: "Feature";
  properties: Record<string, never>;
  geometry: { type: "Polygon"; coordinates: [number, number][][] };
} {
  const earth = 6_371_008.8;
  const angular = radiusM / earth;
  const lat = (center.latitude * Math.PI) / 180;
  const lon = (center.longitude * Math.PI) / 180;
  const ring: [number, number][] = [];
  for (let step = 0; step <= 64; step += 1) {
    const bearing = (step / 64) * 2 * Math.PI;
    const lat2 = Math.asin(
      Math.sin(lat) * Math.cos(angular) +
        Math.cos(lat) * Math.sin(angular) * Math.cos(bearing),
    );
    const lon2 =
      lon +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angular) * Math.cos(lat),
        Math.cos(angular) - Math.sin(lat) * Math.sin(lat2),
      );
    ring.push([(lon2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [ring] },
  };
}

/** The interactive pin map: click to place, drag to move. */
export function MapPickerCanvas({
  point,
  radiusM,
  onPlace,
}: MapPickerCanvasProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const place = useRef(onPlace);
  useEffect(() => {
    place.current = onPlace;
  });
  const initial = useRef(point);
  const shownRadius = useRef(radiusM);
  // The latest circle, applied when the style has loaded and its source
  // exists. `isStyleLoaded()` is not a reliable gate: it reads false again
  // while a detailed style loads tiles, after "load" has already fired.
  const circleData = useRef<CircleCollection>({
    type: "FeatureCollection",
    features: [],
  });

  useEffect(() => {
    if (!container.current) return;
    const start = initial.current;
    const startRadius = shownRadius.current;
    const instance = new maplibregl.Map({
      container: container.current,
      style: pickerStyle.styleUrl,
      center: start ? [start.longitude, start.latitude] : [10, 56],
      zoom: start ? 9 : 3,
      // A restored pin opens with its whole precision circle in view.
      ...(start && startRadius
        ? {
            bounds: circleBounds(circlePolygon(start, startRadius)),
            fitBoundsOptions: { padding: 32, maxZoom: 9 },
          }
        : {}),
      attributionControl: false,
      cooperativeGestures: true,
    });
    instance.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
    );
    // The OpenFreeMap style carries its own attribution.
    instance.addControl(new maplibregl.AttributionControl({ compact: true }));
    instance.on("click", (event) =>
      place.current({
        latitude: event.lngLat.lat,
        longitude: event.lngLat.lng,
      }),
    );
    instance.on("load", () => {
      instance.addSource(circleSource, {
        type: "geojson",
        data: circleData.current,
      });
      instance.addLayer({
        id: `${circleSource}-fill`,
        type: "fill",
        source: circleSource,
        paint: { "fill-color": pinColour, "fill-opacity": 0.16 },
      });
      instance.addLayer({
        id: `${circleSource}-line`,
        type: "line",
        source: circleSource,
        paint: { "line-color": pinColour, "line-width": 2 },
      });
    });
    map.current = instance;
    return () => {
      marker.current?.remove();
      marker.current = null;
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    if (!point) {
      marker.current?.remove();
      marker.current = null;
    } else if (!marker.current) {
      marker.current = new maplibregl.Marker({
        draggable: true,
        color: pinColour,
      })
        .setLngLat([point.longitude, point.latitude])
        .addTo(instance);
      marker.current.on("dragend", () => {
        const at = marker.current!.getLngLat();
        place.current({ latitude: at.lat, longitude: at.lng });
      });
      instance.easeTo({
        center: [point.longitude, point.latitude],
        zoom: Math.max(instance.getZoom(), 8),
      });
    } else {
      marker.current.setLngLat([point.longitude, point.latitude]);
    }
    const circle = point && radiusM ? circlePolygon(point, radiusM) : null;
    // A newly chosen precision zooms out until its whole circle is visible
    // (about 100 km does not fit the view the pin was placed in); it never
    // zooms in, and moving the pin keeps the person's own zoom.
    if (circle && radiusM !== shownRadius.current) {
      instance.fitBounds(circleBounds(circle), {
        padding: 32,
        maxZoom: instance.getZoom(),
        duration: 300,
      });
    }
    shownRadius.current = radiusM;
    circleData.current = {
      type: "FeatureCollection",
      features: circle ? [circle] : [],
    };
    (
      instance.getSource(circleSource) as maplibregl.GeoJSONSource | undefined
    )?.setData(circleData.current);
  }, [point, radiusM]);

  return (
    <div className="map-picker-canvas">
      <div
        ref={container}
        className="map-picker-map"
        role="application"
        aria-label="Map. Click to place the pin, or drag the pin. You can also type coordinates above."
      />
    </div>
  );
}
