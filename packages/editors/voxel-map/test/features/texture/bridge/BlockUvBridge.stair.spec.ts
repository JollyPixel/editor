// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Face } from "@jolly-pixel/voxel.renderer";
import type { UVCompound } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { BlockUvBridge } from "../../../../src/features/texture/bridge/BlockUvBridge.ts";
import {
  makeFakeVoxelEngine,
  makeUv,
  blocksetSlot
} from "./blockUvFixtures.ts";

// CONSTANTS
const kStairSlots = [
  "front",
  "back",
  "back.1",
  "left",
  "right",
  "top",
  "top.1",
  "bottom"
];

function setup(
  faceTextures: Record<string, unknown> = {}
) {
  const { view, bridgeOptions } = makeFakeVoxelEngine();
  const uv = makeUv();

  view.document.defineBlock({
    id: 1,
    name: "Stair",
    shapeId: "stair",
    collidable: true,
    faceTextures,
    defaultTexture: { col: 0, row: 0, blocksetId: "atlas" }
  } as never);

  return { view, uv, bridgeOptions };
}

describe("BlockUvBridge — stairs", () => {
  it("gives a stair region every slot its shape emits", () => {
    const { view, uv, bridgeOptions } = setup();
    const bridge = new BlockUvBridge(uv, view, bridgeOptions);

    try {
      bridge.activateBlockset(blocksetSlot("atlas"), 16);
      uv.applyState("block-1", "free");

      const region = uv.get("block-1");
      assert.ok(region);

      assert.deepEqual(
        region.listSlots().map(({ slot }) => slot),
        kStairSlots,
        "eight quads across six faces become eight editable slots"
      );
    }
    finally {
      bridge.dispose();
    }
  });

  it("draws the side of a stair as its L-shaped coverage", () => {
    const { view, uv, bridgeOptions } = setup();
    const bridge = new BlockUvBridge(uv, view, bridgeOptions);

    try {
      bridge.activateBlockset(blocksetSlot("atlas"), 16);
      uv.applyState("block-1", "free");

      const block1Region = uv.get("block-1");
      assert.ok(block1Region);
      const geometry = block1Region.slotGeometry("right") as UVCompound;

      assert.equal(geometry.shape, "compound");
      assert.equal(geometry.parts.length, 2);
      assert.deepEqual(
        geometry.rect,
        { x: 0, y: 0, width: 16, height: 16 },
        "the L's bounds still span one tile"
      );
    }
    finally {
      bridge.dispose();
    }
  });

  it("gives a tread and a riser the footprint of a slab side", () => {
    const { view, uv, bridgeOptions } = setup();
    const bridge = new BlockUvBridge(uv, view, bridgeOptions);

    try {
      bridge.activateBlockset(blocksetSlot("atlas"), 16);
      uv.applyState("block-1", "free");

      const region = uv.get("block-1");
      assert.ok(region);

      assert.deepEqual(
        region.slotRect("top"),
        { x: 0, y: 0, width: 16, height: 8 },
        "a half-depth quad takes half a tile, or its texture is squashed"
      );
      assert.deepEqual(
        region.slotRect("top.1"),
        { x: 0, y: 8, width: 16, height: 8 },
        "the tread sits below it, so the pair covers the tile without overlap"
      );
      assert.deepEqual(
        region.slotRect("back"),
        { x: 0, y: 8, width: 16, height: 8 }
      );
      assert.deepEqual(
        region.slotRect("back.1"),
        { x: 0, y: 0, width: 16, height: 8 }
      );
    }
    finally {
      bridge.dispose();
    }
  });

  it("writes one tile per slot when a slot moves", () => {
    const { view, uv, bridgeOptions } = setup();
    const bridge = new BlockUvBridge(uv, view, bridgeOptions);

    try {
      bridge.activateBlockset(blocksetSlot("atlas"), 16);
      uv.applyState("block-1", "free");
      uv.move("block-1", { x: 48, y: 40, width: 16, height: 8 }, "top.1");

      const updated = view.document.blocks.get(1);
      assert.ok(updated);

      assert.deepEqual(
        {
          col: updated.faceTextures["top.1"].col,
          row: updated.faceTextures["top.1"].row
        },
        { col: 3, row: 2 },
        "the tread moved to its own tile"
      );
      assert.deepEqual(
        {
          col: updated.faceTextures.top.col,
          row: updated.faceTextures.top.row
        },
        { col: 0, row: 0 },
        "the platform above it stayed put"
      );
    }
    finally {
      bridge.dispose();
    }
  });

  it("stacks onto the whole tile, not the partial slot that was selected", () => {
    const { view, uv, bridgeOptions } = setup();
    const bridge = new BlockUvBridge(uv, view, bridgeOptions);

    try {
      bridge.activateBlockset(blocksetSlot("atlas"), 16);
      uv.applyState("block-1", "stacked", "top.1");

      const region = uv.get("block-1");
      assert.ok(region);

      assert.equal(region.stackedFace, "front");
      assert.deepEqual(
        region.slotRect("top.1"),
        { x: 0, y: 0, width: 16, height: 16 },
        "a 16x8 tread must not become the block's shared rectangle"
      );

      const block = view.document.blocks.get(1);
      assert.ok(block);
      const { defaultTexture } = block;
      assert.ok(defaultTexture);
      assert.deepEqual(
        { col: defaultTexture.col, row: defaultTexture.row },
        { col: 0, row: 0 }
      );
    }
    finally {
      bridge.dispose();
    }
  });

  it("frees a moved stair back onto the shape's own slot footprints", () => {
    const { view, uv, bridgeOptions } = setup();
    const bridge = new BlockUvBridge(uv, view, bridgeOptions);

    try {
      bridge.activateBlockset(blocksetSlot("atlas"), 16);
      uv.move("block-1", { x: 48, y: 40, width: 16, height: 8 }, "top.1");
      uv.applyState("block-1", "stacked");
      uv.move("block-1", { x: 32, y: 16, width: 16, height: 16 });
      uv.applyState("block-1", "free");

      const region = uv.get("block-1");
      assert.ok(region);

      assert.deepEqual(
        region.slotRect("top"),
        { x: 32, y: 16, width: 16, height: 8 }
      );
      assert.deepEqual(
        region.slotRect("top.1"),
        { x: 32, y: 24, width: 16, height: 8 },
        "the tread must return to its half of the tile the region now sits on"
      );
    }
    finally {
      bridge.dispose();
    }
  });

  it("rebuilds a legacy stair, inheriting derived slots from their base", () => {
    const { view, uv, bridgeOptions } = setup({
      [Face.PosY]: { col: 2, row: 1, blocksetId: "atlas" }
    });
    const bridge = new BlockUvBridge(uv, view, bridgeOptions);

    try {
      bridge.activateBlockset(blocksetSlot("atlas"), 16);

      const region = uv.get("block-1");
      assert.ok(region);

      assert.deepEqual(
        region.slotRect("top"),
        { x: 32, y: 16, width: 16, height: 8 }
      );
      assert.deepEqual(
        region.slotRect("top.1"),
        { x: 32, y: 24, width: 16, height: 8 },
        "the two halves stack back into the tile the face always had"
      );
    }
    finally {
      bridge.dispose();
    }
  });
});
