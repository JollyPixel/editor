// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  VoxelWorld,
  type VoxelCoord
} from "../../../src/document/world/index.ts";
import { worldHistory } from "../../helpers/history.ts";
import { type VoxelWorldContentCommand } from "../../../src/document/commands/index.ts";
import { recordCommands } from "../../helpers/fakes.ts";
import { clearAllDirty, writeVoxel } from "../../helpers/world.ts";
import { flatPatch } from "../../helpers/voxelPatch.ts";

// CONSTANTS
const kLayer = "Ground";
const kOrigin = { x: 0, y: 0, z: 0 };

type WriteMode = "direct" | "transaction" | "patch";

function makeWorld(): {
  world: VoxelWorld;
  commands: VoxelWorldContentCommand[];
} {
  const world = new VoxelWorld(4);
  world.addLayer(kLayer);

  return { world, commands: recordCommands(world) };
}

function dirtyChunks(
  world: VoxelWorld
): string[] {
  const keys: string[] = [];
  for (const { layer, chunk } of world.chunks()) {
    if (chunk.dirty) {
      keys.push(`${layer.name}:${chunk.cx},${chunk.cy},${chunk.cz}`);
    }
  }

  return keys.sort();
}

function* randomCells(
  count: number,
  seed: number
): IterableIterator<VoxelCoord> {
  let state = seed;
  function next(
    span: number
  ): number {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;

    return (state % span) - (span / 2);
  }
  for (let index = 0; index < count; index++) {
    yield { x: next(24), y: next(8), z: next(24) };
  }
}

function dirtyAfterWrites(
  positions: Record<string, VoxelCoord>,
  cells: VoxelCoord[],
  mode: WriteMode
): string[] {
  const world = new VoxelWorld(4);
  for (const [name, position] of Object.entries(positions)) {
    world.addLayer(name);
    world.placeLayer(name, position);
    for (const cell of randomCells(200, name.charCodeAt(0))) {
      writeVoxel(world, name, cell, { blockId: 1, transform: 0 });
    }
  }
  clearAllDirty(world);

  function write(): void {
    for (const cell of cells) {
      world.placeVoxel("A", { position: cell, blockId: 2 });
    }
  }
  if (mode === "transaction") {
    world.transaction(write);
  }
  else if (mode === "patch") {
    world.patchVoxels(
      "A",
      flatPatch(cells.flatMap(({ x, y, z }) => [x, y, z, 2, 0]))
    );
  }
  else {
    write();
  }

  return dirtyChunks(world);
}

describe("VoxelWorld.patchVoxels", () => {
  it("rejects a patch whose length is not a whole number of cells", () => {
    const { world } = makeWorld();

    assert.throws(
      () => world.patchVoxels(kLayer, { palette: [1, 0], cells: [0, 0, 0] }),
      RangeError
    );
  });

  it("rejects a cell that names no palette entry", () => {
    const { world } = makeWorld();

    assert.throws(
      () => world.patchVoxels(kLayer, { palette: [1, 0], cells: [0, 0, 0, 1] }),
      /palette has no entry 1/
    );
  });

  it("emits a copy of the cells as given in one patch", () => {
    const { world, commands } = makeWorld();
    const patch = flatPatch([
      0, 0, 0, 2, 0,
      1, 0, 0, 3, 1,
      0, 0, 0, 4, 0
    ]);

    world.patchVoxels(kLayer, patch);

    const [command] = commands;
    assert.equal(commands.length, 1);
    assert.equal(command?.action, "voxels-patched");
    const layer = world.findLayer(kLayer);
    assert.ok(layer);
    assert.equal(command.layerId, layer.id);
    assert.deepEqual(command.metadata, patch);
    assert.notEqual(command.metadata.cells, patch.cells);
    assert.notEqual(command.metadata.palette, patch.palette);
    assert.equal(world.voxelAt(kOrigin)?.blockId, 4);
    assert.deepEqual(
      world.voxelAt({ x: 1, y: 0, z: 0 }),
      { blockId: 3, transform: 1 }
    );
  });

  it("emits nothing for an empty patch", () => {
    const { world, commands } = makeWorld();

    world.patchVoxels(kLayer, flatPatch([]));

    assert.deepEqual(commands, []);
  });

  it("dirties exactly what the same writes dirty in a transaction", () => {
    const layers = {
      A: { x: 1, y: 0, z: -3 },
      B: { x: -2, y: 1, z: 5 },
      C: kOrigin
    };
    const cells = [...randomCells(300, 13)];

    assert.deepEqual(
      dirtyAfterWrites(layers, cells, "patch"),
      dirtyAfterWrites(layers, cells, "transaction")
    );
  });

  it("joins an enclosing transaction", () => {
    const { world, commands } = makeWorld();

    world.transaction(() => {
      world.placeVoxel(kLayer, { position: kOrigin, blockId: 2 });
      world.patchVoxels(kLayer, flatPatch([0, 0, 0, 0, 0]));
    });

    assert.deepEqual(commands, []);
    assert.equal(world.voxelAt(kOrigin), undefined);
  });

  it("records one undo step when the history is enabled", () => {
    const { world } = makeWorld();
    const history = worldHistory(world);
    world.placeVoxel(kLayer, { position: kOrigin, blockId: 1 });

    world.patchVoxels(kLayer, flatPatch([
      0, 0, 0, 2, 0,
      0, 0, 0, 3, 0,
      1, 0, 0, 4, 0
    ]));
    history.undo();

    assert.equal(world.voxelAt(kOrigin)?.blockId, 1);
    assert.equal(world.voxelAt({ x: 1, y: 0, z: 0 }), undefined);
    assert.equal(history.canUndo, true);
  });

  it("writes nothing when the palette holds an invalid block id", () => {
    const { world, commands } = makeWorld();
    clearAllDirty(world);

    assert.throws(
      () => world.patchVoxels(kLayer, {
        palette: [2, 0, -5, 0],
        cells: [0, 0, 0, 0, 1, 0, 0, 1]
      }),
      RangeError
    );

    assert.deepEqual(commands, []);
    assert.equal(world.voxelAt(kOrigin), undefined);
    assert.deepEqual(dirtyChunks(world), []);
  });

  it("throws on an unknown layer and ignores a removal", () => {
    const { world, commands } = makeWorld();

    assert.throws(
      () => world.patchVoxels("NoSuch", flatPatch([0, 0, 0, 1, 0])),
      /layer "NoSuch" does not exist/
    );
    assert.doesNotThrow(() => world.patchVoxels("NoSuch", flatPatch([0, 0, 0, 0, 0])));
    assert.deepEqual(commands, []);
  });

  it("stays quiet inside silently()", () => {
    const { world, commands } = makeWorld();

    world.silently(() => world.patchVoxels(kLayer, flatPatch([0, 0, 0, 2, 0])));

    assert.deepEqual(commands, []);
    assert.equal(world.voxelAt(kOrigin)?.blockId, 2);
  });
});
