// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import { AssetPath } from "../src/index.ts";

describe("AssetPath", () => {
  test("rejects a blank path", () => {
    assert.throws(() => new AssetPath(" "), {
      name: "TypeError",
      message: /path must not be empty/
    });
  });

  test("splits at the last slash and the first dot after the name starts", () => {
    const cases = [
      ["maps/world.voxelmap.json", "maps/", "world", ".voxelmap.json"],
      [".hidden", "", ".hidden", ""],
      ["v1.2/docs/readme", "v1.2/docs/", "readme", ""]
    ];

    for (const [value, ...parts] of cases) {
      const { directory, name, extension } = new AssetPath(value);

      assert.deepEqual([directory, name, extension], parts, value);
    }
  });

  test("wraps, compares and serializes the full path", () => {
    const path = new AssetPath("maps/world.voxelmap.json");

    assert.equal(AssetPath.from(path), path);
    assert.ok(path.equals(AssetPath.from("maps/world.voxelmap.json")));
    assert.ok(!path.equals(new AssetPath("maps/world.json")));
    assert.equal(String(path), "maps/world.voxelmap.json");
    assert.equal(
      JSON.stringify({ path }),
      "{\"path\":\"maps/world.voxelmap.json\"}"
    );
  });

  test("derives paths with another name or extension", () => {
    const path = new AssetPath("textures/block.pixelart");

    assert.equal(path.withName("stone").value, "textures/stone.pixelart");
    assert.equal(path.withExtension(".png").value, "textures/block.png");
    assert.equal(path.withoutExtension().value, "textures/block");
    assert.throws(() => path.withExtension("png"), {
      name: "TypeError",
      message: /extension must be empty or start with "\."/
    });
  });

  test("matches the longest extension the path ends with", () => {
    const path = new AssetPath("maps/forest.vmap.json");

    assert.equal(
      path.matchExtension([".json", ".vmap.json", ".map.json", "json"]),
      ".vmap.json"
    );
    assert.equal(path.matchExtension([".md"]), null);
  });

  test("resolves a specifier like a relative URL, decoded", () => {
    const cases = [
      ["scripts/Player.ts", "./tuning/speed.js", "scripts/tuning/speed.js"],
      ["scripts/Player.ts", "../shared/my%20label", "shared/my label"],
      ["scripts/Player.ts", "/Enemy.ts", "Enemy.ts"],
      ["Player.ts", "./models/./ship.bin", "models/ship.bin"],
      ["models/sale.obj", "50% off%20tag.png", "models/50% off tag.png"],
      ["models/sale.obj", "bad%FF.png", "models/bad%FF.png"],
      ["models/hero.fbx", "..\\textures\\skin.png", "textures/skin.png"],
      ["project:/models/hero.gltf", "./hero.bin", "project:/models/hero.bin"]
    ];

    for (const [path, specifier, expected] of cases) {
      assert.equal(
        new AssetPath(path).resolve(specifier).value,
        expected,
        `${path} + ${specifier}`
      );
    }
  });
});
