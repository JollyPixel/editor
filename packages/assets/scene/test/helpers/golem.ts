// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { TestStudio } from "@jolly-pixel/golem.kit/testing";

// Import Internal Dependencies
import {
  createStarterSceneFile,
  sceneAssetKind
} from "#src/index.ts";
import {
  GOLEM_KINDS,
  type SceneComponentDeclaration
} from "#src/golem/index.ts";
import {
  actor,
  HOUSE
} from "./scene.ts";

// CONSTANTS
const kSceneComponents: SceneComponentDeclaration[] = [
  { type: "Light", assets: {} },
  { type: "Model", assets: { model: "model" } },
  { type: "Script", assets: { script: "script", "property:*": "sound" } }
];
const kRecords = [
  { id: "tree-model", kind: "model", path: "models/tree.obj" },
  { id: "spin-script", kind: "script", path: "scripts/spin.ts" },
  { id: "creak", kind: "sound", path: "sounds/creak.ogg" },
  { id: "dusk", kind: "environment", path: "environments/dusk.environment.json" },
  { id: "forest", kind: "scene", path: "scenes/forest.scene.json" }
];

export async function openScene() {
  const studio = new TestStudio({
    kinds: GOLEM_KINDS,
    kindPackages: [{ sceneComponents: kSceneComponents }]
  });
  for (const record of kRecords) {
    studio.record(record);
  }
  const { id, state, room } = studio.host("scenes/level.scene.json", sceneAssetKind());
  const file = createStarterSceneFile();
  state.load({ ...file, nodes: [...file.nodes, actor("house", { prefab: HOUSE })] });
  const scene = await studio.open(id, "scene");

  return {
    scene,
    state,
    room,
    actorNamed(name: string) {
      const found = [...scene.tree.actors()].find((entry) => entry.name === name);
      assert.ok(found, `the scene has no "${name}" actor`);

      return found;
    }
  };
}
