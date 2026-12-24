// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  packVoxel,
  rankBetween,
  VoxelWorld,
  type VoxelLayer
} from "../../../src/document/world/index.ts";
import { FACE } from "../../../src/document/geometry/faceDirection.ts";
import {
  deserializeVoxelWorld,
  serializeVoxelWorld
} from "../../../src/document/serialization/index.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import {
  layerNames,
  makeWorld,
  writeVoxel
} from "../../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };

function moveCommand(
  layer: VoxelLayer,
  rank: string
) {
  return { action: "layer-moved", layerId: layer.id, metadata: { rank } } as const;
}

describe("VoxelWorld layers", () => {
  it("add on top under an id used once, and remove once", () => {
    const { world, commands } = makeWorld();
    const draft = world.addLayer("Draft", { id: "draft", visible: false });
    assert.equal(world.addLayer("Other", { id: "draft" }), draft);
    assert.equal(world.findLayer("Draft"), draft);
    assert.equal(world.findLayerById("draft"), draft);
    assert.equal(world.findLayer("NoSuch"), undefined);
    const top = world.addLayer("Top");
    assert.notEqual(top.id, draft.id);
    assert.deepEqual(world.layers(), [top, draft]);
    assert.equal(world.removeLayer("Draft"), true);
    assert.equal(world.removeLayer("Draft"), false);
    assert.deepEqual(world.layers(), [top]);
    assert.deepEqual(commands.map(({ action }) => action), ["added", "added", "removed"]);
    assert.deepEqual(commands[0], {
      action: "added",
      layerId: "draft",
      metadata: { name: "Draft", rank: draft.rank, options: { visible: false } }
    });
  });

  it("restore on top without a command", () => {
    const { world, commands } = makeWorld("Ground");
    const position = { x: 4, y: 0, z: 0 };
    const layer = world.restoreLayer({ id: "layer_42", name: "Props", position });
    assert.equal(world.layers()[0], layer);
    assert.equal(layer.id, "layer_42");
    assert.deepEqual(layer.position, position);
    assert.deepEqual(commands, []);
  });

  it("update only the options they are given, addressed by id once renamed", () => {
    const { world, layers: [layer], commands } = makeWorld("Ground");
    assert.equal(world.updateLayer("Ground", { compositing: "replace", properties: { a: 1 } }), true);
    assert.equal(world.updateLayer("Ground", { visible: false, anchor: true, name: "Floor" }), true);
    assert.equal(world.updateLayer("Ground", { visible: true }), false);
    const { visible, anchor, compositing, properties } = layer;
    assert.deepEqual(
      { visible, anchor, compositing, properties },
      { visible: false, anchor: true, compositing: "replace", properties: { a: 1 } }
    );
    assert.equal(world.findLayer("Floor"), layer);
    assert.deepEqual(commands.at(-1), {
      action: "updated",
      layerId: layer.id,
      metadata: { options: { visible: false, anchor: true, name: "Floor" } }
    });
  });

  it("clear with the removals still pending", () => {
    const { world } = makeWorld("A", "B");
    writeVoxel(world, "A", kOrigin);
    world.templates.createFromLayer("A", { name: "house" });
    world.removeLayer("A");
    world.clear();
    assert.deepEqual(world.layers(), []);
    assert.equal(world.templates.size, 0);
    assert.deepEqual([...world.drainDetachedChunks()], []);
  });

  it("hand over the chunks of a removed layer and the emptied ones, once", () => {
    const { world, layers: [a, b] } = makeWorld("A", "B");
    writeVoxel(world, "A", kOrigin);
    writeVoxel(world, "B", kOrigin);
    const detached = [
      { layer: a, chunk: a.chunkAt(0, 0, 0) },
      { layer: b, chunk: b.chunkAt(0, 0, 0) }
    ];
    world.removeLayer("A");
    world.removeVoxel("B", { position: kOrigin });
    assert.deepEqual([...world.drainDetachedChunks()], detached);
    assert.deepEqual([...world.drainDetachedChunks()], []);
  });
});

