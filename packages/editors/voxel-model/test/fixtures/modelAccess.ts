// Import Third-party Dependencies
import type { VoxelModelCommandAction } from "@jolly-pixel/asset.voxel-model/client";
import { FakeGrants } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  MODEL_CAPABILITY_TABLE,
  type ModelAccess,
  type ModelCapability
} from "../../src/access/ModelAccess.ts";

export type TestModelAccess = FakeGrants<VoxelModelCommandAction, ModelCapability>;

export function modelAccess(
  current?: ModelAccess
): TestModelAccess {
  return new FakeGrants(MODEL_CAPABILITY_TABLE, current);
}
