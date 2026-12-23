// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Cube,
  Ramp,
  RampCornerInner,
  resolveBlockDefinition,
  resolvedBlockTextureSlots,
  shapeTextureLayout,
  Stair,
  type BlockDefinition,
  type BlockShape
} from "../../../../src/document/blocks/index.ts";
import { makeBlockDef } from "../../../helpers/blocks.ts";

// CONSTANTS
const kUnitSpan = { u: 1, v: 1 };
const kSlopeSpan = { u: 1, v: Math.hypot(1, 1) };

function layoutSlot(
  shape: BlockShape,
  slot: string
) {
  return shapeTextureLayout(shape).slots.find((entry) => entry.slot === slot);
}

function blockSlot(
  shape: BlockShape,
  slot: string,
  faceTextures: BlockDefinition["faceTextures"] = {}
) {
  const block = resolveBlockDefinition(makeBlockDef(1, shape.id, { faceTextures }));

  return resolvedBlockTextureSlots(block, shape).find((entry) => entry.slot === slot);
}

describe("shapeTextureLayout", () => {
  it("recognizes only a cube as six full-tile slots", () => {
    const { isBox, slots } = shapeTextureLayout(new Cube());
    assert.equal(isBox, true);
    assert.deepEqual(
      slots.map((entry) => entry.slot),
      ["front", "back", "left", "right", "top", "bottom"]
    );
    assert.deepEqual(slots[0].bounds, { u0: 0, v0: 0, u1: 1, v1: 1 });
    assert.equal(shapeTextureLayout(new RampCornerInner()).isBox, false);
  });

  it("keeps the corner of a triangle and every polygon of a compound slot", () => {
    assert.deepEqual(layoutSlot(new Ramp(), "left")?.parts.map((part) => part.corner), ["bottom-right"]);
    assert.deepEqual(layoutSlot(new Ramp(), "right")?.parts.map((part) => part.corner), ["bottom-left"]);
    assert.equal(layoutSlot(new Stair(), "left")?.parts.length, 2);
  });

  it("spans a slope over its true length, except a sheared facet", () => {
    assert.deepEqual(layoutSlot(new Ramp(), "front")?.span, kUnitSpan);
    assert.deepEqual(layoutSlot(new Ramp(), "left")?.span, kUnitSpan);
    assert.deepEqual(layoutSlot(new Ramp(), "top")?.span, kSlopeSpan);
    assert.deepEqual(layoutSlot(new RampCornerInner(), "top")?.span, kUnitSpan);
  });
});

describe("resolvedBlockTextureSlots", () => {
  it("skips the slots of a block without a texture", () => {
    const block = resolveBlockDefinition(makeBlockDef(1, "cube", { defaultTexture: undefined }));
    assert.deepEqual(resolvedBlockTextureSlots(block, new Cube()), []);
  });

  it("applies a slot override before the block default", () => {
    const top = { blocksetId: "atlas", col: 2, row: 1 };
    assert.deepEqual(blockSlot(new Cube(), "top", { top })?.tile, top);
    assert.deepEqual(blockSlot(new Cube(), "front", { top })?.tile, { col: 0, row: 0 });
  });

  it("spans a slope only when it owns its texture", () => {
    assert.deepEqual(blockSlot(new Ramp(), "top")?.span, kUnitSpan);
    assert.deepEqual(blockSlot(new Ramp(), "top", { top: [1, 0] })?.span, kSlopeSpan);
  });
});
