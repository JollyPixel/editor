// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest
} from "#src/project/ProjectManifest.ts";

// CONSTANTS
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
const kEditor = {
  name: "voxel-map",
  package: "@jolly-pixel/editor.voxel-map",
  kinds: ["voxelmap"],
  preferences: [kGridScope, { name: "Not Kebab" }],
  sharedPreferences: [{ ...kGridScope, name: "pixel-art" }]
};
const kKind = {
  kind: "voxelmap",
  label: "Voxel map",
  extension: ".voxelmap.json",
  icon: {
    svg: "<path/>",
    tone: "green"
  },
  capabilities: [
    {
      name: "voxels",
      label: "Voxels",
      events: ["voxel-set", "voxels-patched"]
    }
  ],
  convertsFrom: [".png"],
  extensions: [".voxelmap.json"],
  companions: ["blockset"],
  parts: [],
  maxContentBytes: 2048,
  preview: "frame" as const
};
const kManifest = {
  editors: [kEditor],
  kinds: [kKind],
  kindPackages: [
    {
      name: "@jolly-pixel/asset.voxel-map",
      kinds: ["voxelmap"],
      configurable: true,
      sceneComponents: [
        {
          type: "VoxelMap",
          assets: {
            map: "voxelmap"
          }
        }
      ]
    }
  ],
  maxContentBytes: 2048
};

describe("ProjectManifest", () => {
  test("parses back the JSON it serializes to, without undeclared properties", () => {
    const manifest = new ProjectManifest({
      ...kManifest,
      editors: [{ ...kEditor, ...{ dist: "/secret" } }],
      kinds: [{ ...kKind, ...{ handler: "code" } }]
    });

    assert.deepEqual(
      { ...ProjectManifest.parse(JSON.parse(JSON.stringify(manifest))) },
      kManifest
    );
  });

  test("lists the declared and shared scopes of every editor, skipping invalid ones", () => {
    const [{ scopes, shared }] = new ProjectManifest(kManifest).editorScopes();

    assert.deepEqual(scopes.map((scope) => scope.name), ["voxel-map"]);
    assert.deepEqual(shared.map((scope) => scope.name), ["pixel-art"]);
  });

  test("names the manifest file it rejects", () => {
    for (const invalid of [
      null,
      { ...kManifest, kinds: undefined },
      { ...kManifest, editors: [{ ...kEditor, kinds: "voxelmap" }] },
      { ...kManifest, kinds: [{ kind: "voxelmap", label: "Voxel map" }] },
      { ...kManifest, kinds: [{ ...kKind, icon: { tone: "green" } }] }
    ]) {
      assert.throws(
        () => ProjectManifest.parse(invalid),
        (error) => error instanceof TypeError &&
          error.message.startsWith(`"${PROJECT_MANIFEST_FILE}" is invalid:`)
      );
    }
  });

  test("loads the manifest beside the page, naming the one a server does not answer", async(t) => {
    const fetched = t.mock.method(globalThis, "fetch", async() => Response.json(kManifest));

    assert.deepEqual({ ...await ProjectManifest.fetch("http://studio.test/p/castle/") }, kManifest);
    assert.equal(
      String(fetched.mock.calls[0].arguments[0]),
      "http://studio.test/p/castle/project-manifest.json"
    );

    fetched.mock.mockImplementation(async() => new Response(null, { status: 503 }));
    await assert.rejects(
      ProjectManifest.fetch("http://studio.test/"),
      /Unable to load "\/project-manifest\.json" \(503\)/
    );
  });
});
