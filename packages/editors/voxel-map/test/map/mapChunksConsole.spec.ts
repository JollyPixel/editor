// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { CommandConsole } from "@jolly-pixel/console";
import { VoxelWorld } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { MAP_CAPABILITY_TABLE } from "../../src/access/MapAccess.ts";
import { mapChunksConsole } from "../../src/map/mapChunksConsole.ts";
import { mapAccess } from "../helpers/mapAccess.ts";

// CONSTANTS
const kLayer = "Ground";

function setup(
  access = mapAccess()
) {
  const commands = new CommandConsole();
  const world = new VoxelWorld(16);
  world.addLayer(kLayer);
  for (const x of [0, 16]) {
    world.placeVoxel(kLayer, {
      position: { x, y: 0, z: 0 },
      blockId: 1
    });
  }
  mapChunksConsole(commands, {
    access,
    editorMap: { world }
  });

  return {
    commands,
    world,
    async submit(
      line: string
    ): Promise<string[]> {
      const from = commands.scrollback.length;
      await commands.submit(line);

      return commands.scrollback
        .slice(from + 1)
        .map((entry) => `${entry.kind}: ${entry.text}`);
    }
  };
}

describe("map.rechunk", () => {
  test("shows the current size without an argument", async() => {
    const { world, submit } = setup();

    assert.deepEqual(await submit("/map.rechunk"), [
      "info: chunk size 16, 2 chunks"
    ]);
    assert.equal(world.chunkSize, 16);
  });

  test("changes the size, and reverts to the one before", async() => {
    const { world, submit } = setup();

    assert.deepEqual(await submit("/map.rechunk 32"), [
      "info: chunk size 16, 2 chunks → chunk size 32, 1 chunk"
    ]);
    assert.equal(world.chunkSize, 32);

    await submit("/revert");
    assert.equal(world.chunkSize, 16);
    assert.equal(world.voxelAt({ x: 16, y: 0, z: 0 })?.blockId, 1);
  });

  test("leaves nothing to revert at the size it already has", async() => {
    const { submit } = setup();

    assert.deepEqual(await submit("/map.rechunk 16"), [
      "info: chunk size 16, 2 chunks"
    ]);
    assert.deepEqual(await submit("/revert"), [
      "info: Nothing to revert"
    ]);
  });

  test("refuses a size out of the list", async() => {
    const { world, submit } = setup();

    await submit("/map.rechunk 20");

    assert.equal(world.chunkSize, 16);
  });

  test("refuses a size the map does not fit in", async() => {
    const { world, submit } = setup();
    world.placeVoxel(kLayer, {
      position: { x: 0, y: 4096, z: 0 },
      blockId: 1
    });

    assert.deepEqual(await submit("/map.rechunk 8"), [
      "error: The map is too large for a chunk size of 8"
    ]);
    assert.equal(world.chunkSize, 16);
  });

  test("refuses without the layers capability", async() => {
    const { world, submit } = setup(
      mapAccess(MAP_CAPABILITY_TABLE.none)
    );

    assert.deepEqual(await submit("/map.rechunk 32"), [
      "error: You cannot change the layers of this map"
    ]);
    assert.equal(world.chunkSize, 16);
  });
});
