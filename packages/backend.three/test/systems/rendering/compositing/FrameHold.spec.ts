// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { color } from "three/tsl";

// Import Internal Dependencies
import { FrameHold } from "../../../../src/rendering/compositing/FrameHold.ts";
import { SceneLayout } from "../../../../src/rendering/compositing/SceneLayout.ts";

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

  test("changes with the fog kind, reflections, sky and post-processing", () => {
    const base = { fog: new THREE.Fog(0xffffff) };
    const before = new SceneLayout(Object.assign(new THREE.Scene(), base), null);
    for (const change of [
      { fog: null },
      { fog: new THREE.FogExp2(0xffffff) },
      { environment: new THREE.Texture() },
      { background: new THREE.Texture() },
      { backgroundNode: color(0x000000) }
    ]) {
      const scene = Object.assign(new THREE.Scene(), base, change);

      assert.ok(!before.equals(new SceneLayout(scene, null)), Object.keys(change)[0]);
    }
    const scene = Object.assign(new THREE.Scene(), base);
    assert.ok(!before.equals(new SceneLayout(scene, () => color(0xffffff))));
  });
});

describe("Systems.Rendering.FrameHold", () => {
  const scene = new THREE.Scene();
  const plain = new SceneLayout(scene, null);
  scene.fog = new THREE.Fog(0xffffff);
  const foggy = new SceneLayout(scene, null);

  test("holds a frame whose layout changed until its pipelines compiled", () => {
    const hold = new FrameHold();
    for (const [layout, pendingCompiles, presented] of [
      [plain, 3, true],
      [plain, 3, true],
      [foggy, 2, false],
      [foggy, 1, false],
      [foggy, 0, true],
      [foggy, 4, true]
    ] as const) {
      assert.strictEqual(hold.presents(layout, pendingCompiles), presented);
    }
  });

  test("presents a held layout once the hold limit passed, or after a release", () => {
    let now = 10;
    const hold = new FrameHold({ limitMs: 100, now: () => now });
    hold.presents(plain, 0);
    assert.strictEqual(hold.presents(foggy, 2), false);
    now = 109;
    assert.strictEqual(hold.presents(foggy, 2), false);
    now = 110;
    assert.strictEqual(hold.presents(foggy, 2), true);

    assert.strictEqual(hold.presents(plain, 2), false);
    hold.release();
    assert.strictEqual(hold.presents(plain, 2), true);
  });
});
