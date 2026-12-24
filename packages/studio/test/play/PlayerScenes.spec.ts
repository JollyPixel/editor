// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetKindMismatchError,
  AssetRecord
} from "@jolly-pixel/asset";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { PlayerScenes } from "../../src/play/PlayerScenes.ts";
import { record } from "../helpers/assets.ts";
import {
  SceneFiles,
  actor,
  sceneFile,
  scenePrefab,
  sceneWithActors
} from "../helpers/sceneFiles.ts";

// CONSTANTS
const kCatalog = new AssetCatalog([
  record("menu-id", "scene", "menu.scene.json"),
  record("arena-id", "scene", "levels/arena.scene.json"),
  record("harbor-id", "scene", "levels/harbor.scene.json"),
  record("body-id", "scene", "prefabs/body.scene.json"),
  record("map-id", "voxelmap", "levels/arena.voxelmap.json")
].map((data) => new AssetRecord(data)));
const kArena = sceneFile(scenePrefab("body-id"));
const kBody = {
  id: "body",
  type: "RigidBody",
  data: {},
  assets: {}
};

function playerScenes(
  attach: () => Promise<void> = async() => undefined
): PlayerScenes {
  return new PlayerScenes({
    files: new SceneFiles([
      ["menu-id", sceneFile()],
      ["arena-id", kArena],
      ["harbor-id", sceneFile(scenePrefab("body-id"))],
      ["body-id", sceneWithActors([actor("crate", { components: [kBody] })])]
    ]),
    catalog: kCatalog,
    components: new Systems.ComponentDefinitions(),
    physics: {
      uses: (component) => component.type === "RigidBody",
      attach
    }
  });
}

describe("PlayerScenes", () => {
  test("finds a scene by asset ID, by project path, or by path without its extension", async() => {
    const scenes = playerScenes();

    for (const ref of ["arena-id", "levels/arena.scene.json", "levels/arena"]) {
      const scene = scenes.scene(ref);
      await scene.prepare();

      assert.equal(scene.name, "arena", ref);
      assert.equal(scene.file, kArena, ref);
    }
  });

  test("throws on a ref that names no scene of the game", () => {
    const scenes = playerScenes();

    assert.throws(() => scenes.scene("map-id"), AssetKindMismatchError);
    for (const ref of ["levels/arena.voxelmap.json", "levels/cave"]) {
      assert.throws(() => scenes.scene(ref), new RegExp(`No scene "${ref}"`));
    }
  });

  test("attaches physics once, before the first scene that uses it, again after a failure", async() => {
    const failure = new Error("physics backend failed to load");
    const outcomes = [Promise.reject(failure), Promise.resolve()];
    let attached = 0;
    const scenes = playerScenes(() => outcomes[attached++]);

    await scenes.scene("menu-id").prepare();
    assert.equal(attached, 0);
    await assert.rejects(async() => scenes.scene("arena-id").prepare(), failure);
    await scenes.scene("harbor-id").prepare();
    assert.equal(attached, 2);
    await scenes.scene("arena-id").prepare();
    assert.equal(attached, 2);
  });
});
