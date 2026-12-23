// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  baseSlotName,
  Cube,
  FACE_SLOT_NAMES,
  faceSlotName,
  normalizeSlotKey,
  Pole,
  PoleY,
  Ramp,
  RampCornerInner,
  RampCornerOuter,
  RampValley,
  shapeSlots,
  Slab,
  Stair,
  StairCornerInner,
  StairCornerOuter,
  StairCornerPeak,
  unknownTextureSlots,
  Wall,
  type BlockShape
} from "../../../../src/document/blocks/shape/index.ts";
import { FACE } from "../../../../src/document/geometry/faceDirection.ts";

// CONSTANTS
const kCrossSlots = "right right.1 left left.1 top bottom front front.1 back back.1";

function findSlot(
  shape: BlockShape,
  id: string
) {
  const slot = shapeSlots(shape).find((candidate) => candidate.id === id);
  assert.ok(slot, `${shape.id} has no slot ${id}`);

  return slot;
}

describe("shapeSlots", () => {
  it("names a slot per plane of each face the shape emits", () => {
    const cases: [shape: BlockShape, slots: string][] = [
      [new Cube(), FACE_SLOT_NAMES.join(" ")],
      [new Slab("bottom"), FACE_SLOT_NAMES.join(" ")],
      [new Pole(), FACE_SLOT_NAMES.join(" ")],
      [new PoleY(), FACE_SLOT_NAMES.join(" ")],
      [new Ramp(), "right left top bottom front"],
      [new RampCornerInner(), FACE_SLOT_NAMES.join(" ")],
      [new RampCornerOuter(), "right left bottom front back"],
      [new RampValley(), "right left left.1 top front front.1 back"],
      [new Stair(), "right left top top.1 bottom front back back.1"],
      [new StairCornerInner(), "right left left.1 top top.1 bottom front back back.1"],
      [new StairCornerOuter(), "right right.1 left top top.1 bottom front front.1 back"],
      [new StairCornerPeak(), "right right.1 left top top.1 bottom front front.1 back"],
      [new Slab("notch"), "right left left.1 top bottom front back back.1"],
      [new Pole("cross"), kCrossSlots],
      [new Wall("cross"), kCrossSlots]
    ];
    for (const [shape, slots] of cases) {
      assert.equal(shapeSlots(shape).map(({ id }) => id).join(" "), slots, shape.id);
      assert.equal(shapeSlots(shape), shapeSlots(shape), "memoized");
    }
  });

  it("groups coplanar polygons on their authored projection", () => {
    const cases: [name: string, shape: BlockShape, slot: string, polygons: number, bounds: number[]][] = [
      ["sub-tile pole face", new Pole(), "right", 1, [0, 3 / 8, 1, 5 / 8]],
      ["half-height slab side", new Slab("bottom"), "right", 1, [0, 0, 1, 0.5]],
      ["both quads of a stair side", new Stair(), "right", 2, [0, 0, 1, 1]],
      ["stair platform", new Stair(), "top", 1, [0, 0.5, 1, 1]],
      ["stair tread", new Stair(), "top.1", 1, [0, 0, 1, 0.5]],
      ["lower stair back", new Stair(), "back", 1, [0, 0, 1, 0.5]],
      ["stair riser", new Stair(), "back.1", 1, [0, 0.5, 1, 1]],
      ["inner sides of a tee", new Wall("tee"), "right.1", 2, [0, 0, 1, 1]],
      ["non-adjacent corner quads", new StairCornerInner(), "left", 2, [0, 0, 1, 1]],
      ["pinned slope and flat top", new RampCornerInner(), "top", 2, [0, 0, 1, 1]]
    ];
    for (const [name, shape, id, polygons, bounds] of cases) {
      const { definitions } = findSlot(shape, id);
      const us = definitions.flatMap(({ uvs }) => uvs.map(([u]) => u));
      const vs = definitions.flatMap(({ uvs }) => uvs.map(([, v]) => v));
      assert.equal(definitions.length, polygons, name);
      assert.deepEqual(
        [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)],
        bounds,
        name
      );
    }
  });
});

describe("texture slot keys", () => {
  it("read a face number, a face name or a derived name", () => {
    assert.deepEqual(
      [FACE.PosX, FACE.NegX, FACE.PosY, FACE.NegY, FACE.PosZ, FACE.NegZ].map(faceSlotName),
      ["right", "left", "top", "bottom", "front", "back"]
    );
    assert.deepEqual(["3", "top.1", "6"].map(normalizeSlotKey), ["bottom", "top.1", "6"]);
    assert.deepEqual(["top.1", "top"].map(baseSlotName), ["top", "top"]);
  });

  it("are unknown when they name neither a face nor a slot of the shape", () => {
    const pinned: BlockShape = {
      id: "capped",
      faces: [{ ...new Cube().faces[0], slot: "cap" }],
      collisionHint: "box",
      occludes: () => false
    };
    const cases: [shape: BlockShape, keys: string[], unknown: string[]][] = [
      [new Cube(), ["top", "negY", "posX"], ["negY", "posX"]],
      [new Cube(), [String(FACE.NegZ), String(FACE.PosY)], []],
      [new Ramp(), ["back"], []],
      [new Stair(), ["top.1", "back.1", "front.1"], ["front.1"]],
      [pinned, ["cap", "lid"], ["lid"]]
    ];
    for (const [shape, keys, unknown] of cases) {
      assert.deepEqual(unknownTextureSlots(keys, shape), unknown, `${shape.id}: ${keys}`);
    }
  });
});
