// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetRecord } from "@jolly-pixel/asset";
import { SourceError } from "@jolly-pixel/scripting";
import {
  ScriptModuleLoader,
  ShaderModuleLoader
} from "@jolly-pixel/scripting/three";
import * as THREE from "three/webgpu";

// CONSTANTS
const kBuilds: Record<string, string> = {
  "Player.ts": "export const speed = 3;",
  "Water.tsl.ts": "import { NodeMaterial } from \"three/webgpu\";\nexport default () => new NodeMaterial();",
  "Bad.tsl.ts": "import \"lodash\";"
};

test("the asset loaders load the build the manager's URL modifier gives the asset path", async(context) => {
  Reflect.set(globalThis, "ProgressEvent", Event);
  context.after(() => Reflect.deleteProperty(globalThis, "ProgressEvent"));
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((path) => `data:text/javascript,${encodeURIComponent(kBuilds[path])}`);
  const [player, water, bad] = Object.keys(kBuilds).map(
    (path) => new AssetRecord({ id: path, kind: "script", path })
  );
  const shaders = new ShaderModuleLoader(manager);

  assert.equal((await new ScriptModuleLoader(manager).load(player)).speed, 3);
  assert.ok((await shaders.load(water)).createMaterial().material instanceof THREE.NodeMaterial);
  await assert.rejects(shaders.load(bad), SourceError);
});
