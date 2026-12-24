// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import {
  layerNames,
  makeWorld,
  writeVoxel
} from "../../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kNext = { x: 1, y: 0, z: 0 };

describe("VoxelWorld cloneLayer", () => {
  it("inserts a copy under an unused name, directly above its source", () => {
    const { world, layers: [bottom] } = makeWorld("Bottom", "Top");
    assert.equal(world.cloneLayer("Bottom")?.name, "Bottom (1)");
    assert.equal(world.cloneLayer("Bottom (1)")?.name, "Bottom (2)");
    const clone = world.cloneLayer("Bottom", { name: "Top", visible: false });
    assert.deepEqual([clone?.name, clone?.visible], ["Top (1)", false]);
    assert.notEqual(clone?.id, bottom.id);
    assert.deepEqual(
      world.layers().map(({ name, order }) => [name, order]),
      [["Top", 4], ["Bottom (2)", 3], ["Bottom (1)", 2], ["Top (1)", 1], ["Bottom", 0]]
    );
    assert.equal(world.cloneLayer("Top")?.order, 5);
  });

  it("clones nothing when the source layer is unknown", () => {
    const { world, commands } = makeWorld();
    assert.equal(world.cloneLayer("A", { name: "B" }), undefined);
    assert.deepEqual(commands, []);
  });
});

describe("VoxelWorld mergeLayer", () => {
  it("folds a layer into another, the higher one winning either way", () => {
    for (const [source, target] of [["Top", "Base"], ["Base", "Top"]]) {
      const { world, layers: [base, top] } = makeWorld("Base", "Top");
      base.properties = { owner: "Base", base: 1 };
      top.properties = { owner: "Top", top: 1 };
      writeVoxel(world, "Base", kOrigin, makeVoxelEntry(1));
      writeVoxel(world, "Top", kOrigin, makeVoxelEntry(9, 2));
      writeVoxel(world, source, kNext, makeVoxelEntry(3));
      assert.equal(world.mergeLayer(source, target), true);
      const [merged, ...others] = world.layers();
      assert.deepEqual(others, []);
      assert.deepEqual([merged.name, merged.order], [target, 0]);
      assert.deepEqual(merged.voxelAt(kOrigin), makeVoxelEntry(9, 2), `${source} into ${target}`);
      assert.deepEqual(merged.voxelAt(kNext), makeVoxelEntry(3));
      assert.deepEqual(merged.properties, { owner: target, base: 1, top: 1 });
    }
  });

  it("merges nothing when either side is unknown, or both are the same", () => {
    const { world, commands } = makeWorld("Known");
    for (const [source, target] of [["No", "Known"], ["Known", "No"], ["Known", "Known"]]) {
      assert.equal(world.mergeLayer(source, target), false);
    }
    assert.deepEqual(layerNames(world), ["Known"]);
    assert.deepEqual(commands, []);
  });
});

describe("VoxelWorld mergeAllLayers", () => {
  it("collapses the layers on each side of an excluded one, higher voxels winning", () => {
    const { world, layers: [base, , water, decor] } = makeWorld("Base", "Ground", "Water", "Decor", "Top");
    writeVoxel(world, "Base", kOrigin, makeVoxelEntry(1));
    writeVoxel(world, "Ground", kOrigin, makeVoxelEntry(2));
    writeVoxel(world, "Water", kNext, makeVoxelEntry(5));
    writeVoxel(world, "Top", kNext, makeVoxelEntry(9));
    assert.deepEqual(world.mergeAllLayers({ except: ["Water", "NoSuch"] }), [decor, base]);
    assert.deepEqual(world.layers(), [decor, water, base]);
    assert.equal(base.voxelAt(kOrigin)?.blockId, 2);
    assert.equal(world.voxelAt(kNext)?.blockId, 9);
    assert.deepEqual(world.mergeAllLayers(), [base]);
    assert.deepEqual(world.layers(), [base]);
    assert.equal(base.voxelAt(kNext)?.blockId, 9);
  });

  it("leaves a lone, empty or fully excluded stack as it is", () => {
    assert.deepEqual(makeWorld().world.mergeAllLayers(), []);
    const { world, layers: [only] } = makeWorld("Only");
    assert.deepEqual(world.mergeAllLayers(), [only]);
    assert.deepEqual(world.mergeAllLayers({ except: ["Only"] }), []);
    assert.deepEqual(world.layers(), [only]);
  });
});
