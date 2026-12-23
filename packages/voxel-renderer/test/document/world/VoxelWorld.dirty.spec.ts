// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  VoxelWorld,
  type VoxelCoord
} from "../../../src/document/world/index.ts";
import { flatPatch } from "../../helpers/voxelPatch.ts";
import {
  clearAllDirty,
  makeWorld,
  writeVoxel
} from "../../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kOffsets = [{ x: 1, y: 0, z: -3 }, { x: -2, y: 1, z: 5 }, kOrigin];
const kWriters = {
  direct: placeEach,
  transaction: (world: VoxelWorld, cells: VoxelCoord[]) => world.transaction(
    () => placeEach(world, cells)
  ),
  patch: (world: VoxelWorld, cells: VoxelCoord[]) => world.patchVoxels(
    "A",
    flatPatch(cells.flatMap(({ x, y, z }) => [x, y, z, 2, 0]))
  )
};

function placeEach(
  world: VoxelWorld,
  cells: VoxelCoord[]
): void {
  for (const position of cells) {
    world.placeVoxel("A", { position, blockId: 2 });
  }
}

function randomCells(
  count: number,
  seed: number
): VoxelCoord[] {
  let state = seed;
  function next(
    span: number
  ): number {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;

    return (state % span) - (span / 2);
  }

  return Array.from({ length: count }, () => {
    return { x: next(24), y: next(8), z: next(24) };
  });
}

function dirtyKeys(
  world: VoxelWorld
): string[] {
  return Array.from(
    world.dirtyChunks(),
    ({ layer, chunk }) => `${layer.name}:${chunk}`
  ).sort();
}

function dirtyAfter(
  mode: keyof typeof kWriters,
  positions: VoxelCoord[]
): string[] {
  const { world } = makeWorld("A", "B", "C");
  for (const [index, name] of ["A", "B", "C"].entries()) {
    world.placeLayer(name, positions[index]);
    for (const cell of randomCells(200, index + 65)) {
      writeVoxel(world, name, cell);
    }
  }
  clearAllDirty(world);
  kWriters[mode](world, randomCells(300, 7));

  return dirtyKeys(world);
}

describe("VoxelWorld dirty chunks", () => {
  it("are the ones around an edited cell, in every layer", () => {
    const { world, layers: [lower, upper] } = makeWorld("Lower", "Upper");
    lower.position = { x: 4, y: 0, z: 0 };
    for (const [cx, cy, cz] of [[0, 0, 0], [0, 1, 1], [1, 1, 1], [-1, 0, 0]]) {
      lower.ensureChunk(cx, cy, cz);
      upper.ensureChunk(cx + 1, cy, cz);
    }
    const [inside, cornerCell] = [{ x: 5, y: 1, z: 1 }, { x: 7, y: 3, z: 3 }];
    const insideKeys = ["Lower:0,0,0", "Upper:1,0,0"];
    const cornerKeys = [
      ...["Lower:0,0,0", "Lower:0,1,1", "Lower:1,1,1"],
      ...["Upper:1,0,0", "Upper:1,1,1", "Upper:2,1,1"]
    ];
    writeVoxel(world, "Upper", { x: 6, y: 1, z: 1 });
    for (const [position, keys] of [[inside, insideKeys], [cornerCell, cornerKeys]] as const) {
      for (const edit of [
        () => world.placeVoxel("Upper", { position, blockId: 1 }),
        () => writeVoxel(world, "Upper", position, { blockId: 2, transform: 0 }),
        () => world.removeVoxel("Upper", { position })
      ]) {
        clearAllDirty(world);
        edit();
        assert.deepEqual(dirtyKeys(world), keys, String(edit));
      }
    }
  });

  it("are the same whether written one by one, in a transaction or as a patch", () => {
    const aligned = [kOrigin, kOrigin, kOrigin];
    assert.deepEqual(dirtyAfter("transaction", aligned), dirtyAfter("direct", aligned));
    const batched = dirtyAfter("transaction", kOffsets);
    assert.deepEqual(dirtyAfter("patch", kOffsets), batched);
    assert.deepEqual(
      dirtyAfter("direct", kOffsets).filter((key) => !batched.includes(key)),
      [],
      "a batch may dirty more, never less"
    );
  });

  it("follow the layers a structural edit can reveal", () => {
    const edits: [name: string, edit: (world: VoxelWorld) => unknown, dirty: string[]][] = [
      ["remove", (world) => world.removeLayer("A"), ["B:2,0,0"]],
      ["clone", (world) => world.cloneLayer("A"), ["A (1):0,0,0", "A:0,0,0", "B:2,0,0"]],
      ["hide", (world) => world.updateLayer("A", { visible: false }), ["A:0,0,0", "B:2,0,0"]],
      ["show again", (world) => world.updateLayer("A", { visible: true }), ["A:0,0,0"]],
      ["composite", (world) => world.updateLayer("A", { compositing: "replace" }), ["A:0,0,0", "B:2,0,0"]],
      ["same compositing", (world) => world.updateLayer("A", { compositing: "composite" }), []],
      ["place", (world) => world.placeLayer("A", { x: 4, y: 0, z: 0 }), ["A:0,0,0", "B:2,0,0"]],
      ["move", (world) => world.moveLayer("A", "up"), ["A:0,0,0", "B:2,0,0"]],
      ["merge all", (world) => world.mergeAllLayers(), ["A:0,0,0", "A:2,0,0"]]
    ];
    for (const [name, edit, dirty] of edits) {
      const { world } = makeWorld("A", "B");
      writeVoxel(world, "A", kOrigin);
      writeVoxel(world, "B", { x: 8, y: 0, z: 0 });
      clearAllDirty(world);
      assert.equal([...world.chunks()].length, 2);
      edit(world);
      assert.deepEqual(dirtyKeys(world), dirty, name);
    }
  });
});
