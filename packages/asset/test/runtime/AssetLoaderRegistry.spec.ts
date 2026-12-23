// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  AssetLoaderRegistry,
  AssetType,
  type AssetLoader
} from "../../src/index.ts";

// CONSTANTS
const kTextAsset = new AssetType<string>("text");
const kTextLoader: AssetLoader<string> = {
  load: async() => "loaded"
};

describe("AssetLoaderRegistry", () => {
  test("has no loader for an unregistered kind", () => {
    const registry = new AssetLoaderRegistry();

    assert.equal(registry.size, 0);
    assert.equal(registry.has(kTextAsset), false);
    assert.equal(registry.find(kTextAsset), undefined);
    assert.throws(
      () => registry.get(kTextAsset),
      { name: "AssetLoaderNotFoundError", kind: kTextAsset.kind }
    );
  });

  test("binds a kind to one loader and one type token", () => {
    const registry = new AssetLoaderRegistry().register(kTextAsset, kTextLoader);
    const otherToken = new AssetType<string>("text");
    const mismatch = { name: "AssetTypeMismatchError", kind: otherToken.kind };

    assert.equal(registry.size, 1);
    assert.equal(registry.has(kTextAsset), true);
    assert.equal(registry.get(kTextAsset), kTextLoader);

    assert.equal(registry.has(otherToken), false);
    assert.throws(() => registry.find(otherToken), mismatch);
    assert.throws(() => registry.get(otherToken), mismatch);
    assert.throws(
      () => registry.register(otherToken, kTextLoader),
      { name: "AssetLoaderAlreadyExistsError", kind: otherToken.kind }
    );
  });
});
