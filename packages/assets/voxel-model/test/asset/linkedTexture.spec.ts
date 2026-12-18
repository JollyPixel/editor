// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { linkedTextureId } from "#src/asset/linkedTexture.ts";
import { createVoxelModelFile } from "#src/asset/voxelModel.ts";
import { VoxelModelState } from "#src/asset/voxelModelAssetKind.ts";
import { REFERENCE_IMAGE } from "../helpers/commands.ts";

describe("linkedTextureId", () => {
  test("finds the texture of a model whose reference image is pixel art too", () => {
    const state = new VoxelModelState();
    state.load({
      ...createVoxelModelFile({ texture: { id: "skin", kind: "pixelart" } }),
      referenceImage: { ...REFERENCE_IMAGE, kind: "pixelart" }
    });
    const dependencies = { listDependencies: () => state.dependencies() };

    assert.equal(state.dependencies().length, 2);
    assert.equal(linkedTextureId(dependencies, "model"), "skin");
  });
});
