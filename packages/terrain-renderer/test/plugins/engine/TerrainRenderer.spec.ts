// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { TerrainDefinition } from "#src/plugins/engine/TerrainDefinition.ts";
import { TerrainRenderer } from "#src/plugins/engine/TerrainRenderer.ts";
import { makeActor } from "../../helpers/engineActor.ts";
import { hills } from "../../helpers/hills.ts";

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
    const components = [
      { depth: 1, threeCamera: cameraAt(10, 10) },
      { depth: 0, threeCamera: cameraAt(130, 70) }
    ];
    const renderer = new TerrainRenderer(makeActor(components), {
      terrain: hills(),
      follow: (chunk) => followed.push(chunk.key)
    });

    renderer.update();
    components.length = 0;
    renderer.update();

    assert.deepEqual(followed, ["2,1", "1,1"]);
  });

  test("goes by the names its package registers", () => {
    const actor = makeActor([]);
    const renderer = new TerrainRenderer(actor, { terrain: hills() });
    assert.ok(actor.findComponent("TerrainRenderer") === renderer);
    assert.equal(new TerrainDefinition().className, TerrainRenderer.name);
  });
});
