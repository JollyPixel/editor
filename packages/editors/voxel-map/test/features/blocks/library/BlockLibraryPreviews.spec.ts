// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type * as THREE from "three";
import { Emitter } from "@openally/emitt";
import type { ResolvedBlockDefinition } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { BlockLibraryPreviews } from "../../../../src/features/blocks/library/BlockLibraryPreviews.ts";
import type { ThumbnailStore } from "../../../../src/features/blocks/library/thumbnails/BlockThumbnails.ts";
import type { EditorMapEvents } from "../../../../src/map/EditorMap.ts";
import {
  createBlock,
  texturedSources
} from "../../../helpers/blockSources.ts";

class FakeEditorMap extends Emitter<EditorMapEvents> {
  ready = false;
  blocks: ResolvedBlockDefinition[] = [];
}

class FakeStore implements ThumbnailStore {
  readonly reads: string[][] = [];

  async read(
    keys: readonly string[]
  ): Promise<Map<string, Blob>> {
    this.reads.push([...keys]);

    return new Map();
  }

  async write(): Promise<void> {
    return void 0;
  }
}

function setup() {
  const editorMap = new FakeEditorMap();
  const prepared: THREE.Mesh[][] = [];
  const store = new FakeStore();
  function open(): BlockLibraryPreviews {
    return new BlockLibraryPreviews({
      sources: texturedSources(),
      editorMap,
      stage: {
        prepare: (meshes) => {
          prepared.push([...meshes]);

          return false;
        }
      },
      store
    });
  }

  return {
    editorMap,
    prepared,
    store,
    open
  };
}

async function until(
  condition: () => boolean
): Promise<void> {
  while (!condition()) {
    await setImmediate();
  }
}

function ids(
  previews: BlockLibraryPreviews
): number[] {
  return Array.from(previews.meshes.entries(), (entry) => entry.block.id);
}

describe("BlockLibraryPreviews", () => {
  it("builds, compiles and preloads the previews of a loaded map at once", async() => {
    const { editorMap, prepared, store, open } = setup();
    editorMap.ready = true;
    editorMap.blocks = [createBlock({ id: 1 }), createBlock({ id: 2 })];

    const previews = open();

    assert.deepEqual(ids(previews), [1, 2]);
    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].length, 2);
    await until(() => store.reads.flat().length === 2);
  });

  it("waits for the block registry of a map still loading", () => {
    const { editorMap, prepared, open } = setup();
    const previews = open();
    assert.deepEqual(prepared, []);

    editorMap.blocks = [createBlock({ id: 1 })];
    editorMap.emit("blockRegistryChanged", "reset");

    assert.deepEqual(ids(previews), [1]);
    assert.equal(prepared.length, 1);
  });

  it("follows the registry, dropping the previews of removed blocks", () => {
    const { editorMap, open } = setup();
    editorMap.ready = true;
    editorMap.blocks = [createBlock({ id: 1 }), createBlock({ id: 2 })];
    const previews = open();

    editorMap.blocks = [editorMap.blocks[1]];
    editorMap.emit("blockRegistryChanged", "removed");

    assert.deepEqual(ids(previews), [2]);
  });

  it("stops following the map once disposed", () => {
    const { editorMap, prepared, open } = setup();
    const previews = open();

    previews.dispose();
    editorMap.blocks = [createBlock({ id: 1 })];
    editorMap.emit("blockRegistryChanged", "reset");

    assert.deepEqual(prepared, []);
    assert.deepEqual(ids(previews), []);
  });
});
