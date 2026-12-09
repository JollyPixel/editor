// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import type { AtlasImage } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  BlockPreviewMeshes,
  type BlockPreviewEntry
} from "../../../../src/features/blocks/rendering/BlockPreviewMeshes.ts";
import {
  createBlock,
  texturedSources
} from "../../../helpers/blockSources.ts";

function watchDisposal(
  entry: BlockPreviewEntry
): () => boolean {
  let disposed = false;
  entry.mesh.geometry.addEventListener("dispose", () => {
    disposed = true;
  });

  return () => disposed;
}

function ids(
  meshes: BlockPreviewMeshes
): number[] {
  return Array.from(meshes.entries(), (entry) => entry.block.id);
}

describe("BlockPreviewMeshes", () => {
  it("keeps an entry while its block is unchanged", () => {
    const meshes = new BlockPreviewMeshes(texturedSources());
    const block = createBlock({ id: 1 });

    assert.equal(meshes.entry(block), meshes.entry(block));
  });

  it("rebuilds an entry once its block changes, disposing the old mesh", () => {
    const meshes = new BlockPreviewMeshes(texturedSources());
    const before = meshes.entry(createBlock({ id: 1 }));
    const disposed = watchDisposal(before);

    const after = meshes.entry(createBlock({ id: 1, name: "Renamed" }));

    assert.notEqual(after, before);
    assert.equal(disposed(), true);
    assert.deepEqual(ids(meshes), [1]);
  });

  it("keeps exactly the synced blocks", () => {
    const meshes = new BlockPreviewMeshes(texturedSources());
    meshes.sync([createBlock({ id: 1 }), createBlock({ id: 2 })]);
    const [first] = meshes.entries();
    const disposed = watchDisposal(first);

    meshes.sync([createBlock({ id: 2 })]);

    assert.deepEqual(ids(meshes), [2]);
    assert.equal(disposed(), true);
  });

  it("rebuilds every entry once the atlases change", () => {
    const sources = texturedSources();
    const meshes = new BlockPreviewMeshes(sources);
    const block = createBlock({ id: 1 });
    const before = meshes.entry(block);
    assert.equal(meshes.refresh(), false);

    sources.atlases.registerTexture(
      "atlas",
      new THREE.Texture<AtlasImage>(document.createElement("canvas"))
    );

    assert.equal(meshes.refresh(), true);
    assert.notEqual(meshes.entry(block), before);
  });
});
