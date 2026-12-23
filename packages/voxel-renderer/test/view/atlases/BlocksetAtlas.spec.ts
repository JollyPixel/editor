// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  resolveBlocksetDefinition,
  BlocksetAtlas
} from "../../../src/view/atlases/index.ts";
import type { AtlasTexture } from "../../../src/document/blocksets/index.ts";
import { mockTexture, readableTexture } from "../../helpers/mockTexture.ts";

// CONSTANTS
const kDefinition = {
  id: "default",
  src: "blockset.png",
  tileSize: 32
};

describe("BlocksetAtlas", () => {
  it("derives whole tiles from the atlas dimensions unless they are given", () => {
    const partial = resolveBlocksetDefinition(kDefinition, { width: 100, height: 33 });
    assert.deepEqual(partial, { ...kDefinition, cols: 3, rows: 1 });
    const explicit = { ...kDefinition, cols: 1, rows: 9 };
    assert.deepEqual(new BlocksetAtlas(explicit, mockTexture(128, 64)).def, explicit);
  });

  it("samples its textures as unfiltered pixels, normals as linear data", () => {
    const [texture, normal] = [mockTexture(), mockTexture()];
    const atlas = new BlocksetAtlas(kDefinition, texture, normal);
    assert.equal(atlas.texture, texture);
    assert.equal(atlas.normal, normal);
    for (const { magFilter, minFilter, generateMipmaps } of [texture, normal]) {
      assert.deepEqual([magFilter, minFilter], [THREE.NearestFilter, THREE.NearestFilter]);
      assert.equal(generateMipmaps, false);
    }
    assert.equal(texture.colorSpace, THREE.SRGBColorSpace);
    assert.equal(normal.colorSpace, THREE.NoColorSpace);
  });

  it("replaces an image and flags it for re-upload", () => {
    const [texture, normal] = [readableTexture(), readableTexture()];
    const atlas = new BlocksetAtlas<AtlasTexture>(kDefinition, texture, normal);
    const versions = [texture.version, normal.version];
    const image = { width: 64, height: 64 } as unknown as HTMLCanvasElement;
    atlas.updateImage(image);
    assert.equal(texture.image, image);
    assert.ok(texture.version > versions[0]);
    assert.equal(normal.version, versions[1]);
    atlas.updateNormal(image);
    assert.equal(normal.image, image);
    assert.ok(normal.version > versions[1]);
  });

  it("refuses a normal image without a normal texture", () => {
    const atlas = new BlocksetAtlas(kDefinition, mockTexture());
    assert.equal(atlas.normal, null);
    assert.throws(
      () => atlas.updateNormal({ width: 64, height: 64 }),
      /blockset "default" has no normal texture/
    );
  });

  it("maps a tile, or part of one, onto texel centers from its top-left corner", () => {
    const atlas = new BlocksetAtlas({ ...kDefinition, tileSize: 16 }, mockTexture(64, 64));
    const span = { u: 1, v: Math.SQRT2 };
    const cases: [
      args: Parameters<typeof atlas.computeTileUvRegion>,
      texels: [offsetU: number, offsetV: number, scaleU: number, scaleV: number]
    ][] = [
      [[0, 0], [0.5, 48.5, 15, 15]],
      [[1, 0, 8], [16.5, 56.5, 7, 7]],
      [[1.5, 0.5, 16], [24.5, 40.5, 15, 15]],
      [[0, 0, 16, span], [0.5, 41.5, 15, 22]],
      [[0, 0, 16, span, 1], [0.5, 48.5, 22, 15]]
    ];
    for (const [args, texels] of cases) {
      const { offsetU, offsetV, scaleU, scaleV } = atlas.computeTileUvRegion(...args);
      for (const [index, value] of [offsetU, offsetV, scaleU, scaleV].entries()) {
        assert.ok(
          Math.abs(value - (texels[index] / 64)) < 1e-10,
          `${JSON.stringify(args)} ${index}`
        );
      }
    }
  });
});
