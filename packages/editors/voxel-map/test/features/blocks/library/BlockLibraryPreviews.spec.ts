// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import type { ResolvedBlockDefinition } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { BlockLibraryPreviews } from "../../../../src/features/blocks/library/BlockLibraryPreviews.ts";
import type { EditorMapEvents } from "../../../../src/map/EditorMap.ts";
import {
  AtlasFixture,
  createBlock
} from "../../../helpers/blockSources.ts";
import {
  FakeStore,
  until
} from "../../../helpers/thumbnails.ts";

// CONSTANTS
const kBlocks = [createBlock({ id: 1 }), createBlock({ id: 2 })];

class FakeEditorMap extends Emitter<EditorMapEvents> {
  ready: boolean;
  blocks: ResolvedBlockDefinition[] = kBlocks;

  constructor(
    ready: boolean
  ) {
    super();
    this.ready = ready;
  }
}

function setup(
  ready: boolean
) {
  const editorMap = new FakeEditorMap(ready);
  const prepared: number[] = [];
  const store = new FakeStore();
  const previews = new BlockLibraryPreviews({
    sources: new AtlasFixture().sources,
    editorMap,
    stage: {
      prepare: (meshes) => {
        prepared.push([...meshes].length);

        return false;
      }
    },
    store
  });

  return {
    editorMap,
    prepared,
    store,
    previews,
    ids: () => Array.from(previews.meshes.entries(), ({ block }) => block.id)
  };
}

describe("BlockLibraryPreviews", () => {
  it("builds, compiles and preloads the previews of a loaded map, then follows it", async() => {
    const { editorMap, prepared, store, ids } = setup(true);

    assert.deepEqual(ids(), [1, 2]);
    assert.deepEqual(prepared, [2]);
    await until(() => store.reads.flat().length === 2);

    editorMap.blocks = [kBlocks[1]];
    editorMap.emit("blockRegistryChanged", "removed");
    assert.deepEqual(ids(), [2]);
  });

  it("waits for the block registry of a map still loading, unless disposed", () => {
    const loading = setup(false);
    const disposed = setup(false);
    assert.deepEqual(loading.prepared, []);
    disposed.previews.dispose();

    for (const { editorMap } of [loading, disposed]) {
      editorMap.emit("blockRegistryChanged", "reset");
    }

    assert.deepEqual([loading.ids(), loading.prepared], [[1, 2], [2]]);
    assert.deepEqual([disposed.ids(), disposed.prepared], [[], []]);
  });
});
