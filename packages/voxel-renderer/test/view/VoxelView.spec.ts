// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VoxelDocument } from "../../src/document/VoxelDocument.ts";
import { MISSING_BLOCKSET_ID } from "../../src/document/blocksets/index.ts";
import type { VoxelView } from "../../src/view/VoxelView.ts";
import { makeAtlasDef } from "../helpers/atlas.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import { makeLogger } from "../helpers/fakes.ts";
import {
  chunkMeshes,
  countFaces,
  createView,
  makeView,
  placeCube,
  type ViewTestOptions
} from "../helpers/view.ts";
import { mockTexture } from "../helpers/mockTexture.ts";
import { CUBE_ID } from "../helpers/ids.ts";

// CONSTANTS
const kOtherId = 7;
const kOrigin = { x: 0, y: 0, z: 0 };

function makeCubeView(
  options: ViewTestOptions = {}
): VoxelView {
  const view = makeView(options);
  placeCube(view, "Ground", kOrigin);
  view.flush();

  return view;
}

function saveStoneWorld() {
  const source = new VoxelDocument({
    layers: ["Ground"],
    blocksets: [makeAtlasDef({ id: "stone" })]
  });
  source.world.placeVoxel("Ground", { position: kOrigin, blockId: CUBE_ID });

  return source.save();
}

describe("VoxelView - document", () => {
  it("draws nothing until a tick", () => {
    const view = createView({ layers: ["Ground"] });
    assert.ok(view.document.world.findLayer("Ground"));
    assert.equal(chunkMeshes(view).length, 0);
  });

  it("requests a frame for an edit, a load and a rebuild of every chunk", () => {
    let frames = 0;
    const view = makeCubeView({ requestFrame: () => frames++ });
    const actions: Record<string, () => void> = {
      edit: () => placeCube(view, "Ground", { x: 1, y: 0, z: 0 }),
      load: () => view.document.load(view.document.save()),
      rebuild: () => view.markAllChunksDirty("test")
    };
    for (const [name, action] of Object.entries(actions)) {
      frames = 0;
      action();
      assert.ok(frames > 0, name);
    }
    assert.equal(frames, 1);
  });

  it("stops following the document once disposed, leaving its declarations", () => {
    const view = makeCubeView();
    const { document } = view;
    view.dispose();
    document.removeBlock(CUBE_ID);
    assert.equal([...document.world.chunks()].some(({ chunk }) => chunk.dirty), false);
    assert.ok(document.blocksets.has("atlas"));
  });
});

describe("VoxelView - loading a world", () => {
  it("rebuilds from scratch with the atlases of the loaded blocksets", () => {
    const warnings: string[] = [];
    const view = makeCubeView({ logger: makeLogger(warnings) });
    const data = view.document.save();
    const loaded = view.atlases.get("atlas")?.texture;
    view.load({
      ...data,
      layers: [],
      blocksets: [...data.blocksets, { id: "later", src: "later", tileSize: 32 }]
    });
    assert.deepEqual(chunkMeshes(view), []);
    assert.deepEqual(view.document.blocksets.definitions().map(({ id }) => id), ["atlas", "later"]);
    assert.equal(view.atlases.get("atlas")?.texture, loaded);
    assert.equal(view.atlases.get("later"), undefined);
    assert.ok(warnings.some((message) => message.includes("'later' is not loaded")));
    view.load({ ...data, blocksets: [] });
    assert.equal(view.atlases.get("atlas"), undefined);
  });

  it("registers staged textures before meshing, keeping the atlases it holds", () => {
    const view = makeView();
    const loaded = view.atlases.get("atlas")?.texture;
    const sources = ["atlas", "stone"].map((id) => {
      return { def: makeAtlasDef({ id }), texture: mockTexture() };
    });
    view.load(view.document.save(), { blocksets: sources });
    assert.equal(view.atlases.get("atlas")?.texture, loaded);
    const other = createView({ blocks: [makeBlockDef(CUBE_ID, "cube")] });
    other.load(saveStoneWorld(), { blocksets: sources });
    assert.equal(other.atlases.get("stone")?.texture, sources[1].texture);
    assert.equal(chunkMeshes(other).length, 1);
  });
});

describe("VoxelView - blocksets", () => {
  it("registers the atlases passed at construction", () => {
    const def = makeAtlasDef({ id: "stone" });
    const texture = mockTexture();
    const view = createView({ blocksets: [{ def, texture }, { def, texture: mockTexture() }] });
    assert.equal(view.atlases.get("stone")?.texture, texture);
  });

  it("declares a loaded blockset without a command, keeping its slot when reloaded", () => {
    const commands: string[] = [];
    const view = makeView({ onCommand: ({ action }) => commands.push(action) });
    const slot = view.document.blocksets.get("atlas")?.slot;
    commands.length = 0;
    view.loadBlockset({ id: "atlas", src: "/atlas.png", tileSize: 32 }, mockTexture());
    const declared = view.document.blocksets.get("atlas");
    assert.deepEqual([declared?.slot, declared?.tileSize], [slot, 32]);
    assert.equal(view.atlases.requireLoadedAtlas("atlas").def.tileSize, 32);
    assert.deepEqual(commands, []);
  });

  it("redraws a removed blockset with the missing texture before listeners hear of it", () => {
    const view = makeCubeView();
    const seen: boolean[] = [];
    view.document.on("command", () => {
      seen.push(view.atlases.get("atlas") !== undefined);
    });
    assert.equal(view.document.removeBlockset("atlas"), true);
    assert.deepEqual(seen, [false]);
    view.flush();
    const [mesh, ...others] = chunkMeshes(view);
    assert.deepEqual(others, []);
    assert.ok(mesh.name.includes(MISSING_BLOCKSET_ID));
    assert.equal(countFaces(mesh), 6);
  });

  it("culls against a block of a removed blockset, not of one without texture yet", () => {
    for (const [removed, faces] of [[true, [5, 5]], [false, [6]]] as const) {
      const view = makeCubeView();
      view.document.addBlockset({ id: "other", src: "other", tileSize: 16 });
      view.document.defineBlock(makeBlockDef(kOtherId, "cube", {
        defaultTexture: { col: 0, row: 0, blocksetId: "other" }
      }));
      placeCube(view, "Ground", { x: 1, y: 0, z: 0 }, kOtherId);
      if (removed) {
        view.document.removeBlockset("other");
      }
      view.flush();
      assert.deepEqual(chunkMeshes(view).map(countFaces), faces, `removed: ${removed}`);
    }
  });
});
