// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ASSET_KINDS,
  BLOCKSET_ASSET,
  VOXEL_MAP_ASSET
} from "@jolly-pixel/asset.voxel-map";
import {
  DEFAULT_CATALOG_MAX_CONTENT_BYTES,
  TEXTURE_ASSET
} from "@jolly-pixel/asset-server";
import {
  KindPackage,
  ProjectFile,
  ProjectKinds
} from "@jolly-pixel/asset-server/node";
import { PROJECT_MANIFEST_FILE } from "@jolly-pixel/server";
import {
  EditorPackages,
  Project
} from "@jolly-pixel/server/node";
import { voxelMapEditor } from "@jolly-pixel/server/testing";
import { build } from "vite";

// Import Internal Dependencies
import { WORKSPACE_STUDIO } from "../../../node/workspace.ts";
import { projectManifest } from "../../../vite/project/manifest.ts";
import { devServer } from "../../helpers/devServer.ts";
import { TempDir } from "../../helpers/tempDir.ts";

// CONSTANTS
const kKindDefaults = {
  convertsFrom: [],
  companions: [],
  parts: []
};
const kManifest = {
  editors: [
    {
      name: "voxel-map",
      package: "@jolly-pixel/editor.voxel-map",
      kinds: ["voxelmap"],
      preferences: [],
      sharedPreferences: []
    }
  ],
  kinds: [
    {
      ...BLOCKSET_ASSET,
      ...kKindDefaults,
      extensions: [BLOCKSET_ASSET.extension]
    },
    {
      ...VOXEL_MAP_ASSET,
      ...kKindDefaults,
      extensions: [VOXEL_MAP_ASSET.extension],
      companions: [BLOCKSET_ASSET.kind]
    },
    {
      ...TEXTURE_ASSET,
      ...kKindDefaults,
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".ktx2"],
      preview: "server"
    }
  ],
  kindPackages: [
    {
      name: "@jolly-pixel/asset.voxel-map",
      kinds: [BLOCKSET_ASSET.kind, VOXEL_MAP_ASSET.kind],
      configurable: true,
      sceneComponents: [
        {
          type: "VoxelMap",
          assets: {
            map: VOXEL_MAP_ASSET.kind
          }
        }
      ]
    }
  ],
  maxContentBytes: DEFAULT_CATALOG_MAX_CONTENT_BYTES
};

describe("projectManifest", () => {
  test("gives the editors and the kinds, served by the dev server or written on build", async() => {
    await using dir = await TempDir.create({
      "index.html": "<script type=\"module\" src=\"./main.ts\"></script>",
      "main.ts": "document.title = \"studio\";\n"
    });
    const project = new Project(
      new ProjectFile(dir.root, {
        id: randomUUID(),
        version: 1
      }, {
        inMemory: true
      }),
      new EditorPackages([voxelMapEditor("/pkg/dist")]),
      new ProjectKinds([
        new KindPackage({
          name: "@jolly-pixel/asset.voxel-map",
          kinds: ASSET_KINDS,
          options: {},
          descriptors: ASSET_KINDS.descriptors,
          handlers: ASSET_KINDS.handlers()
        })
      ], Project.resolver(dir.root, {
        fallbacks: [WORKSPACE_STUDIO.root]
      }))
    );
    const plugins = [projectManifest(project)];
    await using server = await devServer(dir.root, plugins);

    const response = await server.fetch(`/${PROJECT_MANIFEST_FILE}`);
    assert.equal(response.headers.get("content-type"), "application/json; charset=utf-8");
    assert.deepEqual(await response.json(), kManifest);

    await build({
      root: dir.root,
      configFile: false,
      logLevel: "silent",
      plugins
    });
    assert.deepEqual(JSON.parse(await dir.read(`dist/${PROJECT_MANIFEST_FILE}`)), kManifest);
  });
});
