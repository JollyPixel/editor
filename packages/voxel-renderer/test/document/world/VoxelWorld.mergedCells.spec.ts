// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { VoxelEntry, VoxelWorld } from "../../../src/document/world/index.ts";
import { VoxelTransform } from "../../../src/document/geometry/index.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import { flatPatch } from "../../helpers/voxelPatch.ts";
import { makeWorld } from "../../helpers/world.ts";

// CONSTANTS
const [kStone, kWood, kGlass] = [1, 2, 3];
const kCell = { x: 1, y: 0, z: 2 };
const kFlipped = VoxelTransform.pack({ flipY: true });
const kMerged = {
  ...makeVoxelEntry(kStone),
  partner: makeVoxelEntry(kWood, kFlipped)
};

function mergeAt(
  world: VoxelWorld
): void {
  world.placeVoxel("Ground", { position: kCell, blockId: kStone });
  world.placeVoxel("Ground", { position: kCell, blockId: kWood, flipY: true, merge: true });
}

describe("VoxelWorld merged cells", () => {
  it("hold two shapes until one is removed or the cell is written again", () => {
    const edits: [name: string, edit: (world: VoxelWorld) => unknown, entry?: VoxelEntry][] = [
      ["nothing", () => undefined, kMerged],
      [
        "merging a third shape",
        (world) => world.placeVoxel("Ground", { position: kCell, blockId: kGlass, merge: true }),
        makeVoxelEntry(kGlass)
      ],
      [
        "a plain write",
        (world) => world.placeVoxel("Ground", { position: kCell, blockId: kGlass }),
        makeVoxelEntry(kGlass)
      ],
      ["a removal", (world) => world.removeVoxel("Ground", { position: kCell })],
      ["removing one block", (world) => world.removeBlocks([kStone]), makeVoxelEntry(kWood, kFlipped)],
      ["removing both blocks", (world) => world.removeBlocks([kStone, kWood])]
    ];
    for (const [name, edit, entry] of edits) {
      const { world } = makeWorld("Ground");
      mergeAt(world);
      edit(world);
      assert.deepEqual(world.voxelAt(kCell), entry, name);
      const ids = entry === undefined ? [] : [entry, entry.partner].flatMap((part) => part?.blockId ?? []);
      assert.deepEqual([...world.countBlocks()], ids.map((id) => [id, 1]), name);
    }
  });

  it("turn both shapes with their layer and copy them through a template", () => {
    const { world } = makeWorld("Ground");
    mergeAt(world);
    const template = world.templates.createFromLayer("Ground", { name: "Pair" });
    assert.ok(template);
    const position = { x: 0, y: 2, z: 0 };
    world.templates.place(template.id, { layerName: "Ground", position });
    assert.deepEqual(world.voxelAt(position), kMerged);
    world.removeVoxel("Ground", { position });
    world.transformLayer("Ground", { rotation: 1 });
    assert.deepEqual(world.voxelAt(kCell), {
      ...makeVoxelEntry(kStone, VoxelTransform.pack({ rotation: 1 })),
      partner: makeVoxelEntry(kWood, VoxelTransform.pack({ rotation: 1, flipY: true }))
    });
  });

  it("publish their partner by its index in the patch, and read it back", () => {
    const { world, commands } = makeWorld("Ground");
    world.transaction(() => {
      world.placeVoxel("Ground", { position: { x: 3, y: 0, z: 0 }, blockId: kGlass });
      mergeAt(world);
    });
    const patch = flatPatch(
      [3, 0, 0, kGlass, 0, 1, 0, 2, kStone, 0],
      [1, kWood, kFlipped]
    );
    assert.deepEqual(
      commands.map((command) => "metadata" in command && command.metadata),
      [patch]
    );
    const { world: peer } = makeWorld("Ground");
    peer.patchVoxels("Ground", patch);
    assert.deepEqual(peer.voxelAt(kCell), kMerged);
    assert.equal(peer.voxelAt({ x: 3, y: 0, z: 0 })?.partner, undefined);
  });
});
