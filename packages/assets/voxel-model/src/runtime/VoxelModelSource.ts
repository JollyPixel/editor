// Import Third-party Dependencies
import type * as THREE from "three";
import { AssetType } from "@jolly-pixel/asset";

export interface VoxelModelView {
  readonly root: THREE.Object3D;
  castShadow: boolean;
  receiveShadow: boolean;
  dispose(): void;
}

export interface VoxelModelViewOptions {
  requestFrame: () => void;
  /**
   * Merges the blocks into one mesh per material when the source allows it.
   */
  baked: boolean;
}

export interface VoxelModelSource {
  createView(
    options: VoxelModelViewOptions
  ): VoxelModelView;
}

// CONSTANTS
export const VOXEL_MODEL_SOURCE = new AssetType<VoxelModelSource>(
  "voxelmodel"
);