describe("VoxelWorld layer order", () => {
  it("moves a layer to a clamped index or past a neighbour, staying dense", () => {
    const { world } = makeWorld("Removed", "A", "B", "C");
    world.removeLayer("Removed");
    const moves: [move: () => void, names: string][] = [
      [() => world.moveLayerTo("C", 2), "B A C"],
      [() => world.moveLayerTo("A", 0), "A B C"],
      [() => world.moveLayerTo("A", 99), "B C A"],
      [() => world.moveLayerTo("A", -4), "A B C"],
      [() => world.moveLayer("A", "down"), "B A C"],
      [() => world.moveLayer("C", "up"), "B C A"]
    ];
    for (const [move, names] of moves) {
      move();
      assert.equal(layerNames(world).join(" "), names, String(move));
      assert.deepEqual(world.layers().map(({ order }) => order), [2, 1, 0]);
    }
  });

  it("emits the rank a move settles on, and nothing for one that changes nothing", () => {
    const { world, layers: [a, b], commands } = makeWorld("A", "B");
    world.moveLayerTo("B", 0);
    world.moveLayerTo("NoSuch", 1);
    world.moveLayer("NoSuch", "up");
    world.moveLayer("A", "down");
    world.moveLayer("B", "up");
    assert.deepEqual(commands, []);
    world.moveLayerTo("B", 99);
    assert.deepEqual(commands, [moveCommand(b, b.rank)]);
    assert.ok(b.rank < a.rank);
  });

  it("converges whichever order concurrent moves arrive in", () => {
    const { world: seed, layers: [a, , c] } = makeWorld("A", "B", "C");
    const moves = [
      moveCommand(a, rankBetween(c.rank, null)),
      moveCommand(c, rankBetween(null, a.rank))
    ];
    for (const order of [moves, moves.toReversed()]) {
      const { world } = makeWorld();
      deserializeVoxelWorld(serializeVoxelWorld(seed), world);
      order.forEach((move) => world.applyCommand(move));
      assert.deepEqual(layerNames(world), ["A", "B", "C"]);
    }
  });
});

describe("VoxelWorld voxels", () => {
  it("composite the highest visible layer that has one", () => {
    const { world, layers: [base, top] } = makeWorld("Base", "Top");
    const under = { x: 5, y: 0, z: 0 };
    writeVoxel(world, "Base", kOrigin, makeVoxelEntry(1));
    writeVoxel(world, "Base", under, makeVoxelEntry(3, 1));
    writeVoxel(world, "Top", kOrigin, makeVoxelEntry(2));
    assert.deepEqual(world.voxelAt(kOrigin), makeVoxelEntry(2));
    assert.equal(world.packedAt(kOrigin), packVoxel(2, 0));
    assert.deepEqual(world.voxelWithLayerAt(kOrigin), { entry: makeVoxelEntry(2), layer: top });
    assert.deepEqual(world.voxelAt(under), makeVoxelEntry(3, 1));
    assert.deepEqual(world.neighbourVoxel({ x: 4, y: 0, z: 0 }, FACE.PosX), makeVoxelEntry(3, 1));
    top.visible = false;
    assert.equal(world.voxelWithLayerAt(kOrigin)?.layer, base);
    assert.equal(world.voxelAt({ x: 9, y: 9, z: 9 }), undefined);
    assert.equal(world.voxelWithLayerAt({ x: 9, y: 9, z: 9 }), undefined);
    assert.equal(world.packedAt({ x: 9, y: 9, z: 9 }), -1);
  });

  it("are refused by an unknown layer, which tolerates a removal", () => {
    const { world, commands } = makeWorld();
    assert.throws(
      () => world.placeVoxel("NoSuch", { position: kOrigin, blockId: 1 }),
      /layer "NoSuch" does not exist/
    );
    world.removeVoxel("NoSuch", { position: kOrigin });
    world.removeVoxelBulk("NoSuch", [{ position: kOrigin }]);
    assert.deepEqual(commands, []);
  });
});

describe("VoxelWorld chunk size", () => {
  it("defaults to 16 and must be a power of two", () => {
    assert.equal(new VoxelWorld().chunkSize, 16);
    assert.equal(new VoxelWorld(8).chunkSize, 8);
    assert.throws(
      () => new VoxelWorld(10),
      /chunkSize must be a power of two up to 1024, received 10/
    );
  });
});
