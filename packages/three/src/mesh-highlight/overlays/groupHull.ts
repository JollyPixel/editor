// Import Third-party Dependencies
import * as THREE from "three";
import {
  ConvexHull,
  type Face
} from "three/addons/math/ConvexHull.js";

// Import Internal Dependencies
import { ContourTopology } from "./ContourTopology.ts";
import {
  geometryBounds,
  positionVersion
} from "./geometryBounds.ts";
import {
  MeshContour,
  sameNumbers
} from "./meshContour.ts";

// CONSTANTS
const kFlatVolumeRatio = 1e-6;
const kAxis = new THREE.Vector3();
const kNormal = new THREE.Vector3();
const kOffset = new THREE.Vector3();
const kToTarget = new THREE.Matrix4();
const kPlacement = new THREE.Matrix4();
const kBounds = new THREE.Box3();
const kSize = new THREE.Vector3();

interface MeshCorners {
  position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  version: number;
  corners: THREE.Vector3[];
}

export class GroupHull {
  #target: THREE.Object3D;
  #fingerprint: number[] = [];
  #contour: MeshContour | null = null;
  #corners = new WeakMap<THREE.BufferGeometry, MeshCorners>();

  constructor(
    target: THREE.Object3D
  ) {
    this.#target = target;
  }

  measure(
    meshes: Iterable<THREE.Mesh>
  ): MeshContour | null {
    this.#target.updateWorldMatrix(true, true);
    kToTarget.copy(this.#target.matrixWorld).invert();

    const fingerprint: number[] = [];
    for (const mesh of meshes) {
      const { geometry } = mesh;
      fingerprint.push(
        mesh.id,
        geometry.id,
        positionVersion(geometry.getAttribute("position")),
        ...kPlacement.multiplyMatrices(kToTarget, mesh.matrixWorld).elements
      );
    }
    if (!sameNumbers(fingerprint, this.#fingerprint)) {
      this.#fingerprint = fingerprint;
      this.#contour = this.#hullContour(meshes);
    }

    return this.#contour;
  }

  #hullContour(
    meshes: Iterable<THREE.Mesh>
  ): MeshContour | null {
    const points: THREE.Vector3[] = [];
    for (const mesh of meshes) {
      kPlacement.multiplyMatrices(kToTarget, mesh.matrixWorld);
      for (const corner of this.#hullCorners(mesh.geometry)) {
        points.push(corner.clone().applyMatrix4(kPlacement));
      }
    }

    return enclosesVolume(points) ?
      new MeshContour(new ContourTopology(hullGeometry(points))) :
      null;
  }

  #hullCorners(
    geometry: THREE.BufferGeometry
  ): THREE.Vector3[] {
    const position = geometry.getAttribute("position");
    const version = positionVersion(position);
    const cached = this.#corners.get(geometry);
    if (cached?.position === position && cached.version === version) {
      return cached.corners;
    }

    const corners = geometry instanceof THREE.InstancedBufferGeometry ?
      boxCorners(geometryBounds(geometry)) :
      shapeCorners(position);
    this.#corners.set(geometry, {
      position,
      version,
      corners
    });

    return corners;
  }
}

function shapeCorners(
  position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute
): THREE.Vector3[] {
  const points = Array.from(
    { length: position.count },
    (_, index) => new THREE.Vector3().fromBufferAttribute(position, index)
  );
  if (!enclosesVolume(points)) {
    return points;
  }

  const hull = new ConvexHull().setFromPoints(points);

  return [...new Set(hull.faces.flatMap(faceCorners))];
}

function boxCorners(
  box: THREE.Box3
): THREE.Vector3[] {
  if (box.isEmpty()) {
    return [];
  }

  const { min, max } = box;

  return [min.x, max.x].flatMap(
    (x) => [min.y, max.y].flatMap(
      (y) => [min.z, max.z].map((z) => new THREE.Vector3(x, y, z))
    )
  );
}

function enclosesVolume(
  points: THREE.Vector3[]
): boolean {
  const [origin] = points;
  if (origin === undefined) {
    return false;
  }

  const far = farthest(points, (point) => point.distanceToSquared(origin));
  kAxis.subVectors(far, origin);
  const side = farthest(
    points,
    (point) => kOffset.subVectors(point, origin).cross(kAxis).lengthSq()
  );
  kNormal.subVectors(side, origin).cross(kAxis);
  const apex = farthest(
    points,
    (point) => Math.abs(kOffset.subVectors(point, origin).dot(kNormal))
  );
  const volume = Math.abs(kOffset.subVectors(apex, origin).dot(kNormal)) / 6;

  kBounds.setFromPoints(points).getSize(kSize);
  const extent = Math.max(kSize.x, kSize.y, kSize.z);

  return volume > kFlatVolumeRatio * (extent ** 3);
}

function farthest(
  points: readonly THREE.Vector3[],
  distance: (point: THREE.Vector3) => number
): THREE.Vector3 {
  let found = points[0];
  let foundDistance = distance(found);
  for (const point of points) {
    const pointDistance = distance(point);
    if (pointDistance > foundDistance) {
      found = point;
      foundDistance = pointDistance;
    }
  }

  return found;
}

function faceCorners(
  face: Face
): THREE.Vector3[] {
  const { edge } = face;

  return [
    edge.tail().point,
    edge.head().point,
    edge.next.head().point
  ];
}

function hullGeometry(
  points: THREE.Vector3[]
): THREE.BufferGeometry {
  const vertices = new ConvexHull()
    .setFromPoints(points)
    .faces
    .flatMap(faceCorners)
    .flatMap((corner) => corner.toArray());

  return new THREE.BufferGeometry().setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3)
  );
}
