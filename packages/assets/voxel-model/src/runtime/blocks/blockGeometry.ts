// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { FaceRanges } from "@jolly-pixel/asset.pixel-art/runtime";

// Import Internal Dependencies
import {
  BlockFlip,
  ShapeMesh,
  type BlockShapeJSON,
  type MirrorAxes
} from "../../model/index.ts";

export interface BlockGeometry {
  /**
   * Its `uv` attribute holds each face's own 0 to 1 coordinates.
   */
  geometry: THREE.BufferGeometry;
  faces: Readonly<FaceRanges>;
}

export function blockGeometry(
  shape: BlockShapeJSON,
  size: THREE.Vector3,
  flip: Readonly<MirrorAxes> = BlockFlip.none
): BlockGeometry {
  const mesh = ShapeMesh.unit(shape);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(mesh.positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(mesh.normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(mesh.uvs, 2));
  geometry.setIndex([...mesh.indices]);

  return {
    geometry: placed(geometry, size, flip),
    faces: mesh.faces
  };
}

function placed(
  geometry: THREE.BufferGeometry,
  size: THREE.Vector3,
  flip: Readonly<MirrorAxes>
): THREE.BufferGeometry {
  const scale = new THREE.Vector3(
    signed(size.x, flip.x),
    signed(size.y, flip.y),
    signed(size.z, flip.z)
  );
  geometry.applyMatrix4(new THREE.Matrix4().makeScale(scale.x, scale.y, scale.z));

  if (scale.x * scale.y * scale.z < 0) {
    const index = geometry.getIndex();
    if (index === null) {
      throw new Error("blockGeometry: a mirrored block needs an indexed geometry.");
    }
    for (let triangle = 0; triangle < index.count; triangle += 3) {
      const second = index.getX(triangle + 1);
      index.setX(triangle + 1, index.getX(triangle + 2));
      index.setX(triangle + 2, second);
    }
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return geometry;
}

function signed(
  length: number,
  flipped: boolean
): number {
  const magnitude = Math.max(Math.abs(length), Number.EPSILON);

  return flipped ? -magnitude : magnitude;
}
