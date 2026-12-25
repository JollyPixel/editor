// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { CatalogCreateOptions } from "@jolly-pixel/asset-server/client";
import {
  createPixelArtFile,
  encodePixelArtFile
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  createPixelArtAsset,
  PIXEL_ART_KIND
} from "#src/network/client.ts";

test("createPixelArtAsset creates an encoded file, suffixing its path on conflict", async() => {
  const calls: [string, Uint8Array, CatalogCreateOptions | undefined][] = [];
  const catalog = {
    async create(
      ...args: [string, Uint8Array, CatalogCreateOptions?]
    ) {
      calls.push([args[0], args[1], args[2]]);

      return "asset-2";
    }
  };
  const file = createPixelArtFile({ x: 2, y: 3 });

  assert.equal(await createPixelArtAsset(catalog, "art.pixelart", file), "asset-2");
  assert.deepEqual(calls, [
    ["art.pixelart", encodePixelArtFile(file), { kind: PIXEL_ART_KIND, onConflict: "suffix" }]
  ]);
});
