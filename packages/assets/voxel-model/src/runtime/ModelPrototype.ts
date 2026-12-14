// Import Third-party Dependencies
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { UVGeometryBinding } from "@jolly-pixel/asset.pixel-art/runtime";
import { UVRegion } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  MaterialSurface,
  type BlockNodeJSON,
  type MaterialSurfaceJSON,
  type ModelTreeReader
} from "../model/index.ts";
import {
  BlockBody,
  type BlockMaterial
} from "./blocks/BlockBody.ts";
import { paintBlockMaterial } from "./blocks/paintBlockSurface.ts";
import { ModelCopy } from "./ModelCopy.ts";
import type { ModelTexture } from "./pixelModelTexture.ts";
import type { VoxelModelView } from "./VoxelModelSource.ts";

// CONSTANTS
const kRegionColor = "#ffffff";

export class ModelPrototype {
  readonly #tree: ModelTreeReader;
  readonly #texture: ModelTexture;
  #blocks: THREE.Object3D | null = null;
  #baked: THREE.Object3D | null = null;

  constructor(
    tree: ModelTreeReader,
    texture: ModelTexture
  ) {
    this.#tree = tree;
    this.#texture = texture;
  }

  copy(
    baked: boolean
  ): VoxelModelView {
    return new ModelCopy(baked ? this.#bakedRoot() : this.#blocksRoot());
  }

  dispose(): void {
    const materials = new Set<BlockMaterial>();
    const roots = new Set([this.#blocks, this.#baked]);
    for (const root of roots) {
      root?.traverse((object) => {
        if (isBlockMesh(object)) {
          object.geometry.dispose();
          materials.add(object.material);
        }
      });
    }
    for (const material of materials) {
      material.dispose();
    }
    this.#blocks = null;
    this.#baked = null;
  }

  #blocksRoot(): THREE.Object3D {
    this.#blocks ??= this.#build();

    return this.#blocks;
  }

  #bakedRoot(): THREE.Object3D {
    this.#baked ??= bakeBlocks(this.#blocksRoot()) ?? this.#blocksRoot();

    return this.#baked;
  }

  #build(): THREE.Object3D {
    const { nodes } = this.#tree;
    const root = new THREE.Group();
    const materials = new Map<string, BlockMaterial>();
    const bodies = new Map<string, BlockBody>();
    for (const block of nodes.blocks()) {
      const surface = this.#surface(block);
      const key = MaterialSurface.KEYS.map((field) => surface[field]).join("|");
      let material = materials.get(key);
      if (material === undefined) {
        material = BlockBody.createMaterial();
        paintBlockMaterial(material, surface);
        materials.set(key, material);
      }
      bodies.set(block.id, this.#body(block, material));
    }
    for (const [id, body] of bodies) {
      const parentId = nodes.findTransformParent(id);
      const parent = parentId === null ? undefined : bodies.get(parentId)?.node;
      (parent ?? root).add(body.node);
    }

    return root;
  }

  #body(
    block: BlockNodeJSON,
    material: BlockMaterial
  ): BlockBody {
    const body = new BlockBody({
      shape: block.shape,
      flip: block.flipAxes,
      size: new THREE.Vector3().copy(block.transform.size),
      texture: this.#texture.map,
      material
    });
    body.applyTransform(block.transform);
    new UVGeometryBinding({
      geometry: body.mesh.geometry,
      region: UVRegion.fromLayout(block.uv, { id: block.id, color: kRegionColor }),
      textureSize: this.#texture.size(),
      faceRanges: body.faces
    });

    return body;
  }

  #surface(
    block: BlockNodeJSON
  ): MaterialSurfaceJSON {
    const material = block.materialId === undefined ?
      undefined :
      this.#tree.materials.material(block.materialId);

    return material?.surface ?? MaterialSurface.create();
  }
}

function bakeBlocks(
  root: THREE.Object3D
): THREE.Object3D | null {
  root.updateMatrixWorld(true);
  const parts = new Map<BlockMaterial, THREE.BufferGeometry[]>();
  root.traverse((object) => {
    if (isBlockMesh(object)) {
      const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
      const list = parts.get(object.material) ?? [];
      list.push(geometry);
      parts.set(object.material, list);
    }
  });

  const baked = new THREE.Group();
  for (const [material, geometries] of parts) {
    const merged = mergeGeometries(geometries);
    for (const geometry of geometries) {
      geometry.dispose();
    }
    if (merged === null) {
      baked.traverse((object) => {
        if (isBlockMesh(object)) {
          object.geometry.dispose();
        }
      });

      return null;
    }
    baked.add(new THREE.Mesh(merged, material));
  }

  return baked;
}

function isBlockMesh(
  object: THREE.Object3D
): object is THREE.Mesh<THREE.BufferGeometry, BlockMaterial> {
  const mesh = object as Partial<THREE.Mesh>;

  return mesh.isMesh === true && !Array.isArray(mesh.material);
}
