// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  packVoxel,
  VoxelTemplate,
  type VoxelTemplateVoxel,
  type VoxelWorld
} from "../../../src/document/world/index.ts";
import { VoxelTransform } from "../../../src/document/geometry/index.ts";
import { worldHistory } from "../../helpers/history.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import {
  layerNames,
  makeWorld,
  writeVoxel
} from "../../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kQuarterTurn = VoxelTransform.pack({ rotation: 1 });
const kHalfTurn = VoxelTransform.pack({ rotation: 2 });
const kSteps = [
  [0, 0, 0, 1, 0],
  [1, 0, 0, 2, kQuarterTurn],
  [2, 1, 0, 3, 0]
];
const kTurnedSteps = [
  [0, 0, 1, 1, kQuarterTurn],
  [0, 0, 0, 2, kHalfTurn],
  [0, 1, -1, 3, kQuarterTurn]
];

function readVoxels(
  source?: { localVoxels(): Iterable<VoxelTemplateVoxel>; }
): number[][] {
  assert.ok(source);

  return Array.from(
    source.localVoxels(),
    ([x, y, z, packed]) => [x, y, z, packed >>> 8, packed & 0xFF]
  ).sort((a, b) => a[3] - b[3]);
}

function makeSource() {
  const { world, commands } = makeWorld("Target", "Source");
  for (const [x, y, z, blockId, transform] of kSteps) {
    writeVoxel(world, "Source", { x: x + 10, y: y + 2, z: z + 5 }, makeVoxelEntry(blockId, transform));
  }

  return { world, templates: world.templates, commands };
}

function makeSteps() {
  const fixture = makeSource();
  const steps = fixture.templates.createFromLayer("Source", { name: "Steps", id: "steps" });
  assert.ok(steps);
  fixture.commands.length = 0;

  return { ...fixture, steps };
}

function targetVoxels(
  world: VoxelWorld
): number[][] {
  assert.deepEqual(layerNames(world), ["Source", "Target"]);

  return readVoxels(world.findLayer("Target"));
}

describe("VoxelTemplates capture", () => {
  it("moves the lowest corner to the origin and pivots on the bottom center", () => {
    const { steps } = makeSteps();
    assert.deepEqual(readVoxels(steps), kSteps);
    assert.deepEqual(steps.size, { x: 3, y: 2, z: 1 });
    assert.deepEqual(steps.pivot, { x: 1, y: 0, z: 0 });
  });

  it("reads its pivot and half-open bounds in world space", () => {
    const { world, templates } = makeSource();
    world.placeLayer("Source", { x: 100, y: 0, z: 0 });
    const template = templates.createFromLayer("Source", {
      name: "Pair",
      pivot: { x: 112, y: 2, z: 5 },
      bounds: { min: { x: 110, y: 0, z: 0 }, max: { x: 112, y: 8, z: 8 } }
    });
    assert.deepEqual(template?.pivot, { x: 2, y: 0, z: 0 });
    assert.deepEqual(readVoxels(template), kSteps.slice(0, 2));
  });

  it("creates nothing from an unknown layer or an empty capture", () => {
    const { templates, commands } = makeSource();
    const empty = new VoxelTemplate({ id: "empty", name: "Empty", positions: [], voxels: [] });
    assert.equal(templates.createFromLayer("NoSuch", { name: "A" }), undefined);
    assert.equal(templates.createFromLayer("Target", { name: "B" }), undefined);
    assert.equal(templates.createFromSnapshot(empty, { name: "C" }), undefined);
    assert.equal(templates.size, 0);
    assert.deepEqual(commands, []);
  });

  it("stores a snapshot under its own name, never reusing an id", () => {
    const { templates, steps } = makeSteps();
    templates.createFromLayer("Source", { name: "A", id: "template_1" });
    const snapshot = steps.transformed(VoxelTransform.fromPacked(kQuarterTurn));
    const turned = templates.createFromSnapshot(snapshot, { name: "Turned" });
    assert.deepEqual([turned?.id, turned?.name], ["template_0", "Turned"]);
    assert.deepEqual(turned?.pivot, snapshot.pivot);
    assert.deepEqual(readVoxels(turned), readVoxels(snapshot));
    assert.equal(templates.createFromSnapshot(snapshot, { name: "B" })?.id, "template_2");
    assert.deepEqual(templates.countBlocks(), new Map([[1, 4], [2, 4], [3, 4]]));
  });
});

