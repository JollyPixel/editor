// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { DroppedFile } from "../../src/browser/DroppedFile.ts";
import { AssetDrop } from "../../src/catalog/AssetDrop.ts";
import {
  AssetKindSet,
  newAssetName,
  type AssetKindEntry
} from "../../src/catalog/AssetKindSet.ts";
import { AssetPath } from "../../src/catalog/AssetPath.ts";
import { InvalidAssetNameError } from "../../src/catalog/errors/InvalidAssetNameError.ts";
import {
  kindEntry,
  kindSet
} from "../helpers/assets.ts";

// CONSTANTS
const kMap = kindEntry("voxelmap", "Voxel map", [".voxelmap.json"], {
  icon: "kind:voxelmap"
});
const kTexture = kindEntry("texture", "Texture", [".png"]);
const kText = kindEntry("text", "Text", [".md", ".txt", ".json"]);
const kKinds = kindSet([kTexture, kMap, kText], {
  "voxel-map": ["voxelmap", "blockset"]
});

describe("AssetKindSet", () => {
  test("rows the kinds by the editor that opens them, then the kinds no editor opens", () => {
    assert.deepEqual(kKinds.byEditor(), [
      {
        package: "@jolly-pixel/editor.voxel-map",
        kinds: [kMap]
      },
      {
        package: null,
        kinds: [kTexture, kText]
      }
    ]);
    assert.deepEqual(AssetKindSet.EMPTY.byEditor(), []);
  });

  test("describes a listed kind, and falls back for the others", () => {
    const described = ["voxelmap", "texture", "binary"].map((kind) => [
      kKinds.has(kind),
      kKinds.findEntry(kind),
      kKinds.kindIcon(kind),
      kKinds.kindDetail(kind)
    ]);

    assert.deepEqual(described, [
      [true, kMap, "kind:voxelmap", undefined],
      [true, kTexture, "file", "no editor"],
      [false, undefined, "file", "no editor"]
    ]);
    assert.deepEqual(kKinds.toOptions().slice(0, 2), [
      { value: "texture", label: "Texture", icon: "file" },
      { value: "voxelmap", label: "Voxel map", icon: "kind:voxelmap" }
    ]);
    assert.equal(newAssetName(kMap), "New voxel map");
  });

  test("stores an asset in one file unless its kind lists part files", () => {
    const kinds = kindSet([
      kMap,
      kindEntry("terrain", "Terrain", [".terrain.json"], { parts: [".bin"] })
    ]);

    assert.deepEqual(
      ["voxelmap", "binary", "terrain"].map((kind) => kinds.storesOneFile(kind)),
      [true, true, false]
    );
  });

  test("limits content by the kind its name resolves to, else by the catalog's limit", () => {
    const kinds = kindSet([
      { ...kText, maxContentBytes: 8 },
      kindEntry("model", "Model", [".glb", ".fbx"], { maxContentBytes: 64 }),
      kTexture,
      { ...kMap, maxContentBytes: 4 }
    ], {}, 16);

    for (const [name, limit] of [
      ["hero.fbx", 64],
      ["hero.FBX", 16],
      ["world.voxelmap.json", 4],
      ["tiles.png", 16],
      ["notes.json", 8],
      ["notes.pdf", 16]
    ] as const) {
      assert.equal(kinds.contentLimit(kinds.resolve(name)), limit, name);
    }
  });

  test("displays a name without the extension of its kind, or whole when none applies", () => {
    for (const [kind, name, displayed] of [
      ["voxelmap", "cave.voxelmap.json", "cave"],
      ["voxelmap", "v1.2 cave.voxelmap.json", "v1.2 cave"],
      ["text", "config.json", "config"],
      ["binary", "data.bin", "data.bin"],
      ["voxelmap", "cave.json", "cave.json"],
      ["voxelmap", ".voxelmap.json", ".voxelmap.json"]
    ]) {
      assert.equal(kKinds.trimExtension(kind, name), displayed, name);
    }
  });

  test("names an asset with an extension of its kind, appending the current one if missing", () => {
    for (const [kind, path, name, renamed] of [
      ["text", "docs/New text.md", "config.json", "docs/config.json"],
      ["text", "docs/New text.md", "README.md", "docs/README.md"],
      ["text", "docs/New text.md", "README", "docs/README.md"],
      ["text", "docs/New text.md", "notes.v2", "docs/notes.v2.md"],
      ["text", "docs/config.json", "settings", "docs/settings.json"],
      ["voxelmap", "maps/a.voxelmap.json", "cave", "maps/cave.voxelmap.json"],
      ["binary", "data/a.bin", "b", "data/b.bin"],
      ["binary", "data/a.bin", "b.bin", "data/b.bin"]
    ]) {
      assert.equal(
        kKinds.nameAsset(kind, AssetPath.parse(path), name).toString(),
        renamed,
        `${path} as ${name}`
      );
    }
  });

  test("refuses the extension of another kind, an empty name and a bare extension", () => {
    const text = AssetPath.parse("docs/New text.md");

    assert.throws(
      () => kKinds.nameAsset("text", text, "logo.png"),
      new InvalidAssetNameError("logo.png", "\".png\" files are Texture assets")
    );
    for (const [kind, name] of [
      ["text", "cave.voxelmap.json"],
      ["voxelmap", "cave.json"],
      ["text", ""],
      ["text", ".json"]
    ]) {
      assert.throws(() => kKinds.nameAsset(kind, text, name), InvalidAssetNameError, name);
    }
  });

  test("copies and freezes its inputs", () => {
    const kinds: AssetKindEntry[] = [{ ...kTexture }];
    const opened = ["texture"];
    const set = kindSet(kinds, { texture: opened });
    kinds.push(kMap);
    opened.push("voxelmap");

    assert.equal(set.has("voxelmap"), false);
    assert.equal(set.canEdit("voxelmap"), false);
    assert.ok(Object.isFrozen(set.entries));
    assert.ok(Object.isFrozen(set.entries[0]));
  });
});

describe("AssetDrop", () => {
  test("sorts files into archives, one group per convertible format, and plain files", () => {
    const pixelArt = kindEntry("pixelart", "Pixel art", [".pixelart"], {
      convertsFrom: [".png"]
    });
    const [zip, hero, notes, idle] = ["pack.ZIP", "hero.png", "notes.txt", "hero.idle.PNG"]
      .map((name) => new DroppedFile(new File([], name)));
    const drop = new AssetDrop([zip, hero, notes, idle], kindSet([pixelArt, kTexture]));

    assert.deepEqual(drop.archives, [zip]);
    assert.deepEqual(drop.files, [notes]);
    assert.deepEqual(drop.convertible, [
      {
        format: ".png",
        files: [hero, idle],
        kinds: [pixelArt]
      }
    ]);
    assert.deepEqual([hero.name, idle.name], ["hero.png", "hero.idle.PNG"]);
  });

  test("keeps everything before the last extension in the stem of a file", () => {
    for (const [name, stem, format] of [
      ["hero.idle.PNG", "hero.idle", ".png"],
      ["README", "README", ""],
      [".gitignore", ".gitignore", ""]
    ]) {
      const file = new DroppedFile(new File([], name));

      assert.deepEqual([file.stem, file.format], [stem, format]);
    }
  });
});
