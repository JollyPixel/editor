// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AssetPathEscapeError,
  FolderSet,
  isStatePath,
  normalizeAssetPath,
  safeAssetPath,
  STATE_DIRECTORY,
  writableAssetPath
} from "#src/index.ts";

describe("asset paths", () => {
  test("keeps a root-relative path and collapses inner segments", () => {
    for (const [input, expected] of [
      ["sprite.png", "sprite.png"],
      ["textures\\tiles\\grass.png", "textures/tiles/grass.png"],
      ["./sprite.png", "sprite.png"],
      ["textures/tiles/../grass.png", "textures/grass.png"],
      ["textures//grass.png", "textures/grass.png"]
    ]) {
      assert.strictEqual(safeAssetPath(input).unwrap(), expected, input);
      assert.strictEqual(normalizeAssetPath(input), expected, input);
    }
  });

  test("reports why a path is refused", () => {
    for (const [reason, inputs] of Object.entries({
      empty: [""],
      invalid: ["sprite\u0000.png", "sprite\n.png"],
      absolute: ["/etc/passwd", "\\\\server\\share\\a.png", "C:/Windows/win.ini"],
      traversal: ["..", "../a.txt", "textures/../../a.txt", "..\\a.txt"],
      directory: [".", "textures/", "./", "textures/.."],
      reserved: [
        "sprite.png:stream",
        "sprite.",
        "sprite ",
        "CON",
        "textures/nul.png",
        "aux/sprite.png",
        "JOLLYP~1/state.json",
        "textures/sprite~1.png"
      ]
    })) {
      for (const input of inputs) {
        const result = safeAssetPath(input);

        assert.strictEqual(result.ok, false, input);
        assert.strictEqual(result.val, reason, input);
        assert.throws(
          () => normalizeAssetPath(input),
          { name: "AssetPathEscapeError", path: input, reason }
        );
      }
    }
  });

  test("isStatePath matches the state directory whatever the case", () => {
    for (const [input, expected] of [
      [STATE_DIRECTORY, true],
      [`${STATE_DIRECTORY}/state.json`, true],
      [".JollyPixel/events.db", true],
      ["jollypixel/state.json", false],
      [".jollypixel-backup/state.json", false],
      ["textures/.jollypixel/a.png", false]
    ] as const) {
      assert.strictEqual(isStatePath(input), expected, input);
    }
  });

  test("writableAssetPath refuses an unsafe, state or ignored path", () => {
    const source = {
      isIgnored: (path: string) => path.startsWith(".git/")
    };

    assert.strictEqual(
      writableAssetPath(source, "textures\\grass.png").unwrap(),
      "textures/grass.png"
    );
    for (const [input, reason] of [
      ["../secret.txt", "traversal"],
      [".JOLLYPIXEL/state.json", "reserved"],
      ["./.git/hooks/pre-commit", "reserved"],
      [".git\\config", "reserved"]
    ]) {
      const { val } = writableAssetPath(source, input);

      assert.ok(val instanceof AssetPathEscapeError, input);
      assert.strictEqual(val.path, input);
      assert.strictEqual(val.reason, reason, input);
    }
  });
});

describe("FolderSet", () => {
  test("holds each folder with its parents, whatever the order", () => {
    const folders = new FolderSet(["maps/world"])
      .add("maps")
      .addParents("tiles/a.json");

    assert.deepEqual(folders.toJSON(), ["maps", "maps/world", "tiles"]);
    assert.strictEqual(
      folders.equals(new FolderSet(["tiles", "maps/world"])),
      true
    );
    assert.strictEqual(folders.equals(new FolderSet(["maps/world"])), false);
    assert.strictEqual(
      folders.equals(new FolderSet(["maps/world", "other"])),
      false
    );
  });

  test("prune removes and returns the subtree folders holding no file", () => {
    const folders = new FolderSet([
      "maps/draft/deep",
      "maps/world",
      "mapsuffix"
    ]);

    assert.deepEqual(
      folders.subtree("maps"),
      ["maps", "maps/draft", "maps/draft/deep", "maps/world"]
    );
    assert.deepEqual(
      folders.prune("maps", ["maps/world/a.json"]),
      ["maps/draft", "maps/draft/deep"]
    );
    assert.deepEqual(folders.toJSON(), ["maps", "maps/world", "mapsuffix"]);
  });
});
