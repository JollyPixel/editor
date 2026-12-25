// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BLOCK_PIECE_EMPTY_GROUP,
  type AtlasImage,
  type BlockDefinition
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  BlockPreviewMeshes,
  type BlockPreviewEntry
} from "../../../../src/features/blocks/rendering/BlockPreviewMeshes.ts";
import { BlockRenderSources } from "../../../../src/features/blocks/rendering/BlockRenderSources.ts";
import {
  AtlasFixture,
  atlasTile,
  createBlock
} from "../../../helpers/blockSources.ts";

function atlasTexture(): THREE.Texture<AtlasImage> {
  return new THREE.Texture<AtlasImage>(document.createElement("canvas"));
}

describe("BlockRenderSources.watchChanges", () => {
  it("reports every change since the last poll, once", () => {
    const { atlases, materialGroups, sources } = new AtlasFixture();
    const changes = sources.watchChanges();
    assert.deepEqual(changes.poll(), new Set());

    const texture = atlasTexture();
    texture.needsUpdate = true;
    atlases.registerTexture("atlas", texture);
    materialGroups.define({
      id: "gold",
      metalness: 1
    });
    assert.deepEqual(changes.poll(), new Set(["atlases", "materialGroups", "textures"]));
    assert.deepEqual(changes.poll(), new Set());

    materialGroups.define({
      id: "gold",
      metalness: 0.5
    });
    assert.deepEqual(changes.poll(), new Set(["materialGroups"]));

    texture.needsUpdate = true;
    assert.deepEqual(changes.poll(), new Set(["textures"]));
    assert.deepEqual(changes.poll(), new Set());

    atlases.blocksets.remove("atlas");
    assert.ok(changes.poll().has("textures"));
  });

  it("watches the atlases alone when there are no material groups", () => {
    const { atlases, sources, texture } = new AtlasFixture();
    const changes = new BlockRenderSources({
      shapes: sources.shapes,
      atlases
    }).watchChanges();

    texture.needsUpdate = true;
    assert.deepEqual(changes.poll(), new Set(["textures"]));
  });
});

describe("BlockRenderSources.createPieces", () => {
  const pieces = new AtlasFixture().sources.createPieces();

  it("lists the slots without a texture or mapped to a blank tile", () => {
    const cases: [Partial<BlockDefinition>, string[]][] = [
      [{}, ["right", "left", "top", "bottom", "front", "back"]],
      [{ defaultTexture: atlasTile(0) }, []],
      [
        {
          defaultTexture: atlasTile(0),
          faceTextures: { top: atlasTile(1), bottom: atlasTile(1) }
        },
        ["top", "bottom"]
      ],
      [{ shapeId: "unknown" as BlockDefinition["shapeId"] }, []]
    ];

    for (const [patch, slots] of cases) {
      assert.deepEqual(pieces.findEmptySlots(createBlock(patch)), slots, JSON.stringify(patch));
    }
  });

  it("draws a blank slot in the empty group", () => {
    const geometry = pieces.buildGeometry(createBlock({
      defaultTexture: atlasTile(0),
      faceTextures: { top: atlasTile(1) }
    }));

    assert.equal(geometry?.groups[2].materialIndex, BLOCK_PIECE_EMPTY_GROUP);
  });
});

describe("BlockPreviewMeshes", () => {
  function watchDisposal(
    entry: BlockPreviewEntry
  ): () => boolean {
    let disposed = false;
    entry.mesh.geometry.addEventListener("dispose", () => {
      disposed = true;
    });

    return () => disposed;
  }

  it("rebuilds an entry only once its block changes, disposing the old mesh", () => {
    const meshes = new BlockPreviewMeshes(new AtlasFixture().sources);
    const block = createBlock({});
    const before = meshes.entry(block);
    const disposed = watchDisposal(before);
    assert.equal(meshes.entry(block), before);

    assert.notEqual(meshes.entry(createBlock({ name: "Renamed" })), before);
    assert.equal(disposed(), true);
    assert.equal([...meshes.entries()].length, 1);
  });

  it("keeps exactly the synced blocks", () => {
    const meshes = new BlockPreviewMeshes(new AtlasFixture().sources);
    const blocks = [createBlock({ id: 1 }), createBlock({ id: 2 })];
    meshes.sync(blocks);
    const disposed = watchDisposal(meshes.entry(blocks[0]));

    meshes.sync([blocks[1]]);

    assert.deepEqual(Array.from(meshes.entries(), ({ block }) => block.id), [2]);
    assert.equal(disposed(), true);
  });

  it("rebuilds every entry once the atlases change", () => {
    const { atlases, sources } = new AtlasFixture();
    const meshes = new BlockPreviewMeshes(sources);
    const block = createBlock({});
    const before = meshes.entry(block);
    assert.equal(meshes.refresh(), false);

    atlases.registerTexture("atlas", atlasTexture());

    assert.equal(meshes.refresh(), true);
    assert.notEqual(meshes.entry(block), before);
  });
});
