// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { InvalidAssetFileError } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { createVoxelModelFile } from "#src/asset/voxelModel.ts";
import { VOXEL_MODEL_FILE } from "#src/asset/voxelModelFile.ts";
import { BlockNet } from "#src/model/uv/BlockNet.ts";

// CONSTANTS
const kTexture = {
  id: "texture-1",
  kind: "pixelart"
};

describe("VOXEL_MODEL_FILE.decode", () => {
  test("rejects malformed documents", () => {
    function encode(
      value: unknown
    ): Uint8Array {
      return new TextEncoder().encode(JSON.stringify(value));
    }

    assert.throws(
      () => VOXEL_MODEL_FILE.decode(new TextEncoder().encode("{")),
      InvalidAssetFileError
    );
    assert.throws(
      () => VOXEL_MODEL_FILE.decode(encode({ version: 1, nodes: [] })),
      InvalidAssetFileError
    );
    assert.throws(
      () => VOXEL_MODEL_FILE.decode(encode({ version: 2 })),
      InvalidAssetFileError
    );
    assert.throws(
      () => VOXEL_MODEL_FILE.decode(encode({
        version: 2,
        nodes: [],
        materials: [],
        texture: "tex"
      })),
      InvalidAssetFileError
    );
    assert.throws(
      () => VOXEL_MODEL_FILE.decode(encode({
        version: 2,
        nodes: [],
        materials: []
      })),
      InvalidAssetFileError
    );
    assert.throws(
      () => VOXEL_MODEL_FILE.decode(encode({
        version: 2,
        nodes: [],
        texture: kTexture
      })),
      InvalidAssetFileError
    );
  });

  test("rejects a block without its transform and UV layout", () => {
    const content = new TextEncoder().encode(JSON.stringify({
      version: 2,
      nodes: [
        {
          kind: "block",
          id: "a",
          parentId: null,
          name: "Block"
        }
      ],
      materials: [],
      texture: kTexture
    }));

    assert.throws(
      () => VOXEL_MODEL_FILE.decode(content),
      /\/nodes\/0/
    );
  });

  test("rejects a stored transform part that is not a vector", () => {
    const content = new TextEncoder().encode(JSON.stringify({
      version: 2,
      nodes: [
        {
          kind: "block",
          id: "a",
          parentId: null,
          name: "Block",
          transform: { size: { x: 2 } },
          uv: BlockNet.create()
        }
      ],
      materials: [],
      animationSets: [],
      texture: kTexture
    }));

    assert.throws(
      () => VOXEL_MODEL_FILE.decode(content),
      /\/nodes\/0/
    );
  });
});

describe("VOXEL_MODEL_FILE.encode", () => {
  test("leaves out a missing reference image, which reads back as null", () => {
    const file = createVoxelModelFile({ texture: kTexture });
    const stored = VOXEL_MODEL_FILE.encode(file);

    assert.equal("referenceImage" in JSON.parse(new TextDecoder().decode(stored)), false);
    assert.equal(VOXEL_MODEL_FILE.decode(stored).referenceImage, null);
  });
});
