// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  clampUvRegion,
  type FaceRanges
} from "@jolly-pixel/asset.pixel-art/runtime";

// Import Internal Dependencies
import {
  TRANSFORM_DECIMALS,
  type BlockShapeJSON,
  type BlockTransformJSON,
  type MirrorAxes
} from "../../model/index.ts";
import { Vector3 } from "../../model/nodes/Vector3.ts";
import { BlockNode } from "./BlockNode.ts";
import {
  BlockShapeMesh,
  type BlockShapeChanges
} from "./BlockShapeMesh.ts";

export type BlockMaterial = THREE.MeshStandardNodeMaterial;

export type BlockMesh = THREE.Mesh<THREE.BufferGeometry, BlockMaterial>;

export interface BlockBodyOptions {
  shape: BlockShapeJSON;
  flip?: MirrorAxes;
  size: THREE.Vector3;
  texture: THREE.Texture | null;
  material?: BlockMaterial;
}

export class BlockBody {
  static createMaterial(): BlockMaterial {
    return new THREE.MeshStandardNodeMaterial({
      alphaTest: 0.01,
      side: THREE.DoubleSide
    });
  }

  readonly node = new BlockNode();
  readonly mesh: BlockMesh;

  readonly #shapeMesh: BlockShapeMesh;
  readonly #pivotOffset = new THREE.Vector3();

  constructor(
    options: BlockBodyOptions
  ) {
    const {
      shape,
      flip,
      size,
      texture,
      material = BlockBody.createMaterial()
    } = options;

    this.#shapeMesh = new BlockShapeMesh({ shape, flip, size });
    this.mesh = new THREE.Mesh(this.#shapeMesh.geometry, material);
    clampUvRegion(this.mesh, texture);
    this.node.add(this.mesh);
  }

  get size(): THREE.Vector3 {
    return this.#shapeMesh.size;
  }

  get shape(): BlockShapeJSON {
    return this.#shapeMesh.shape;
  }

  get flip(): MirrorAxes {
    return this.#shapeMesh.flip;
  }

  get faces(): Readonly<FaceRanges> {
    return this.#shapeMesh.faces;
  }

  get pivotOffset(): THREE.Vector3 {
    return this.#pivotOffset.clone();
  }

  applyTransform(
    transform: BlockTransformJSON
  ): void {
    const { rotation } = transform;

    this.node.position.copy(transform.position);
    this.moveBoxAroundPivot(new THREE.Vector3().copy(transform.pivotOffset));
    this.node.rotation.set(rotation.x, rotation.y, rotation.z);
    this.node.scale.copy(transform.scale);
    this.resize(new THREE.Vector3().copy(transform.size));
  }

  moveBoxAroundPivot(
    offset: THREE.Vector3
  ): void {
    this.#pivotOffset.copy(offset);
    this.mesh.position.copy(offset).negate();
  }

  resize(
    size: THREE.Vector3
  ): void {
    const sameSize = Vector3.same(
      Vector3.round(this.#shapeMesh.size, TRANSFORM_DECIMALS),
      Vector3.round(size, TRANSFORM_DECIMALS)
    );
    if (!sameSize) {
      this.#shapeMesh.resize(size);
    }
  }

  rebuild(
    changes: BlockShapeChanges
  ): boolean {
    if (!this.#shapeMesh.rebuild(changes)) {
      return false;
    }

    this.mesh.geometry = this.#shapeMesh.geometry;
    clampUvRegion(this.mesh, this.mesh.material.map);

    return true;
  }

  restoreBaseUv(): void {
    this.#shapeMesh.restoreBaseUv();
  }

  dispose(): void {
    this.#shapeMesh.dispose();
    this.mesh.material.dispose();
    this.node.removeFromParent();
  }
}
