// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PackageResolver } from "@jolly-pixel/asset-server/node";

// Import Internal Dependencies
import {
  assertOneOwnerPerComponent,
  readKindSceneComponents
} from "#src/project/node/kindSceneComponents.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

describe("kind scene components", () => {
  test("lists what a kind package declares, rejecting a slot that names no asset kind", async() => {
    await using folder = await TempFolder.create();
    const resolver = new PackageResolver(folder.path);
    for (const [name, sceneComponents] of Object.entries({
      "voxel-map": { VoxelMap: { assets: { map: "voxelmap" } }, Grid: {} },
      font: undefined,
      broken: { VoxelMap: { assets: { map: 3 } } }
    })) {
      await folder.write(`${name}/package.json`, { jollypixel: { sceneComponents } });
    }

    assert.deepEqual(readKindSceneComponents("./voxel-map", resolver), [
      { type: "VoxelMap", assets: { map: "voxelmap" } },
      { type: "Grid", assets: {} }
    ]);
    assert.deepEqual(readKindSceneComponents("./font", resolver), []);
    assert.throws(() => readKindSceneComponents("./broken", resolver), {
      name: "TypeError",
      message: /invalid "jollypixel\.sceneComponents":\n.*VoxelMap\.assets\.map/s
    });
  });

  test("rejects two packages declaring the same scene component", () => {
    const kindPackages = ["./a", "./b"].map((name) => {
      return {
        name,
        kinds: [],
        configurable: false,
        sceneComponents: [{ type: "Light", assets: {} }]
      };
    });

    assert.throws(
      () => assertOneOwnerPerComponent(kindPackages),
      /Scene component "Light" is declared by both "\.\/a" and "\.\/b"/
    );
  });
});
