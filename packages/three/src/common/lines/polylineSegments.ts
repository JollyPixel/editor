// Import Third-party Dependencies
import type * as THREE from "three";

export interface PolylineOptions {
  /**
   * Joins the last point to the first one.
   * @default false
   */
  closed?: boolean;
}

export function polylineSegments(
  points: Iterable<THREE.Vector3Like>,
  options: PolylineOptions = {}
): number[] {
  const path = [...points];
  if (options.closed && path.length > 0) {
    path.push(path[0]);
  }

  const positions: number[] = [];
  for (let index = 1; index < path.length; index++) {
    const from = path[index - 1];
    const to = path[index];
    positions.push(from.x, from.y, from.z, to.x, to.y, to.z);
  }

  return positions;
}
