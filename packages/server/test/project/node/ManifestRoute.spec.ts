// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ManifestRoute } from "#src/project/node/ManifestRoute.ts";
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest
} from "#src/project/ProjectManifest.ts";
import {
  listen,
  PASSED_ON_STATUS
} from "#src/testing.ts";
import { voxelMapProject } from "../../helpers/voxelMapProject.ts";

// CONSTANTS
const kRoute = new ManifestRoute(voxelMapProject(import.meta.dirname, "/pkg/dist", {
  previewKinds: ["voxelmap", "texture"]
}));

describe("ManifestRoute", () => {
  test("describes each kind's preview and capabilities, and what each package declares", () => {
    const { kinds, kindPackages } = ProjectManifest.parse(JSON.parse(kRoute.source));

    assert.deepEqual(
      kinds
        .map(({ kind, preview, capabilities = [] }) => [
          kind,
          preview,
          ...capabilities.map(({ name }) => name)
        ])
        .filter(([kind]) => kind !== "voxelmap"),
      [["blockset", undefined, "blocks", "materials", "tileSize"], ["texture", "server"]]
    );
    assert.equal(kinds.find(({ kind }) => kind === "voxelmap")?.preview, "frame");
    assert.deepEqual(
      kindPackages.map((declared) => [
        declared.name,
        declared.configurable,
        declared.sceneComponents
      ]),
      [["@jolly-pixel/asset.voxel-map", true, [{ type: "VoxelMap", assets: { map: "voxelmap" } }]]]
    );
  });

  test("passes every other path or method to the next middleware", async() => {
    await using server = await listen(kRoute.middleware);

    for (const pathname of [
      "/node_modules/.vite/deps/lit.js",
      "/@fs/D:/project/src/index.ts",
      "/src/index.ts"
    ]) {
      assert.equal((await server.fetch(pathname)).status, PASSED_ON_STATUS, pathname);
    }
    const posted = await server.fetch(`/${PROJECT_MANIFEST_FILE}`, { method: "POST" });
    assert.equal(posted.status, PASSED_ON_STATUS);
  });
});
