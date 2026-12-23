// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  AssetKind,
  AssetRecord
} from "../src/index.ts";

// CONSTANTS
const kWorld = {
  id: "world",
  kind: "voxelmap",
  path: "maps/world.voxelmap"
};

describe("AssetRecord", () => {
  test("round-trips its data, with a revision only when it is set", () => {
    const revised = { ...kWorld, revision: "sha256:abc" };

    assert.deepEqual(AssetRecord.parse(revised).toJSON(), revised);
    assert.deepEqual(
      AssetRecord.parse({ ...kWorld, revision: undefined }).toJSON(),
      kWorld
    );
  });

  test("hasKind accepts a kind or its name", () => {
    const record = new AssetRecord(kWorld);

    assert.ok(record.hasKind("voxelmap"));
    assert.ok(record.hasKind(new AssetKind("voxelmap")));
    assert.ok(!record.hasKind("texture"));
  });

  test("rejects malformed persisted records with a $ZodError", () => {
    const cases: unknown[] = [
      null,
      [],
      { kind: "voxelmap", path: "a" },
      { id: "world", kind: 1, path: "a" },
      { id: "world", kind: "voxelmap" },
      { ...kWorld, revision: 1 }
    ];

    for (const input of cases) {
      assert.throws(
        () => AssetRecord.parse(input),
        { name: "$ZodError" },
        JSON.stringify(input)
      );
    }
  });

  test("rejects a blank revision", () => {
    for (const revision of ["", " "]) {
      assert.throws(() => AssetRecord.parse({ ...kWorld, revision }), {
        name: "TypeError",
        message: /revision must not be empty/
      });
    }
  });
});
