// Import Third-party Dependencies
import type * as THREE from "three";

// Import Internal Dependencies
import type { Axis } from "./axes.ts";

export type SnapStep = number | THREE.Vector3Like | null;

export function resolveSnapStep(
  snap: SnapStep,
  axis: Axis
): number {
  if (snap === null) {
    return 0;
  }

  return typeof snap === "number" ? snap : snap[axis];
}

export function snapValue(
  value: number,
  step: number,
  offset = 0
): number {
  if (!Number.isFinite(step) || step <= 0) {
    return value;
  }

  const snapped = (Math.round((value - offset) / step) * step) + offset;

  return snapped === 0 ? 0 : snapped;
}
