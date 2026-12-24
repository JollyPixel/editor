// Import Node.js Dependencies
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PackageResolver } from "@jolly-pixel/asset-server/node";

// Import Internal Dependencies
import { EditorPackages } from "#src/editors/node/EditorPackages.ts";
import { Project } from "#src/project/node/Project.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";
import { FIRST_PARTY_PACKAGES } from "../../helpers/testProject.ts";

// CONSTANTS
const kEditor = {
  name: "voxel-map",
  kinds: ["voxelmap"]
};
const kGridScope = {
  name: "voxel-map",
  label: "Voxel map",
  fields: {
    grid: {
      type: "boolean",
      label: "Grid",
      default: true
    }
  }
};
const kPaletteScope = {
  ...kGridScope,
  name: "pixel-art",
  label: "Pixel art"
};

async function readEditors(
  folder: TempFolder,
  manifests: Record<string, unknown>
): Promise<EditorPackages> {
  for (const [name, jollypixel] of Object.entries(manifests)) {
    await folder.write(`${name}/package.json`, { jollypixel });
  }

  return EditorPackages.read(
    Object.keys(manifests).map((name) => `./${name}`),
    new PackageResolver(folder.path)
  );
}

describe("EditorPackages", () => {
  test("reads the manifest, page source and preference scopes of each located package", async() => {
    await using folder = await TempFolder.create();
    const html = await folder.write("voxel-map/index.html", "");
    await folder.write("voxel-map/preferences.json", {
      preferences: [kGridScope],
      sharedPreferences: [kPaletteScope]
    });

    const editors = await readEditors(folder, {
      "voxel-map": {
        editor: {
          ...kEditor,
          page: "index.html",
          preferences: "preferences.json"
        },
        scene: "./scene",
        preview: ["voxelmap"]
      },
      "pixel-art": {
        editor: {
          name: "pixel-art",
          kinds: ["pixelart"],
          dist: "dist-page"
        }
      }
    });

    assert.deepEqual(
      Array.from(editors, ({ dist, page, previewKinds }) => [dist, page, previewKinds]),
      [
        [folder.join("voxel-map", "dist"), { kind: "source", html }, ["voxelmap"]],
        [folder.join("pixel-art", "dist-page"), { kind: "built" }, []]
      ]
    );
    assert.deepEqual(editors.descriptors(), [
      {
        ...kEditor,
        package: "./voxel-map",
        preferences: [kGridScope],
        sharedPreferences: [kPaletteScope]
      },
      {
        name: "pixel-art",
        package: "./pixel-art",
        kinds: ["pixelart"],
        preferences: [],
        sharedPreferences: []
      }
    ]);
    assert.deepEqual(
      editors.editorScopes().map(({ name, scopes, shared }) => [
        name,
        scopes.map((scope) => scope.name),
        shared.map((scope) => scope.name)
      ]),
      [["voxel-map", ["voxel-map"], ["pixel-art"]], ["pixel-art", [], []]]
    );
  });

  test("reads the first-party editor packages by name", async() => {
    const [voxelMap, voxelModel, pixelArt] = await EditorPackages.read(
      ["voxel-map", "voxel-model", "pixel-art"].map((name) => `@jolly-pixel/editor.${name}`),
      Project.resolver(path.resolve("/studio"), FIRST_PARTY_PACKAGES)
    );

    assert.deepEqual(
      [voxelMap.kinds, voxelModel.kinds, pixelArt.kinds],
      [["voxelmap"], ["voxelmodel"], ["pixelart"]]
    );
    assert.match(voxelMap.dist, /[\\/]voxel-map[\\/]dist$/);
    assert.match(pixelArt.dist, /[\\/]pixel-art[\\/]dist-page$/);
    assert.equal(voxelMap.page.kind, "source");
  });

  test("marks a package installed in node_modules as prebuilt, without its page source", async() => {
    await using folder = await TempFolder.create();
    await folder.write("node_modules/editor/package.json", {
      jollypixel: {
        editor: {
          ...kEditor,
          page: "index.html"
        }
      }
    });

    const [editor] = await EditorPackages.read(["editor"], new PackageResolver(folder.path));

    assert.deepEqual(editor.page, { kind: "prebuilt" });
  });

  test("rejects a package whose manifest, page source or preferences are invalid", async() => {
    await using folder = await TempFolder.create();
    await folder.write("editor/preferences.json", {
      preferences: [{ name: "Voxel Map" }],
      sharedPreferences: []
    });
    const invalid = /"\.\/editor" declares an invalid "jollypixel" manifest:\n.*at jollypixel/s;

    for (const [manifest, message] of [
      [undefined, invalid],
      [{ editor: { ...kEditor, name: "../escape" } }, invalid],
      [{ editor: { ...kEditor, name: undefined } }, invalid],
      [{ editor: { ...kEditor, kinds: [] } }, invalid],
      [{ editor: { ...kEditor, kinds: [""] } }, invalid],
      [{ editor: { ...kEditor, kinds: "voxelmap" } }, invalid],
      [{ editor: { ...kEditor, dist: 1 } }, invalid],
      [{ editor: { ...kEditor, page: "" } }, invalid],
      [{ editor: { ...kEditor, preferences: "" } }, invalid],
      [
        { editor: kEditor, preview: ["voxelmap"] },
        /"preview" lists kinds of the "scene" contribution\.\n.*at jollypixel\.preview/s
      ],
      [
        { editor: kEditor, runtime: "./runtime", sceneComponents: { VoxelMap: {} } },
        /not the editor.*at jollypixel\.runtime.*not the editor.*at jollypixel\.sceneComponents/s
      ],
      [
        { editor: { ...kEditor, page: "index.html" } },
        `"./editor" has no page source at "${folder.join("editor", "index.html")}".`
      ],
      [
        { editor: { ...kEditor, preferences: "preferences.json" } },
        /"\.\/editor" declares no valid preference scopes/
      ]
    ] as const) {
      await assert.rejects(readEditors(folder, { editor: manifest }), {
        name: "TypeError",
        message
      }, JSON.stringify(manifest));
    }
  });

  test("rejects two packages declaring the same editor", async() => {
    await using folder = await TempFolder.create();

    await assert.rejects(
      readEditors(folder, {
        a: { editor: kEditor },
        b: { editor: kEditor }
      }),
      /Editor "voxel-map" is declared by both "\.\/a" and "\.\/b"/
    );
  });
});