describe("VoxelTemplates edits", () => {
  it("rename and move the pivot without touching the voxels", () => {
    const { templates } = makeSteps();
    assert.equal(templates.update("steps", { name: "Stairs", pivot: kOrigin }), true);
    const template = templates.get("steps");
    assert.equal(template?.name, "Stairs");
    assert.deepEqual(template?.pivot, kOrigin);
    assert.deepEqual(readVoxels(template), kSteps);
  });

  it("turn the stored voxels around the pivot", () => {
    const { world, templates } = makeSteps();
    assert.equal(templates.transform("steps", { rotation: 1 }), true);
    assert.deepEqual(templates.get("steps")?.size, { x: 1, y: 2, z: 3 });
    assert.deepEqual(templates.get("steps")?.pivot, { x: 0, y: 0, z: 1 });
    templates.place("steps", { layerName: "Target", position: kOrigin });
    assert.deepEqual(targetVoxels(world), kTurnedSteps);
  });

  it("change nothing for the identity, an unknown template or layer, or taken cells", () => {
    const { templates, commands } = makeSteps();
    const position = { x: 11, y: 2, z: 5 };
    assert.equal(templates.update("nope", { name: "X" }), false);
    assert.equal(templates.remove("nope"), false);
    assert.equal(templates.transform("nope", { rotation: 1 }), false);
    assert.equal(templates.transform("steps", {}), false);
    assert.equal(templates.place("nope", { layerName: "Target", position }), false);
    assert.equal(templates.place("steps", { layerName: "NoSuch", position }), false);
    assert.equal(templates.place("steps", { layerName: "Source", position, overwrite: false }), false);
    assert.deepEqual(commands, []);
  });
});

describe("VoxelTemplates placement", () => {
  it("puts the pivot on the position, composing the transforms", () => {
    const { world, templates } = makeSteps();
    assert.equal(templates.place("steps", { layerName: "Target", position: { x: 0, y: 10, z: 0 } }), true);
    assert.deepEqual(
      targetVoxels(world),
      kSteps.map(([x, y, ...rest]) => [x - 1, y + 10, ...rest])
    );
    const { world: other, templates: turned } = makeSteps();
    turned.place("steps", { layerName: "Target", position: kOrigin, transform: { rotation: 1 } });
    assert.deepEqual(targetVoxels(other), kTurnedSteps);
  });

  it("replaces voxels unless told to fill empty cells only", () => {
    for (const [overwrite, blockId] of [[undefined, 2], [false, 9]] as const) {
      const { world, templates } = makeSteps();
      writeVoxel(world, "Target", kOrigin, makeVoxelEntry(9));
      templates.place("steps", { layerName: "Target", position: kOrigin, overwrite });
      const target = world.findLayer("Target");
      assert.equal(target?.voxelAt(kOrigin)?.blockId, blockId);
      assert.equal(target?.packedAt({ x: -1, y: 0, z: 0 }), packVoxel(1, 0));
    }
  });

  it("is undone as one history step", () => {
    const { world, templates } = makeSteps();
    const history = worldHistory(world);
    templates.place("steps", { layerName: "Target", position: kOrigin });
    assert.equal(targetVoxels(world).length, 3);
    assert.equal(history.undo(), true);
    assert.deepEqual(targetVoxels(world), []);
    assert.equal(history.canUndo, false);
  });
});
