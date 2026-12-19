// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  TEXTURE_SIZE,
  createTextureHarness,
  readRegionId,
  stackedAt,
  readUv
} from "./textureHarness.ts";

describe("BlockTextures rename", () => {
  test("a local block rename renames its region in place", () => {
    const { document, addBlock, uv } = createTextureHarness();
    const block = addBlock({ name: "Torso", uv: stackedAt(32) });
    const before = uv.get(readRegionId(block))?.toJSON();
    assert.ok(before);

    document.rename(block.uuid, "Chest");

    assert.deepEqual(
      uv.get(readRegionId(block))?.toJSON(),
      { ...before, name: "Chest" }
    );
  });

  test("a remote block rename renames its region too", () => {
    const { document, addBlock, uv } = createTextureHarness();
    const block = addBlock({ name: "Torso", uv: stackedAt(0) });

    document.applyRemote({
      action: "node-renamed",
      id: block.uuid,
      name: "Chest"
    });

    assert.equal(block.name, "Chest");
    assert.equal(uv.get(readRegionId(block))?.name, "Chest");
  });

  test("keeps the renamed region mapped onto the mesh", () => {
    const { document, addBlock, uv } = createTextureHarness();
    const block = addBlock({ name: "Torso", uv: stackedAt(0) });
    document.rename(block.uuid, "Chest");

    uv.move(readRegionId(block), { x: 32, y: 0, width: 16, height: 16 });

    assert.deepEqual(readUv(block, 1), [48 / TEXTURE_SIZE.x, 1]);
  });
});
