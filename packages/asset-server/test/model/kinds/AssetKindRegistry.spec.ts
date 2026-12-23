// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AssetKindRegistry,
  BINARY_KIND,
  binaryAssetKind,
  MAX_KIND_CONTENT_BYTES,
  type AssetKindHandler,
  type BinaryAssetState
} from "#src/index.ts";

function handler(
  kind: string,
  extensions: readonly string[],
  options: Partial<AssetKindHandler<BinaryAssetState>> = {}
): AssetKindHandler<BinaryAssetState> {
  return {
    ...binaryAssetKind,
    kind,
    extensions: Object.fromEntries(
      extensions.map((extension) => [extension, `application/${kind}`])
    ),
    ...options
  };
}

describe("AssetKindRegistry — resolution", () => {
  test("the longest claimed extension wins, then the first registration", () => {
    const registry = new AssetKindRegistry([
      handler("text", [".json"]),
      handler("voxelmap", [".voxelmap.json"]),
      handler("pixelart", [".png"], { match: ["textures/**"] }),
      handler("image", [".png"])
    ]);
    const kinds = {
      "maps/world.voxelmap.json": "voxelmap",
      "maps/world.json": "text",
      "textures/a.png": "pixelart",
      "textures/.hidden.png": "pixelart",
      "textures/a.txt": BINARY_KIND,
      "sprites/a.png": "image",
      "a/b.wav": BINARY_KIND
    };

    for (const [path, kind] of Object.entries(kinds)) {
      assert.strictEqual(registry.resolve(path).kind, kind, path);
    }
  });

  test("get, has and kinds see the registered handlers and the fallback", () => {
    const pixelart = handler("pixelart", [".png"]);
    const registry = new AssetKindRegistry([pixelart]);

    assert.strictEqual(registry.get("pixelart"), pixelart);
    assert.strictEqual(registry.get(BINARY_KIND), binaryAssetKind);
    assert.strictEqual(registry.has(BINARY_KIND), true);
    assert.strictEqual(registry.has("voxelmap"), false);
    assert.deepEqual([...registry.kinds()], ["pixelart"]);
    assert.throws(
      () => registry.get("voxelmap"),
      { name: "UnknownAssetKindError", kind: "voxelmap" }
    );
  });

  test("replace swaps the handler of a registered kind only", () => {
    const registry = new AssetKindRegistry([handler("voxelmap", [".map"])]);
    const replacement = handler("voxelmap", [".map"]);

    registry.replace(replacement);

    assert.strictEqual(registry.resolve("a.map"), replacement);
    assert.throws(
      () => registry.replace(handler("pixelart", [".png"])),
      { name: "UnknownAssetKindError", kind: "pixelart" }
    );
  });

  test("contentTypes collects every extension, the last registration winning", () => {
    const registry = new AssetKindRegistry();
    assert.deepEqual(registry.contentTypes(), {});

    registry
      .register(handler("first", [".png", ".voxelmap.json"]))
      .register(handler("second", [".png"]));

    assert.deepEqual(registry.contentTypes(), {
      ".png": "application/second",
      ".voxelmap.json": "application/first"
    });
  });
});

describe("AssetKindRegistry — registration guards", () => {
  const conversion = {
    png: () => Promise.reject(new Error("unused"))
  };
  const refused = [
    { kind: handler("taken", [".png"]), message: /already registered/ },
    { kind: handler(BINARY_KIND, [".bin"]), message: /cannot be replaced/ },
    { kind: handler("empty", []), message: /declares no extensions/ },
    { kind: handler("bad", ["png"]), message: /invalid extension "png"/ },
    { kind: handler("bad", ["."]), message: /invalid extension "\."/ },
    {
      kind: handler("bad", [".bad"], { conversions: conversion }),
      message: /invalid extension "png"/
    },
    {
      kind: handler("model", [".glb"], { maxContentBytes: MAX_KIND_CONTENT_BYTES + 1 }),
      message: `Asset kind "model" accepts ${MAX_KIND_CONTENT_BYTES + 1} bytes of content, ` +
        `more than the ${MAX_KIND_CONTENT_BYTES} bytes limit.`
    }
  ];
  for (const { kind, message } of refused) {
    test(`rejects a registration: ${message}`, () => {
      const registry = new AssetKindRegistry([handler("taken", [".taken"])]);

      assert.throws(() => registry.register(kind), { name: "TypeError", message });
    });
  }

  test("accepts a kind at the content limit", () => {
    const registry = new AssetKindRegistry([
      handler("model", [".glb"], { maxContentBytes: MAX_KIND_CONTENT_BYTES })
    ]);

    assert.strictEqual(registry.has("model"), true);
  });
});
