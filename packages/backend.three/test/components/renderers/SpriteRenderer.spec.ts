// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { AssetReference } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { TEXTURE_ASSET } from "../../../src/assets/loaders/TextureAssetLoader.ts";
import {
  SpriteAnimation,
  type SpriteAnimationOptions
} from "../../../src/components/renderers/sprite/SpriteAnimation.ts";
import { SpriteRenderer } from "../../../src/components/renderers/sprite/SpriteRenderer.ts";
import { SpriteSheet } from "../../../src/components/renderers/sprite/SpriteSheet.ts";
import { countDisposals } from "../../helpers/countDisposals.ts";
import { createTestWorld } from "../../helpers/scene/testWorld.ts";

function createAnimation(
  animations: SpriteAnimationOptions = { walk: [0, 1, 2, 3] }
) {
  const warn = mock.fn();

  return { warn, animation: new SpriteAnimation(animations, () => undefined, { warn }) };
}

function readUV(
  { repeat, offset }: THREE.Texture
): number[] {
  return [...repeat.toArray(), ...offset.toArray()];
}

describe("Components.Renderers.SpriteAnimation", () => {
  test("should stop on its last frame, or wrap back to the first when looping", () => {
    const { animation } = createAnimation({ walk: [4, 5, 6, 7], idle: { from: 0, to: 2 } });
    for (const [name, options, frames] of [
      ["walk", { duration: 0.4 }, [5, 6, 7, null, null]],
      ["idle", { duration: 0.3, loop: true }, [1, 2, 0, 1]]
    ] as const) {
      animation.play(name, options);

      assert.deepEqual(frames.map(() => animation.update(0.1)), frames, name);
      assert.strictEqual(animation.isPlaying, name === "idle");
    }
  });

  test("should skip frames when a step spans several of them", () => {
    const { animation } = createAnimation();
    animation.play("walk", { duration: 0.5, loop: true });

    assert.strictEqual(animation.update(0.3125), 2);
    assert.strictEqual(animation.update(0.0625), 3);
  });

  test("should hold its frame while paused, and forget it once stopped", () => {
    const { animation, warn } = createAnimation();
    animation.play("walk", { duration: 0.4, loop: true });
    animation.pause();
    assert.strictEqual(animation.update(1), null);
    animation.resume();
    assert.strictEqual(animation.update(0.1), 1);

    animation.stop();
    animation.resume();
    animation.play("run", { duration: 1 });
    assert.strictEqual(animation.isPlaying, false);
    assert.deepEqual(warn.mock.calls[0].arguments, ["Sprite animation not found", { animation: "run" }]);
  });
});

describe("Components.Renderers.SpriteSheet", () => {
  test("should count frames left to right from the top row, mirrored inside their cell", () => {
    const texture = new THREE.Texture();
    for (const [frame, flipped, uv] of [
      [0, false, [1 / 3, 0.5, 0, 0.5]],
      [4, false, [1 / 3, 0.5, 1 / 3, 0]],
      [4, true, [-1 / 3, -0.5, 2 / 3, 0.5]]
    ] as const) {
      new SpriteSheet(3, 2).writeFrame(texture, frame, { horizontal: flipped, vertical: flipped });

      assert.deepStrictEqual(readUV(texture), uv);
    }
  });

  test("should refuse a sheet without a whole cell", () => {
    for (const [columns, rows] of [[0, 1], [2, 0], [1.5, 1]]) {
      assert.throws(() => new SpriteSheet(columns, rows), RangeError);
    }
  });
});

describe("Components.Renderers.SpriteRenderer", () => {
  function createSprite() {
    const loaded = new THREE.Texture();
    const actor = createTestWorld({ assetCoordinator: { get: () => loaded } }).createActor("sprite");
    const renderer = actor.addComponentAndGet(SpriteRenderer, {
      texture: new AssetReference("sprite", TEXTURE_ASSET),
      tileHorizontal: 4,
      tileVertical: 1,
      animations: { walk: [0, 1, 2] },
      flip: { horizontal: true }
    });

    return { actor, loaded, renderer };
  }

  test("should request updates only while an animation plays", () => {
    const { renderer } = createSprite();
    assert.strictEqual(renderer.needUpdate, false);
    renderer.animation.play("walk", { duration: 0.3 });
    assert.strictEqual(renderer.needUpdate, true);
    renderer.update(0.1);
    assert.strictEqual(renderer.needUpdate, true);
    renderer.update(0.1);
    assert.strictEqual(renderer.needUpdate, false);
    assert.strictEqual(renderer.frameIndex, 2);
  });

  test("should draw frames on its own copy of the texture until destroyed", () => {
    const { actor, loaded, renderer } = createSprite();
    const { material } = renderer.threeObject;
    renderer.awake();
    renderer.start();
    const { texture } = renderer;
    assert.ok(texture);
    assert.notStrictEqual(texture, loaded);
    assert.strictEqual(material.map, texture);
    assert.strictEqual(renderer.threeObject.parent, actor.node.object3D);
    assert.deepEqual(readUV(texture), [-0.25, 1, 0.25, 0]);

    renderer.frameIndex = 2;
    renderer.flip = { horizontal: false, vertical: true };
    assert.deepEqual(readUV(texture), [0.25, -1, 0.5, 1]);
    renderer.opacity = 0.5;
    assert.deepEqual([material.transparent, material.opacity], [true, 0.5]);

    const disposals = [texture, material].map(countDisposals);
    renderer.actor.removeComponent(renderer);
    renderer.actor.world.sceneManager.endFrame();
    assert.strictEqual(renderer.threeObject.parent, null);
    assert.deepEqual(disposals.map((count) => count()), [1, 1]);
  });
});
