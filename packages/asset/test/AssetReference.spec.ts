// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  AssetReference,
  AssetType
} from "../src/index.ts";

// CONSTANTS
const kModelAsset = new AssetType("model");

describe("AssetReference", () => {
  test("round-trips its persistent representation", () => {
    const data = { id: "hero", kind: "model" };
    const reference = AssetReference.parse(data, kModelAsset);

    assert.ok(reference.equals(new AssetReference("hero", kModelAsset)));
    assert.deepEqual(reference.toJSON(), data);
  });

  test("equals compares id and type token", () => {
    const reference = new AssetReference("hero", kModelAsset);

    for (const other of [
      new AssetReference("villain", kModelAsset),
      new AssetReference("hero", new AssetType("audio")),
      new AssetReference("hero", new AssetType("model"))
    ]) {
      assert.ok(!reference.equals(other), JSON.stringify(other));
    }
  });

  test("rejects malformed data and another kind", () => {
    const cases: Array<[input: unknown, name: string]> = [
      [null, "$ZodError"],
      [[], "$ZodError"],
      [{ kind: "model" }, "$ZodError"],
      [{ id: "hero" }, "$ZodError"],
      [{ id: "hero", kind: "audio" }, "AssetKindMismatchError"]
    ];

    for (const [input, name] of cases) {
      assert.throws(
        () => AssetReference.parse(input, kModelAsset),
        { name },
        JSON.stringify(input)
      );
    }
  });
});
