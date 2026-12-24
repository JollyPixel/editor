// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import {
  AssetCatalog,
  UnsupportedAssetManifestError
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  resolveRuntimeAssetCatalog
} from "../../src/startup/resolveRuntimeAssetCatalog.ts";

describe("resolveRuntimeAssetCatalog", () => {
  test("keeps an existing catalog and defaults to an empty one", async() => {
    const catalog = new AssetCatalog();

    assert.equal(await resolveRuntimeAssetCatalog(catalog), catalog);
    assert.equal((await resolveRuntimeAssetCatalog()).size, 0);
  });

  test("fetches and parses a catalog path", async(t) => {
    const { mock } = t.mock.method(globalThis, "fetch", async() => Response.json({
      version: 1,
      assets: [{ id: "hero-model", kind: "model", path: "models/hero.glb" }]
    }));
    const catalog = await resolveRuntimeAssetCatalog("/assets.json");

    assert.deepEqual(mock.calls.map((call) => call.arguments), [["/assets.json"]]);
    assert.equal(catalog.size, 1);
  });

  for (const [title, response, error] of [
    [
      "an unsuccessful response",
      new Response(null, { status: 404, statusText: "Not Found" }),
      { message: 'Asset catalog "https://example.com/assets.json" responded with 404 Not Found.' }
    ],
    ["a status without text", new Response(null, { status: 500 }), /responded with 500\.$/],
    ["invalid JSON", new Response("invalid JSON"), SyntaxError],
    ["an unsupported manifest", Response.json({ version: 2, assets: [] }), UnsupportedAssetManifestError]
  ] as const) {
    test(`rejects ${title}`, async(t) => {
      t.mock.method(globalThis, "fetch", async() => response);

      await assert.rejects(resolveRuntimeAssetCatalog(new URL("https://example.com/assets.json")), error);
    });
  }
});
