// Import Node.js Dependencies
import {
  describe,
  test,
  mock
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { UpdateProbe } from "./helpers/actor/updateProbe.ts";
import { createSceneAssets } from "./helpers/scene/sceneAssets.ts";
import {
  ConcreteScene,
  activateScene,
  createSceneSetup
} from "./helpers/scene/sceneSetup.ts";

// CONSTANTS
const kDeltaTime = 1 / 60;

describe("SceneManager.unloadScene", () => {
  test("tears the current scene and its actors down at once, leaving no current scene", () => {
    const { sm, world } = createSceneSetup();

    class LevelScene extends ConcreteScene {
      override awake() {
        super.awake();
        world.createActor("LevelActor");
      }
    }

    const level = new LevelScene("level");
    activateScene(sm, level);
    sm.unloadScene(level);

    assert.strictEqual(level.destroySpy.mock.calls.length, 1);
    assert.strictEqual(sm.findActor("LevelActor"), null);
    assert.strictEqual(sm.currentScene, null);
  });

  test("cancels a pending replacement load of the scene", async() => {
    const assets = createSceneAssets(["a"]);
    const { sm } = createSceneSetup({ assets });
    const level = new ConcreteScene("level", {
      assets: [assets.reference("a")]
    });

    const load = sm.loadScene(level);
    sm.unloadScene(level);
    assets.loader.resolve("a");
    await assert.rejects(load.done);
    sm.beginFrame();

    assert.strictEqual(load.status, "cancelled");
    assert.strictEqual(level.awakeSpy.mock.calls.length, 0);
    assert.strictEqual(sm.currentScene, null);
  });

  test("leaves the current scene and a pending replacement untouched for another scene", async() => {
    const assets = createSceneAssets(["a"]);
    const { sm } = createSceneSetup({ assets });
    const level = new ConcreteScene("level");
    const other = new ConcreteScene("other");
    const next = new ConcreteScene("next", {
      assets: [assets.reference("a")]
    });

    activateScene(sm, level);
    const load = sm.loadScene(next);
    sm.unloadScene(other);

    assert.strictEqual(sm.currentScene, level);
    assert.strictEqual(level.destroySpy.mock.calls.length, 0);

    assets.loader.resolve("a");
    await load.done;
    sm.beginFrame();

    assert.strictEqual(sm.currentScene, next);
    assert.strictEqual(load.status, "active");
  });

  test("is a no-op when the scene was already unloaded", () => {
    const { sm } = createSceneSetup();
    const level = new ConcreteScene("level");
    const destroyed = mock.fn();

    sm.on("sceneDestroyed", destroyed);
    activateScene(sm, level);
    sm.unloadScene(level);
    sm.unloadScene(level);

    assert.strictEqual(level.destroySpy.mock.calls.length, 1);
    assert.strictEqual(destroyed.mock.calls.length, 1);
  });

  test("skips the torn-down actors for the rest of an in-progress frame", () => {
    const { sm, world } = createSceneSetup();
    const level = new ConcreteScene("level");
    activateScene(sm, level);
    const first = world.createActor("First").addComponentAndGet(UpdateProbe);
    const second = world.createActor("Second").addComponentAndGet(UpdateProbe);
    sm.beginFrame();

    first.onUpdate = () => sm.unloadScene(level);
    sm.update(kDeltaTime);
    sm.fixedUpdate(kDeltaTime);
    sm.endFrame();

    assert.strictEqual(second.updates, 0);
    assert.strictEqual(second.fixedUpdates, 0);
    assert.strictEqual(level.updateSpy.mock.calls.length, 0);
  });
});
