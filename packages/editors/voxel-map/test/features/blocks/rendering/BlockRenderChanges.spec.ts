// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockShapeRegistry,
  BlocksetAtlases,
  BlocksetList,
  MaterialGroupList,
  type AtlasImage
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { BlockRenderSources } from "../../../../src/features/blocks/rendering/BlockRenderSources.ts";

function sourcesWithGroups() {
  const atlases = new BlocksetAtlases({
    blocksets: new BlocksetList([
      {
        id: "atlas",
        src: "atlas.png",
        tileSize: 2
      }
    ])
  });
  const materialGroups = new MaterialGroupList();

  return {
    atlases,
    materialGroups,
    sources: new BlockRenderSources({
      shapes: BlockShapeRegistry.createDefault(),
      atlases,
      materialGroups
    })
  };
}

describe("BlockRenderSources.watchChanges", () => {
  it("reports every change since the last poll, once", () => {
    const { atlases, materialGroups, sources } = sourcesWithGroups();
    const changes = sources.watchChanges();
    assert.deepEqual(changes.poll(), new Set());

    atlases.registerTexture(
      "atlas",
      new THREE.Texture<AtlasImage>(document.createElement("canvas"))
    );
    materialGroups.define({
      id: "gold",
      metalness: 1
    });
    assert.deepEqual(
      changes.poll(),
      new Set(["atlases", "materialGroups", "textures"])
    );
    assert.deepEqual(changes.poll(), new Set());

    materialGroups.define({
      id: "gold",
      metalness: 0.5
    });
    assert.deepEqual(changes.poll(), new Set(["materialGroups"]));
    assert.deepEqual(changes.poll(), new Set());
  });

  it("reports an atlas texture whose pixels changed", () => {
    const { atlases, sources } = sourcesWithGroups();
    const texture = new THREE.Texture<AtlasImage>(document.createElement("canvas"));
    atlases.registerTexture("atlas", texture);
    const changes = sources.watchChanges();

    texture.needsUpdate = true;

    assert.deepEqual(changes.poll(), new Set(["textures"]));
    assert.deepEqual(changes.poll(), new Set());
  });
});
