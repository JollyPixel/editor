// Import Third-party Dependencies
import * as THREE from "three";
import { isVisibleInHierarchy } from "@jolly-pixel/backend.three";
import { intersectGround } from "@jolly-pixel/three";

// CONSTANTS
const kPivotMaxDistance = 100;
const kPivotFallbackDistance = 10;

export interface ActorResolver {
  findActorId(object: THREE.Object3D): string | null;
}

export interface ActorHit {
  id: string;
  point: THREE.Vector3;
  distance: number;
}

export function actorRaycaster(): THREE.Raycaster {
  const raycaster = new THREE.Raycaster();
  raycaster.layers.enableAll();

  return raycaster;
}

export function castActor(
  aimed: THREE.Raycaster,
  scene: THREE.Object3D,
  targets: ActorResolver,
  excluded: THREE.Object3D | null = null
): ActorHit | null {
  for (const hit of aimed.intersectObjects(scene.children, true)) {
    const id = isVisibleInHierarchy(hit.object) &&
      !isWithin(hit.object, excluded) ?
      targets.findActorId(hit.object) :
      null;
    if (id !== null) {
      return {
        id,
        point: hit.point,
        distance: hit.distance
      };
    }
  }

  return null;
}

function isWithin(
  object: THREE.Object3D,
  ancestor: THREE.Object3D | null
): boolean {
  if (ancestor === null) {
    return false;
  }

  let current: THREE.Object3D | null = object;
  while (current !== null) {
    if (current === ancestor) {
      return true;
    }
    current = current.parent;
  }

  return false;
}

export function pivotPoint(
  aimed: THREE.Raycaster,
  scene: THREE.Object3D,
  targets: ActorResolver
): THREE.Vector3 {
  const hit = castActor(aimed, scene, targets);
  if (hit !== null && hit.distance <= kPivotMaxDistance) {
    return hit.point;
  }

  const { ray } = aimed;

  return intersectGround(ray, { maxDistance: kPivotMaxDistance })?.point ??
    ray.at(kPivotFallbackDistance, new THREE.Vector3());
}
