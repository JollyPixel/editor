// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { ChunkLightTextures } from "../../../src/view/lighting/ChunkLightTextures.ts";
import { lightChunkKey } from "../../../src/view/lighting/LightGrid.ts";
import {
  GLOW_ID,
  litWorld,
  STONE_ID
} from "../../helpers/lighting/litWorld.ts";

// CONSTANTS
const kOrigin = {
  key: "cell:0,0,0",
  origin: { x: 0, y: 0, z: 0 }
};
const kSpan = 18;

describe("ChunkLightTextures", () => {
  it("stores a lit chunk and a one-cell apron until the light is gone", () => {
    const { field, sources, place, remove } = litWorld();
    const textures = new ChunkLightTextures({ field, sources });
    field.update();
    assert.equal(textures.resolveLightTexture(kOrigin), null);
    place({ x: 0, y: 0, z: 0 }, GLOW_ID);
    place({ x: 3, y: 0, z: 0 }, STONE_ID);
    field.update();
    const texture = textures.rebuild(kOrigin);
    assert.ok(texture instanceof THREE.Data3DTexture);
    const { width, height, depth, data } = texture.image;
    assert.deepEqual([width, height, depth], [kSpan, kSpan, kSpan]);
    const texels = [0, 1, 2, 4].map((x) => {
      const offset = (x + ((1 + kSpan) * kSpan)) * 4;

      return [...data?.subarray(offset, offset + 4) ?? []];
    });
    const lit = [210, 210, 210, 255];
    assert.deepEqual(texels, [lit, [0, 0, 0, 0], lit, [0, 0, 0, 0]]);
    const { version } = texture;
    place({ x: 5, y: 0, z: 0 }, STONE_ID);
    assert.ok(textures.affects(kOrigin, field.update()));
    assert.equal(textures.rebuild(kOrigin), texture);
    assert.ok(texture.version > version);
    remove({ x: 0, y: 0, z: 0 });
    field.update();
    assert.equal(textures.rebuild(kOrigin), null);
    assert.equal(textures.size, 0);
  });

  it("includes the apron when matching changed chunks", () => {
    const textures = new ChunkLightTextures(litWorld());
    for (const [cx, cy, cz, affected] of [
      [-1, 0, 0, true],
      [1, 1, 1, true],
      [2, 0, 0, false]
    ] as const) {
      const changed = new Set([lightChunkKey(cx, cy, cz)]);
      assert.equal(textures.affects(kOrigin, changed), affected, `${cx},${cy},${cz}`);
    }
  });
});
