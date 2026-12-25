// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BlockShapeRegistry,
  shapeSlots,
  resolveTileRect,
  type FaceDefinition,
  type TileBounds,
  type TileRect
} from "@jolly-pixel/voxel.renderer";
import {
  UVNet,
  type UVGeometry
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  atlasBlock,
  BridgeSession,
  rect,
  tile
} from "./BridgeSession.ts";

function computeBounds(
  uvs: FaceDefinition["uvs"]
): TileBounds {
  const us = uvs.map(([u]) => u);
  const vs = uvs.map(([, v]) => v);

  return {
    u0: Math.min(...us),
    v0: Math.min(...vs),
    u1: Math.max(...us),
    v1: Math.max(...vs)
  };
}

function splitPieces(
  geometry: UVGeometry
): TileRect[] {
  if (!("shape" in geometry)) {
    return [geometry];
  }
  if (geometry.shape === "triangle") {
    return [geometry.rect];
  }

  const { rect: bounds } = geometry;

  return geometry.parts.map((part) => {
    const local = "shape" in part ? part.rect : part;

    return rect(
      bounds.x + (local.x * bounds.width),
      bounds.y + (local.y * bounds.height),
      local.width * bounds.width,
      local.height * bounds.height
    );
  });
}

function sortedRects(
  rects: readonly TileRect[]
): number[][] {
  return rects
    .map(({ x, y, width, height }) => [x, y, width, height].map(
      (value) => Math.round(value * 1e6) / 1e6
    ))
    .toSorted((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
}

describe("BlockUvBridge shapes", () => {
  it("frees every built-in shape onto its own tile, outlined where its mesh samples it", () => {
    for (const shape of BlockShapeRegistry.createDefault()) {
      const session = BridgeSession.shaped(shape.id);
      session.uv.applyState("block-1", "free");

      const { faceTextures } = session.block;
      for (const slot of shapeSlots(shape)) {
        const label = `${shape.id} "${slot.id}"`;
        assert.deepEqual(faceTextures[slot.id], tile(2, 1), label);
        assert.deepEqual(
          sortedRects(splitPieces(session.region.slotGeometry(slot.id))),
          sortedRects(slot.definitions.map((definition) => resolveTileRect(
            faceTextures[slot.id],
            16,
            computeBounds(definition.uvs),
            slot.span
          ))),
          label
        );
      }
    }
  });

  it("keeps the tile and every slot of a shape across a stack round trip, serialized or not", () => {
    for (const { id: shapeId } of BlockShapeRegistry.createDefault()) {
      const session = BridgeSession.shaped(shapeId);
      session.uv.applyState("block-1", "free");
      const before = session.region.listSlots();

      for (const serialized of [false, true]) {
        session.uv.applyState("block-1", "stacked");
        assert.deepEqual(session.block.defaultTexture, tile(2, 1), shapeId);
        if (serialized) {
          session.uv.restore(session.region.toJSON());
        }
        session.uv.applyState("block-1", "free");

        assert.deepEqual(session.region.listSlots(), before, `${shapeId}, serialized ${serialized}`);
      }
    }
  });

  const footprints: [string, Record<string, TileRect>][] = [
    ["pole", { top: rect(38, 16, 4, 16), front: rect(38, 22, 4, 4) }],
    ["slabBottom", { top: rect(32, 16), front: rect(32, 24, 16, 8) }],
    ["ramp", { top: rect(32, 16, 16, 23), front: rect(32, 16) }],
    [
      "stair",
      {
        front: rect(32, 16),
        back: rect(32, 24, 16, 8),
        "back.1": rect(32, 16, 16, 8),
        left: rect(32, 16),
        right: rect(32, 16),
        top: rect(32, 16, 16, 8),
        "top.1": rect(32, 24, 16, 8),
        bottom: rect(32, 16)
      }
    ]
  ];

  for (const [shapeId, slots] of footprints) {
    it(`gives the freed ${shapeId} slots the size of their faces`, () => {
      const session = BridgeSession.shaped(shapeId);
      session.uv.applyState("block-1", "free");

      for (const [slot, expected] of Object.entries(slots)) {
        assert.deepEqual(session.region.slotRect(slot), expected, slot);
      }
    });
  }

  it("draws ramp sides as triangles and stair sides as an L", () => {
    const ramp = BridgeSession.shaped("ramp");
    ramp.uv.applyState("block-1", "free");
    const stair = BridgeSession.shaped("stair");
    stair.uv.applyState("block-1", "free");

    assert.deepEqual(
      ramp.region.listSlots().map(({ slot }) => slot),
      ["front", "left", "right", "top", "bottom"]
    );
    for (const [slot, corner] of [["left", "bottom-right"], ["right", "bottom-left"]]) {
      assert.deepEqual(ramp.region.slotGeometry(slot), {
        shape: "triangle",
        corner,
        rect: rect(32, 16)
      });
    }
    assert.deepEqual(stair.region.slotGeometry("right"), {
      shape: "compound",
      rect: rect(32, 16),
      parts: [rect(0, 0.5, 1, 0.5), rect(0, 0, 0.5, 0.5)]
    });
  });

  it("resizes the region of a block changing shape, without splitting its texture", () => {
    const session = BridgeSession.shaped("cube");

    for (const shapeId of ["stair", "ramp"]) {
      session.redefine(atlasBlock({ shapeId, defaultTexture: tile(2, 1) }));
      assert.equal(session.region.state, "stacked", shapeId);
      assert.deepEqual(session.region.slotRect("top"), rect(32, 16), shapeId);
    }

    session.redefine(atlasBlock({ shapeId: "pole", defaultTexture: tile(2, 1) }));
    session.uv.applyState("block-1", "free");
    assert.deepEqual(session.region.slotRect("front"), rect(38, 22, 4, 4));
  });

  it("stacks onto the largest face, whichever slot was selected", () => {
    const pole = BridgeSession.shaped("pole");
    pole.uv.applyState("block-1", "stacked");
    assert.equal(pole.region.stackedFace, "left");
    assert.deepEqual(pole.region.slotRect("front"), rect(32, 22, 16, 4));

    const stair = BridgeSession.shaped("stair");
    stair.uv.applyState("block-1", "stacked", "top.1");
    assert.equal(stair.region.stackedFace, "front");
    assert.deepEqual(stair.region.slotRect("top.1"), rect(32, 16));
    assert.deepEqual(stair.block.defaultTexture, tile(2, 1));
  });

  it("writes one tile per stair slot, and frees a moved stack onto the shape's footprints", () => {
    const session = BridgeSession.shaped("stair");
    session.uv.applyState("block-1", "free");
    session.uv.move("block-1", rect(48, 40, 16, 8), "top.1");
    assert.deepEqual(session.block.faceTextures["top.1"], tile(3, 2));
    assert.deepEqual(session.block.faceTextures.top, tile(2, 1));

    session.uv.applyState("block-1", "stacked");
    session.uv.move("block-1", rect(0, 32));
    session.uv.applyState("block-1", "free");
    assert.deepEqual(session.region.slotRect("top"), rect(0, 32, 16, 8));
    assert.deepEqual(session.region.slotRect("top.1"), rect(0, 40, 16, 8));
  });

  it("rebuilds a legacy stair, inheriting derived slots from their base", () => {
    const session = BridgeSession.shaped("stair", {
      defaultTexture: tile(0, 0),
      faceTextures: { top: tile(2, 1) }
    });

    assert.deepEqual(session.region.slotRect("top"), rect(32, 16, 16, 8));
    assert.deepEqual(session.region.slotRect("top.1"), rect(32, 24, 16, 8));
  });

  it("unfolds a ramp slope at its true length, through the net picked", () => {
    const session = BridgeSession.shaped("ramp");
    session.uv.applyState("block-1", "unfolded");
    assert.equal(session.region.state, "unfolded");
    assert.deepEqual(session.region.slotGeometry("top"), rect(32, 16, 16, 23));
    assert.deepEqual(session.block.faceTextures.top, tile(2, 1));

    const picked = BridgeSession.shaped("ramp");
    picked.uv.unfold("block-1", new UVNet([["top", "front", "left", "right", "bottom"]]));
    assert.deepEqual(picked.region.slotGeometry("left"), {
      shape: "triangle",
      corner: "bottom-right",
      rect: rect(64, 16)
    });
    assert.equal(picked.region.bounds.height, 23);
  });
});
