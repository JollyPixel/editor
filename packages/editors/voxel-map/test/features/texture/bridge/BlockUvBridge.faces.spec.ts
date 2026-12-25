// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockUv } from "../../../../src/features/texture/uv/BlockUv.ts";
import {
  BridgeSession,
  rect,
  tile
} from "./BridgeSession.ts";

describe("BlockUvBridge face textures", () => {
  it("frees all six faces in place, moves one, then stacks onto it", () => {
    const session = BridgeSession.shaped("cube");
    const { uv, blocks } = session;

    uv.applyState("block-1", "free");
    const freed = blocks.get(1)?.faceTextures ?? {};
    assert.deepEqual(
      Object.keys(freed).sort(),
      ["back", "bottom", "front", "left", "right", "top"]
    );
    for (const [face, texture] of Object.entries(freed)) {
      assert.deepEqual(texture, tile(2, 1), face);
    }

    uv.move("block-1", rect(48, 32), "top");
    assert.deepEqual(blocks.get(1)?.faceTextures, { ...freed, top: tile(3, 2) });

    session.editorMap.emit("blockRegistryChanged", "redefined");
    assert.equal(uv.get("block-1")?.state, "free");
    assert.deepEqual(uv.get("block-1")?.slotRect("top"), rect(48, 32));

    uv.applyState("block-1", "stacked", "top");
    assert.deepEqual(blocks.get(1)?.faceTextures, {});
    assert.deepEqual(blocks.get(1)?.defaultTexture, tile(3, 2));
  });

  it("rebuilds partial face textures as free, filling gaps from the default texture", () => {
    const session = BridgeSession.shaped("cube", {
      faceTextures: { top: tile(3, 0) }
    });

    assert.equal(session.region.state, "free");
    assert.deepEqual(session.region.slotRect("top"), rect(48, 0));
    assert.deepEqual(session.region.slotRect("front"), rect(32, 16));
  });

  it("limits a block without a default texture to its textured faces", () => {
    const session = BridgeSession.shaped("cube", {
      defaultTexture: undefined,
      faceTextures: { top: tile(3, 0) }
    });

    assert.equal(session.region.state, "free");
    assert.deepEqual(session.region.slots, ["top"]);
    assert.deepEqual(session.region.slotRect("top"), rect(48, 0));
  });

  it("unfolds onto one whole tile per face, kept when the block is freed", () => {
    const session = BridgeSession.shaped("cube");
    const unfolded = {
      front: tile(2, 1),
      back: tile(3, 1),
      left: tile(2, 2),
      right: tile(3, 2),
      top: tile(2, 3),
      bottom: tile(3, 3)
    };

    session.uv.applyState("block-1", "unfolded");
    assert.deepEqual(session.block.faceTextures, unfolded);

    session.uv.applyState("block-1", "free");
    assert.deepEqual(session.block.faceTextures, unfolded);
  });
});

describe("BlockUvBridge rotation", () => {
  it("rotates the default tile of a stacked block and back", () => {
    const session = BridgeSession.shaped("cube");

    session.uv.rotate("block-1", "cw");
    assert.deepEqual(session.block.defaultTexture, { ...tile(2, 1), rotation: 1 });
    assert.deepEqual(session.block.faceTextures, {});

    session.uv.rotate("block-1", "ccw");
    assert.deepEqual(session.block.defaultTexture, tile(2, 1));
  });

  it("builds a rotated stacked region from a rotated default tile", () => {
    const session = BridgeSession.shaped("cube", {
      defaultTexture: { ...tile(2, 1), rotation: 2 }
    });

    assert.deepEqual(session.region.slotGeometry("top"), { ...rect(32, 16), rotation: 2 });
  });

  for (const [shapeId, slot] of [
    ["cube", "top"],
    ["stair", "back.1"],
    ["ramp", "left"],
    ["ramp", "top"]
  ]) {
    it(`rotates only the freed ${shapeId} "${slot}" slot, and reads it back`, () => {
      const session = BridgeSession.shaped(shapeId);
      session.uv.applyState("block-1", "free");

      session.uv.rotate("block-1", "cw", slot);

      const { faceTextures } = session.block;
      assert.equal(faceTextures[slot].rotation, 1);
      assert.equal(faceTextures.front.rotation, undefined);
      assert.deepEqual(
        new BlockUv(session.block, session.shapes.get(shapeId), 16).region().slotGeometry(slot),
        session.region.slotGeometry(slot)
      );
    });
  }
});
