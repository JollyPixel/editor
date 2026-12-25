// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { composeBlockId } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  atlasBlock,
  BridgeSession,
  rect,
  tile
} from "./BridgeSession.ts";

describe("BlockUvBridge", () => {
  it("restores one region per block of the active blockset and rebuilds them on a switch", () => {
    const session = new BridgeSession([
      atlasBlock(),
      atlasBlock({ id: 2, defaultTexture: tile(2, 1) }),
      atlasBlock({ id: 3, defaultTexture: tile(1, 0, "other") })
    ]);

    assert.deepEqual(session.region.slotRect("front"), rect(0, 0));
    assert.deepEqual(session.uv.get("block-2")?.slotRect("front"), rect(32, 16));
    assert.equal(session.uv.get("block-3"), undefined);

    session.activate("other", 0, 32);

    assert.deepEqual([...session.uv.regions].map((region) => region.id), ["block-3"]);
    assert.deepEqual(session.uv.get("block-3")?.slotRect("front"), rect(32, 0, 32, 32));
  });

  it("names regions after the local id of its slot and writes back to the slot's block", () => {
    const blockId = composeBlockId(2, 1);
    const session = new BridgeSession([
      atlasBlock({ id: blockId }),
      atlasBlock({ defaultTexture: tile(1, 0, "other") })
    ]);
    session.activate("atlas", 2);

    assert.deepEqual([...session.uv.regions].map((region) => region.id), ["block-1"]);
    session.uv.move("block-1", rect(32, 16));

    assert.deepEqual(session.blocks.get(blockId)?.defaultTexture, tile(2, 1));
    assert.deepEqual(session.block.defaultTexture, tile(1, 0, "other"));
  });

  it("selects the region of a block from the active slot only", () => {
    const blockId = composeBlockId(2, 1);
    const session = new BridgeSession([atlasBlock({ id: blockId })]);
    session.activate("atlas", 2);

    session.selection.id = blockId;
    assert.equal(session.uv.selectedRegionId, "block-1");

    session.selection.id = 1;
    assert.equal(session.uv.selectedRegionId, null);

    session.uv.select("block-1");
    assert.equal(session.selection.id, blockId);
  });

  it("follows a block redefined from outside, name included", () => {
    const session = new BridgeSession();

    session.redefine(atlasBlock({ name: "Grass", defaultTexture: tile(3, 2) }));

    assert.deepEqual(session.region.slotRect("front"), rect(48, 32));
    assert.equal(session.region.name, "Grass");
  });

  it("writes a move off the grid as a fractional tile", () => {
    const session = new BridgeSession();

    session.uv.move("block-1", rect(30, 50));

    assert.deepEqual(session.region.slotRect("front"), rect(30, 50));
    assert.deepEqual(session.block.defaultTexture, tile(1.875, 3.125));
    assert.deepEqual(session.writes, [1]);
  });

  it("ignores free-form regions and restores a deleted block region", () => {
    const session = new BridgeSession();
    session.uv.create({ id: "custom-region", width: 8, height: 8 });

    session.uv.move("custom-region", rect(5, 5, 8, 8));
    session.uv.delete("custom-region");
    session.uv.delete("block-1");

    assert.deepEqual([...session.uv.regions].map((region) => region.id), ["block-1"]);
    assert.deepEqual(session.writes, []);
  });

  it("stops syncing both ways once disposed", () => {
    const session = new BridgeSession();
    session.bridge.dispose();

    session.uv.move("block-1", rect(32, 0));
    assert.deepEqual(session.writes, []);

    session.redefine(atlasBlock({ defaultTexture: tile(3, 2) }));
    assert.deepEqual(session.region.slotRect("front"), rect(32, 0));
  });
});
