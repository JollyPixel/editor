// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import { AssetRoom } from "../src/index.ts";

describe("AssetRoom", () => {
  test("round-trips its name, split at the first separators", () => {
    const cases: Array<[name: string, ...ConstructorParameters<typeof AssetRoom>]> = [
      ["pixelart:a1", "pixelart", "a1", null],
      ["pixelart:a@1", "pixelart", "a@1", null],
      ["pixelart:a:1", "pixelart", "a:1", null],
      ["pixelart@restore/3:a@1", "pixelart", "a@1", "restore/3"]
    ];

    for (const [name, kind, assetId, tag] of cases) {
      const room = AssetRoom.parse(name);

      assert.deepEqual(room, new AssetRoom(kind, assetId, tag), name);
      assert.equal(`${room}`, name);
      assert.equal(JSON.stringify({ room }), JSON.stringify({ room: name }));
    }
  });

  test("parses a missing separator or an empty part as null", () => {
    for (const name of [
      "pixelart",
      ":a1",
      " :a1",
      "pixelart:",
      "pixelart: ",
      "pixelart@:a1"
    ]) {
      assert.equal(AssetRoom.parse(name), null, name);
    }
  });

  test("rejects a tag with a colon", () => {
    assert.throws(() => new AssetRoom("pixelart", "a1", "v:1"), TypeError);
  });

  test("equals compares kind, asset id and tag", () => {
    const room = new AssetRoom("pixelart", "a1");

    assert.ok(room.equals(new AssetRoom("pixelart", "a1")));
    for (const other of [
      new AssetRoom("voxelmap", "a1"),
      new AssetRoom("pixelart", "a2"),
      new AssetRoom("pixelart", "a1", "v1")
    ]) {
      assert.ok(!room.equals(other), `${other}`);
    }
  });
});
