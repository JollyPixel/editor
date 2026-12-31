// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ThreeSceneGraph } from "@jolly-pixel/backend.three";
import { Systems } from "@jolly-pixel/ecs";
import * as THREE from "three";

// Import Internal Dependencies
import {
  TerrainDefinition,
  TerrainRenderer
} from "#src/plugins/engine/index.ts";
import { hills } from "../../helpers/terrain.ts";

function cameraAt(
  x: number,
  z: number
): THREE.Camera {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, 20, z);

  return camera;
}

describe("TerrainRenderer", () => {
  test("follows the first camera of the world, then the middle of the terrain without one", () => {
    const followed: string[] = [];
    const renderComponents = [
      { depth: 1, threeCamera: cameraAt(10, 10) },
      { depth: 0, threeCamera: cameraAt(130, 70) }
    ];
    const world = new Systems.HeadlessWorld({
      graph: new ThreeSceneGraph(),
      renderer: { source: {}, renderComponents } as unknown as Systems.Renderer<any>
    });
    const actor = world.createActor("terrain");
    const renderer = new TerrainRenderer(actor, {
      terrain: hills(),
      follow: (chunk) => followed.push(chunk.key)
    });
    renderer.update();
    renderComponents.length = 0;
    renderer.update();

    assert.deepEqual(followed, ["2,1", "1,1"]);
    assert.ok(actor.findComponent("TerrainRenderer") === renderer);
    assert.equal(new TerrainDefinition().className, TerrainRenderer.name);
  });
});
