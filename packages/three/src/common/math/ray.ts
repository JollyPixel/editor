// Import Third-party Dependencies
import * as THREE from "three";

// CONSTANTS
const kGround = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const kHit = new THREE.Vector3();

export interface GroundHit {
  point: THREE.Vector3;
  distance: number;
}

export interface GroundHitOptions {
  /**
   * Height of the ground plane.
   * @default 0
   */
  height?: number;
  /**
   * @default Infinity
   */
  maxDistance?: number;
  /**
   * Half the side of the ground square centered on the world origin.
   * @default Infinity
   */
  halfSize?: number;
}

export function intersectGround(
  ray: THREE.Ray,
  options: GroundHitOptions = {}
): GroundHit | null {
  const {
    height = 0,
    maxDistance = Infinity,
    halfSize = Infinity
  } = options;
  kGround.constant = -height;
  const point = ray.intersectPlane(kGround, new THREE.Vector3());
  if (
    point === null ||
    Math.abs(point.x) > halfSize ||
    Math.abs(point.z) > halfSize
  ) {
    return null;
  }

  const distance = point.distanceTo(ray.origin);

  return distance > maxDistance ? null : {
    point,
    distance
  };
}

export function enterBox(
  ray: THREE.Ray,
  box: THREE.Box3,
  target = new THREE.Vector3()
): THREE.Vector3 | null {
  if (box.containsPoint(ray.origin)) {
    return null;
  }

  return ray.intersectBox(box, target);
}

export function pickBox(
  ray: THREE.Ray,
  boxes: Iterable<THREE.Box3>
): number | null {
  return pickNearest(
    boxes,
    (box) => (
      enterBox(ray, box, kHit) === null ? null : kHit.distanceTo(ray.origin)
    )
  );
}

export function pickPoint(
  ray: THREE.Ray,
  points: Iterable<THREE.Vector3Like>,
  radius: number
): number | null {
  return pickNearest(
    points,
    (point) => (
      ray.distanceSqToPoint(kHit.copy(point)) > radius ** 2 ?
        null :
        ray.origin.distanceTo(kHit)
    )
  );
}

function pickNearest<T>(
  items: Iterable<T>,
  hitDistance: (item: T) => number | null
): number | null {
  let nearest: number | null = null;
  let nearestDistance = Infinity;
  let index = 0;
  for (const item of items) {
    const distance = hitDistance(item);
    if (distance !== null && distance < nearestDistance) {
      nearest = index;
      nearestDistance = distance;
    }
    index++;
  }

  return nearest;
}
