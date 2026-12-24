// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { GameScenes } from "../../src/play/GameScenes.ts";
import {
  SceneFiles,
  actor,
  sceneFile,
  scenePrefab,
  sceneWithActors
} from "../helpers/sceneFiles.ts";

function component(
  id: string,
  type: string,
  data: Systems.SceneComponentFile["data"] = {}
): Systems.SceneComponentFile {
  return {
    id,
    type,
    data,
    assets: {}
  };
}

describe("GameScenes", () => {
  test("loads a scene and every scene its prefabs expand, once each", async() => {
    const files = new SceneFiles([
      ["arena", sceneFile(scenePrefab("house"), scenePrefab("tree"))],
      ["house", sceneFile(scenePrefab("door"), scenePrefab("arena"))],
      ["tree", sceneFile(scenePrefab("door"))],
      ["door", sceneFile({ id: "map", kind: "voxelmap" })]
    ]);
    const scenes = new GameScenes(files);

    await scenes.load("arena");

    assert.deepEqual(files.loaded.sort(), ["arena", "door", "house", "tree"]);
    assert.notEqual(scenes.find("door"), null);
    assert.equal(scenes.find("map"), null);
  });

  test("finds a component that passes a check in expanded actors, overrides applied", async() => {
    const map = actor("map", {
      components: [component("ground", "VoxelMap", { collision: false })]
    });
    const solid = {
      data: {
        collision: true
      }
    };

    for (const [overrides, isSolid] of [
      [{}, false],
      [{ ground: solid }, true],
      [{ "cliff/ground": solid }, true],
      [{ "cave/ground": solid }, false],
      [{ ground: { assets: {} } }, false]
    ] as Array<[Systems.SceneOverridesFile["components"], boolean]>) {
      const scenes = new GameScenes(new SceneFiles([
        ["arena", sceneWithActors([
          actor("island", {
            prefab: scenePrefab("terrain"),
            overrides: { components: overrides }
          })
        ])],
        ["terrain", sceneWithActors([map, actor("cliff", { prefab: scenePrefab("rock") })])],
        ["rock", sceneWithActors([map])]
      ]));
      await scenes.load("arena");

      assert.equal(scenes.uses("arena", ({ type }) => type === "VoxelMap"), true);
      assert.equal(
        scenes.uses("arena", ({ data }) => data.collision === true),
        isSolid,
        JSON.stringify(overrides)
      );
    }
  });

  test("rejects when a scene fails to load", async() => {
    const scenes = new GameScenes(new SceneFiles([
      ["arena", sceneFile(scenePrefab("house"))]
    ]));

    await assert.rejects(scenes.load("arena"), /house is missing/);
  });

  test("loads the scene of a shared template and the scenes its template actors expand", async() => {
    const files = new SceneFiles([
      ["arena", sceneWithActors([actor("oak", { template: { id: "tree", scene: scenePrefab("forest") } })])],
      ["forest", {
        ...sceneWithActors([]),
        templates: [{
          id: "tree",
          name: "Tree",
          components: [component("light", "Light")],
          actors: [actor("rock", { prefab: scenePrefab("rock") })]
        }]
      }],
      ["rock", sceneWithActors([])]
    ]);
    const scenes = new GameScenes(files);

    await scenes.load("arena");

    assert.deepEqual(files.loaded.sort(), ["arena", "forest", "rock"]);
    assert.equal(scenes.uses("arena", ({ type }) => type === "Light"), true);
  });
});
