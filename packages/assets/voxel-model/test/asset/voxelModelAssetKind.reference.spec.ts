// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createVoxelModelFile } from "#src/asset/voxelModel.ts";
import { VOXEL_MODEL_FILE } from "#src/asset/voxelModelFile.ts";
import {
  voxelModelAssetKind,
  VoxelModelState
} from "#src/asset/voxelModelAssetKind.ts";
import { REFERENCE_IMAGE } from "../helpers/commands.ts";

// CONSTANTS
const kTexture = {
  id: "texture-1",
  kind: "pixelart"
};

describe("voxelModelAssetKind reference image", () => {
  test("comes last in the dependencies and follows a copy", () => {
    const handler = voxelModelAssetKind();
    const state = handler.create("model");
    state.load(createVoxelModelFile({ texture: kTexture }));
    state.applyCommand({
      action: "reference-image-changed",
      image: { ...REFERENCE_IMAGE, kind: "pixelart" }
    });

    assert.deepEqual(handler.dependencies?.(state), [
      kTexture,
      { id: "concept", kind: "pixelart" }
    ]);

    handler.rebind?.(state, new Map([["concept", "concept-copy"]]));
    assert.equal(state.snapshot().referenceImage?.id, "concept-copy");
  });

  test("is listed once when it is the model's texture too", () => {
    const state = new VoxelModelState();
    state.load(createVoxelModelFile({ texture: kTexture }));
    state.applyCommand({
      action: "reference-image-changed",
      image: { ...REFERENCE_IMAGE, ...kTexture }
    });

    assert.deepEqual(state.dependencies(), [kTexture]);
  });

  test("stays out of the built model and its dependencies", async() => {
    const file = createVoxelModelFile({ texture: kTexture });
    const stored = VOXEL_MODEL_FILE.encode({ ...file, referenceImage: REFERENCE_IMAGE });
    const handler = voxelModelAssetKind();
    const state = handler.create("model-1");
    handler.load(state, stored);
    assert.deepEqual(state.toJSON().referenceImage, REFERENCE_IMAGE);

    assert.ok(handler.build?.dependencies);
    const built = await handler.build.build(state, stored);

    assert.deepEqual(JSON.parse(new TextDecoder().decode(built)), file);
    assert.deepEqual(handler.build.dependencies(state), [kTexture]);
  });
});
