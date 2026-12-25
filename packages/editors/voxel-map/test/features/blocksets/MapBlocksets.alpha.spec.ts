// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import { composeBlockId } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { setupMapBlocksets } from "../../helpers/mapBlocksets.ts";
import { FakeFrames } from "../../helpers/frames.ts";

// CONSTANTS
const kFirstTile = {
  x: 0,
  y: 0,
  width: 4,
  height: 4
};

function setup() {
  const session = setupMapBlocksets();
  const { document, sources, blocksets } = session;
  const terrain = sources.opened.get("terrain");
  assert.ok(terrain);
  function block() {
    const found = document.blocks.get(composeBlockId(1, 1));
    assert.ok(found);

    return found;
  }

  return {
    ...session,
    terrain,
    mode: () => block().alphaMode,
    rename: () => blocksets.defineBlock({
      ...block(),
      name: "leaves"
    })
  };
}

describe("MapBlocksets alpha modes", () => {
  it("writes a block with the mode its pixels need in one command, once loaded", async() => {
    const { sources, terrain, mode, rename } = setup();
    sources.transparent = true;
    rename();
    assert.equal(mode(), undefined);

    sources.transparent = false;
    await terrain.ready;
    sources.transparent = true;
    const actions: string[] = [];
    terrain.blockset.on("command", (command) => actions.push(command.action));
    rename();

    assert.deepEqual(actions, ["block-defined"]);
    assert.equal(terrain.blockset.blocks.get(1)?.alphaMode, "mask");
    assert.equal(mode(), "mask");
  });

  it("syncs the blocks a blockset repaint changed", async() => {
    const { sources, blocksets, terrain, mode } = setup();
    await terrain.ready;

    sources.transparent = true;
    blocksets.syncAlphaModes("terrain");
    assert.equal(mode(), "mask");

    sources.transparent = false;
    blocksets.syncAlphaModes("terrain", { ...kFirstTile, x: 32, y: 32 });
    assert.equal(mode(), "mask");
    blocksets.syncAlphaModes("terrain", kFirstTile);
    assert.equal(mode(), "opaque");
  });

  it("syncs the blocks a pixel burst changed once the burst settles", async(t) => {
    const frames = new FakeFrames(t);
    const { sources, terrain, mode } = setup();
    await terrain.ready;

    sources.transparent = true;
    sources.pixels.get("terrain")?.emit("changed", { bounds: kFirstTile });
    frames.run();
    assert.equal(mode(), undefined);

    frames.run();
    assert.equal(mode(), "mask");
  });

  it("announces a loaded blockset once its modes are synced", async() => {
    const { sources, blocksets, terrain, mode } = setup();
    const seen: Array<string | undefined> = [];
    sources.transparent = true;
    blocksets.on("change", () => seen.push(mode()));

    await terrain.ready;

    assert.deepEqual(seen, ["mask"]);
  });

  it("resyncs on a map reset, but not while the map is loading", async() => {
    const { sources, editorMap, terrain, mode } = setup();
    editorMap.ready = false;
    sources.transparent = true;
    await terrain.ready;
    editorMap.emit("reset");
    assert.equal(mode(), undefined);

    editorMap.ready = true;
    editorMap.emit("reset");
    assert.equal(mode(), "mask");
  });
});
