// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// CONSTANTS
const kMargin = 1.05;
const kMinDistance = 0.01;
const kAspectRounds = 4;
const kOrigin = new THREE.Vector3();
const kWorldUp = new THREE.Vector3(0, 1, 0);

interface Fit {
  x: number;
  y: number;
  distance: number;
}

export class PreviewFraming {
  readonly #center: THREE.Vector3;
  readonly #rotation: THREE.Matrix4;
  readonly #points: readonly THREE.Vector3[];
  readonly #extent: THREE.Box3;

  constructor(
    points: Iterable<THREE.Vector3>,
    direction: THREE.Vector3,
    up: THREE.Vector3 = kWorldUp
  ) {
    const world = Array.from(points);
    if (world.length === 0) {
      throw new Error("The asset shows nothing to preview.");
    }
    this.#center = new THREE.Box3().setFromPoints(world).getCenter(new THREE.Vector3());
    this.#rotation = new THREE.Matrix4().lookAt(direction, kOrigin, up);
    const toView = this.#rotation.clone().transpose();
    const view = world.map(
      (point) => point.clone().sub(this.#center).applyMatrix4(toView)
    );
    this.#points = view;
    this.#extent = new THREE.Box3().setFromPoints(view);
  }

  aspect(
    fov: number
  ): number {
    let aspect = 1;
    for (let round = 0; round < kAspectRounds; round++) {
      aspect = this.#aspectAt(fov, aspect);
    }

    return aspect;
  }

  frame(
    camera: THREE.PerspectiveCamera
  ): void {
    const { x, y, distance } = this.#fit(camera.fov, camera.aspect);
    camera.quaternion.setFromRotationMatrix(this.#rotation);
    camera.position
      .set(x, y, distance)
      .applyMatrix4(this.#rotation)
      .add(this.#center);
    camera.near = Math.max((distance - this.#extent.max.z) / 2, distance / 1000);
    camera.far = (distance - this.#extent.min.z) * 2;
    camera.updateProjectionMatrix();
  }

  #aspectAt(
    fov: number,
    aspect: number
  ): number {
    const fit = this.#fit(fov, aspect);
    const extent = new THREE.Box2();
    const projected = new THREE.Vector2();
    for (const { x, y, z } of this.#points) {
      const away = fit.distance - z;
      extent.expandByPoint(projected.set((x - fit.x) / away, (y - fit.y) / away));
    }
    const { x: width, y: height } = extent.getSize(projected);

    return height > 0 ? width / height : 1;
  }

  #fit(
    fov: number,
    aspect: number
  ): Fit {
    const tanY = Math.tan(THREE.MathUtils.degToRad(fov) / 2) / kMargin;
    const tanX = tanY * aspect;

    let maxX = -Infinity;
    let minX = Infinity;
    let maxY = -Infinity;
    let minY = Infinity;
    for (const { x, y, z } of this.#points) {
      maxX = Math.max(maxX, x + (tanX * z));
      minX = Math.min(minX, x - (tanX * z));
      maxY = Math.max(maxY, y + (tanY * z));
      minY = Math.min(minY, y - (tanY * z));
    }

    return {
      x: (maxX + minX) / 2,
      y: (maxY + minY) / 2,
      distance: Math.max(
        (maxX - minX) / (2 * tanX),
        (maxY - minY) / (2 * tanY),
        kMinDistance
      )
    };
  }
}

export function* boundsCorners(
  object: THREE.Object3D
): IterableIterator<THREE.Vector3> {
  object.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3();
  const stack: THREE.Object3D[] = [object];
  for (let child = stack.pop(); child !== undefined; child = stack.pop()) {
    stack.push(...child.children);
    const local = localBounds(child);
    if (local === null || local.isEmpty()) {
      continue;
    }
    bounds.copy(local).applyMatrix4(child.matrixWorld);
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          yield new THREE.Vector3(x, y, z);
        }
      }
    }
  }
}

function localBounds(
  object: THREE.Object3D
): THREE.Box3 | null {
  if (
    object instanceof THREE.InstancedMesh ||
    object instanceof THREE.SkinnedMesh ||
    object instanceof THREE.BatchedMesh
  ) {
    object.computeBoundingBox();

    return object.boundingBox;
  }
  if ("geometry" in object && object.geometry instanceof THREE.BufferGeometry) {
    const { geometry } = object;
    if (geometry.boundingBox === null) {
      geometry.computeBoundingBox();
    }

    return geometry.boundingBox;
  }

  return null;
}
