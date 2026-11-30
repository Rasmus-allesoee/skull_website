import { describe, expect, it } from "vitest";

import {
  containRect,
  fitTurntableCamera,
  turntableCameraDirection,
  turntableFrameAt,
  turntableSpec,
  turntableYaw,
} from "./turntable";

type Vec3 = [number, number, number];

/** Project a point exactly as the capture camera does, in normalised device units. */
function project(point: Vec3, target: Vec3, distance: number, aspect: number) {
  const v = turntableCameraDirection();
  const right = (() => {
    const r: Vec3 = [v[2], 0, -v[0]];
    const length = Math.hypot(...r);
    return r.map((n) => n / length) as Vec3;
  })();
  const up: Vec3 = [
    v[1] * right[2] - v[2] * right[1],
    v[2] * right[0] - v[0] * right[2],
    v[0] * right[1] - v[1] * right[0],
  ];
  const q = point.map((n, i) => n - target[i]!) as Vec3;
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const depth = distance - dot(q, v);
  const tanV = Math.tan((turntableSpec.fov / 2) * (Math.PI / 180));
  return [
    dot(q, right) / depth / (tanV * aspect),
    dot(q, up) / depth / tanV,
  ] as const;
}

function turn(point: Vec3, center: Vec3, yaw: number): Vec3 {
  const x = point[0] - center[0];
  const z = point[2] - center[2];
  return [
    center[0] + x * Math.cos(yaw) + z * Math.sin(yaw),
    point[1],
    center[2] - x * Math.sin(yaw) + z * Math.cos(yaw),
  ];
}

describe("turntable camera fit", () => {
  // An elongated, asymmetric "skull": long rostrum along +X, deep braincase.
  const points: Vec3[] = [];
  for (let i = 0; i <= 20; i++)
    for (const [y, z] of [
      [0.25, 0.1],
      [-0.1, -0.12],
      [0.05, 0.14],
    ] as const)
      points.push([-0.4 + i * 0.05 + 0.3, y, z]);
  const center: Vec3 = [0.3, 0.05, 0];
  const aspect = turntableSpec.renderWidth / turntableSpec.renderHeight;
  const fit = fitTurntableCamera(points.flat(), center, { aspect });

  it("keeps every point inside the frame margin at every angle", () => {
    let largest = 0;
    for (let frame = 0; frame < turntableSpec.frames; frame++) {
      const yaw = turntableYaw(frame);
      for (const point of points) {
        const [x, y] = project(
          turn(point, center, yaw),
          fit.target,
          fit.distance,
          aspect,
        );
        largest = Math.max(largest, Math.abs(x), Math.abs(y));
      }
    }
    expect(largest).toBeLessThanOrEqual(turntableSpec.fill + 1e-6);
    // Tight: the widest frame actually reaches the fill margin.
    expect(largest).toBeGreaterThan(turntableSpec.fill - 0.01);
  });

  it("centres the union of all silhouettes", () => {
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (let frame = 0; frame < turntableSpec.frames; frame++)
      for (const point of points) {
        const [x, y] = project(
          turn(point, center, turntableYaw(frame)),
          fit.target,
          fit.distance,
          aspect,
        );
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    expect(Math.abs(minX + maxX)).toBeLessThan(0.01);
    expect(Math.abs(minY + maxY)).toBeLessThan(0.01);
  });

  it("rejects an empty sample", () => {
    expect(() => fitTurntableCamera([], [0, 0, 0])).toThrow();
  });
});

describe("relative scrubbing", () => {
  it("needs half a frame of travel before changing", () => {
    expect(turntableFrameAt(0, 4, 400, 36)).toBe(0);
    expect(turntableFrameAt(0, 6, 400, 36)).toBe(1);
    expect(turntableFrameAt(0, -6, 400, 36)).toBe(35);
  });

  it("turns once per element width and wraps both ways", () => {
    expect(turntableFrameAt(0, 400, 400, 36)).toBe(0);
    expect(turntableFrameAt(0, 100, 400, 36)).toBe(9);
    expect(turntableFrameAt(30, 100, 400, 36)).toBe(3);
    expect(turntableFrameAt(3, -800 - 100, 400, 36)).toBe(30);
  });

  it("holds the start frame for a zero-width element", () => {
    expect(turntableFrameAt(5, 50, 0, 36)).toBe(5);
  });
});

describe("containRect", () => {
  it("letterboxes like object-fit: contain", () => {
    expect(containRect(500, 200, 2)).toEqual({
      x: 50,
      y: 0,
      width: 400,
      height: 200,
    });
    expect(containRect(400, 400, 2)).toEqual({
      x: 0,
      y: 100,
      width: 400,
      height: 200,
    });
  });
});
