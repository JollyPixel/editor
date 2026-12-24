// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { EditorRegistry } from "../../src/editors/EditorRegistry.ts";

// CONSTANTS
const kMapKind = {
  kind: "voxelmap",
  label: "Voxel map",
  extension: ".voxelmap.json",
  icon: {
    svg: "<path d=\"M3 6h18\" />",
    tone: "lime"
  },
  convertsFrom: [],
  extensions: [".voxelmap.json"],
  companions: ["blockset"],
  parts: []
};
const kFontKind = {
  kind: "font",
  label: "Font",
  extension: ".typeface.json",
  creatable: false,
  convertsFrom: [".ttf"],
  extensions: [".typeface.json"],
  companions: [],
  parts: [".bin"],
  maxContentBytes: 2048,
  preview: "server",
  capabilities: []
} as const;
const kMapEditor = {
  name: "voxel-map",
  package: "@jolly-pixel/editor.voxel-map",
  kinds: ["voxelmap"]
};

function registry(): EditorRegistry {
  return new EditorRegistry({ maxContentBytes: 1024 });
}

describe("EditorRegistry", () => {
  test("builds page urls under the shell's sub-path, with the encoded target", () => {
    const url = registry().pageUrl("voxel-map", "map a&b");

    assert.equal(url, "editors/voxel-map/?target=map+a%26b");
    for (const shell of ["", "index.html"]) {
      assert.equal(
        new URL(url, `https://example.com/studio/${shell}`).pathname,
        "/studio/editors/voxel-map/"
      );
    }
    assert.equal(registry().previewUrl(), "preview/index.html");
  });

  test("opens every page on the back-end its query names, before the target", () => {
    const offline = new EditorRegistry({
      query: { offline: "studio" },
      prefix: "/pages/",
      maxContentBytes: 1024
    });

    assert.equal(offline.pageUrl("voxel-map", "map"), "/pages/voxel-map/?offline=studio&target=map");
    assert.equal(offline.previewUrl(), "preview/index.html?offline=studio");
  });

  test("snapshots the registered kinds in order, ignoring later registrations", () => {
    const editors = registry();
    const empty = editors.kindSet();
    const kinds = editors.registerKind(kMapKind).registerKind(kFontKind)
      .registerEditor(kMapEditor)
      .kindSet();

    assert.equal(empty.has("voxelmap"), false);
    assert.equal(empty.canEdit("voxelmap"), false);
    assert.equal(kinds.maxContentBytes, 1024);
    assert.deepEqual([kinds.canEdit("voxelmap"), kinds.canEdit("font")], [true, false]);
    assert.deepEqual(kinds.entries, [
      {
        ...kMapKind,
        icon: "kind:voxelmap",
        creatable: undefined,
        maxContentBytes: undefined,
        preview: undefined,
        capabilities: undefined
      },
      {
        ...kFontKind,
        icon: undefined
      }
    ]);
  });

  test("copies the editor that opens a kind, and rejects a second one or a kind twice", () => {
    const opened = ["voxelmap"];
    const editors = registry().registerKind(kMapKind).registerEditor({
      ...kMapEditor,
      kinds: opened
    });
    opened.push("voxelmodel");

    assert.deepEqual(editors.findEditor("voxelmap"), kMapEditor);
    assert.equal(editors.findEditor("voxelmodel"), undefined);
    assert.throws(() => editors.registerKind(kMapKind), /"voxelmap" is already registered/);
    assert.throws(
      () => editors.registerEditor({
        name: "terrain",
        package: "@jolly-pixel/editor.terrain",
        kinds: ["heightmap", "voxelmap"]
      }),
      /already opens in editor "voxel-map"/
    );
    assert.equal(editors.findEditor("heightmap"), undefined);
  });
});
