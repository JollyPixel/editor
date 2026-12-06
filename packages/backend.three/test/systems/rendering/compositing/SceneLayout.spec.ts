// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { color } from "three/tsl";

// Import Internal Dependencies
import { SceneLayout } from "../../../../src/rendering/compositing/SceneLayout.ts";
import type { PostProcessing } from "../../../../src/rendering/compositing/PostProcessing.ts";

describe("Systems.Rendering.SceneLayout", () => {
  test("ignores fog and sky color values", () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xffffff, 1, 10);
    scene.background = new THREE.Color(0x000000);
    const before = new SceneLayout(scene, null);

    scene.fog = new THREE.Fog(0x102030, 2, 20);
    scene.background = new THREE.Color(0xffffff);

    assert.ok(before.equals(new SceneLayout(scene, null)));
  });

  test("changes with the fog kind", () => {
    const scene = new THREE.Scene();
    const none = new SceneLayout(scene, null);
    scene.fog = new THREE.Fog(0xffffff);
    const linear = new SceneLayout(scene, null);
    scene.fog = new THREE.FogExp2(0xffffff);
    const exp2 = new SceneLayout(scene, null);

    assert.ok(!none.equals(linear));
    assert.ok(!linear.equals(exp2));
  });

  test("changes with the reflections, the sky node and the post-processing", () => {
    const scene = new THREE.Scene();
    const before = new SceneLayout(scene, null);
    function glow(): ReturnType<PostProcessing> {
      return color(0xffffff);
    }

    assert.ok(!before.equals(new SceneLayout(scene, glow)));

    scene.environment = new THREE.Texture();
    assert.ok(!before.equals(new SceneLayout(scene, null)));

    scene.environment = null;
    scene.backgroundNode = color(0x000000);
    assert.ok(!before.equals(new SceneLayout(scene, null)));
  });
});
