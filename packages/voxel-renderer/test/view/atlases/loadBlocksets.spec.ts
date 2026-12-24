// Import Node.js Dependencies
import { it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { loadBlocksets } from "../../../src/view/atlases/index.ts";
import type { BlocksetDefinition } from "../../../src/document/blocksets/index.ts";
import { mockTexture } from "../../helpers/mockTexture.ts";

// CONSTANTS
const kTerrain: BlocksetDefinition = { id: "terrain", src: "/assets/terrain.png", tileSize: 16 };
const kDecor: BlocksetDefinition = { id: "decor", src: "/assets/decor.png", tileSize: 16 };
const kAssetBacked: BlocksetDefinition = {
  id: "asset",
  asset: { id: "a1", kind: "pixelart" },
  tileSize: 16
};

it("loadBlocksets fetches each sourced blockset once, all at the same time", async() => {
  const urls: string[] = [];
  const textures = [mockTexture(), mockTexture()];
  const { promise, resolve } = Promise.withResolvers<void>();
  const pending = loadBlocksets([kTerrain, kAssetBacked, kDecor, kTerrain], {
    loader: {
      async loadAsync(url) {
        const texture = textures[urls.push(url) - 1];
        await promise;

        return texture;
      }
    }
  });
  await Promise.resolve();
  assert.deepEqual(urls, [kTerrain.src, kDecor.src]);
  resolve();
  const sources = await pending;
  assert.deepEqual(sources.map(({ def }) => def), [kTerrain, kDecor]);
  assert.deepEqual(sources.map(({ texture }) => textures.indexOf(texture as typeof textures[0])), [0, 1]);
  assert.deepEqual(await loadBlocksets([]), []);
});
