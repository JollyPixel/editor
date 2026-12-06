// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { FrameHold } from "../../../../src/rendering/compositing/FrameHold.ts";
import { SceneLayout } from "../../../../src/rendering/compositing/SceneLayout.ts";

describe("Systems.Rendering.FrameHold", () => {
  function setup() {
    const scene = new THREE.Scene();
    const clock = { now: 0 };
    const hold = new FrameHold({
      limitMs: 100,
      now: () => clock.now
    });
    const plain = new SceneLayout(scene, null);
    scene.fog = new THREE.Fog(0xffffff);
    const foggy = new SceneLayout(scene, null);

    return { hold, clock, plain, foggy };
  }

  test("presents the first frame even while pipelines compile", () => {
    const { hold, plain } = setup();

    assert.strictEqual(hold.presents(plain, 3), true);
  });

  test("presents a frame whose layout did not change while pipelines compile", () => {
    const { hold, plain } = setup();

    hold.presents(plain, 0);

    assert.strictEqual(hold.presents(plain, 3), true);
  });

  test("holds a frame whose layout changed until its pipelines compiled", () => {
    const { hold, plain, foggy } = setup();

    hold.presents(plain, 0);

    assert.strictEqual(hold.presents(foggy, 2), false);
    assert.strictEqual(hold.presents(foggy, 1), false);
    assert.strictEqual(hold.presents(foggy, 0), true);
    assert.strictEqual(hold.presents(foggy, 4), true);
  });

  test("presents a held layout once the hold limit passed", () => {
    const { hold, clock, plain, foggy } = setup();

    hold.presents(plain, 0);
    clock.now = 10;
    assert.strictEqual(hold.presents(foggy, 2), false);
    clock.now = 109;
    assert.strictEqual(hold.presents(foggy, 2), false);
    clock.now = 110;
    assert.strictEqual(hold.presents(foggy, 2), true);
  });

  test("presents the next frame after a release", () => {
    const { hold, plain, foggy } = setup();

    hold.presents(plain, 0);
    hold.release();

    assert.strictEqual(hold.presents(foggy, 2), true);
  });
});
