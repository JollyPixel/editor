// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import {
  AssetBatchLoadError,
  AssetNotFoundError
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { SceneLoadStatus } from "../../../src/systems/scene/SceneLoad.ts";
import {
  createSceneWorld,
  RecordedScene
} from "../../helpers/scene/recordedScene.ts";

function createLoads(
  assetIds: readonly string[] = []
) {
  const setup = createSceneWorld(assetIds);
  const changes: [scene: string, status: SceneLoadStatus][] = [];
  setup.sceneManager.on(
    "sceneLoadChanged",
    ({ scene, status }) => changes.push([scene.name, status])
  );

  return {
    ...setup,
    statuses: (name: string) => changes.filter(([scene]) => scene === name).map(([, status]) => status)
  };
}

describe("SceneManager.loadScene", () => {
  test("queues an asset-free scene, active and started once at the next frame", () => {
    const { sceneManager, calls, createScene } = createLoads();
    const scene = createScene("level");
    const load = sceneManager.loadScene(scene);
    assert.equal(load.scene, scene);
    assert.equal(sceneManager.sceneLoad, load);
    assert.equal(load.status, "ready");
    assert.equal(sceneManager.currentScene, null);
    assert.deepEqual(calls, []);
    sceneManager.beginFrame();
    sceneManager.beginFrame();
    assert.equal(sceneManager.currentScene, scene);
    assert.equal(load.status, "active");
    assert.deepEqual(calls, ["level.awake", "level.start"]);
  });

  test("reports the progress of its assets until they are ready", async() => {
    const { sceneManager, assets, statuses, createScene } = createLoads(["a", "b"]);
    const load = sceneManager.loadScene(createScene("level", {
      assets: [assets.reference("a"), assets.reference("b")]
    }));
    sceneManager.beginFrame();
    assert.equal(sceneManager.currentScene, null);
    assert.deepEqual([load.status, load.completed, load.total], ["loading", 0, 2]);
    assets.resolve("a");
    await setImmediate();
    assert.deepEqual([load.completed, load.currentAsset?.id.value], [1, "a"]);
    assets.resolve("b");
    await load.done;
    assert.equal(load.completed, 2);
    sceneManager.beginFrame();
    assert.deepEqual(statuses("level"), ["loading", "loading", "loading", "ready", "active"]);
  });

  test("activates a manual load once it is both ready and allowed", async() => {
    const { sceneManager, assets, statuses, createScene } = createLoads(["a"]);
    const menu = sceneManager.loadScene(createScene("menu"), { activation: "manual" });
    sceneManager.beginFrame();
    assert.deepEqual([menu.status, menu.activationAllowed], ["ready", false]);
    menu.allowActivation();
    menu.allowActivation();
    sceneManager.beginFrame();
    assert.deepEqual(statuses("menu"), ["loading", "ready", "ready", "active"]);
    const level = sceneManager.loadScene(
      createScene("level", { assets: [assets.reference("a")] }),
      { activation: "manual" }
    );
    level.allowActivation();
    sceneManager.beginFrame();
    assert.equal(level.status, "loading");
    assets.resolve("a");
    await level.done;
    sceneManager.beginFrame();
    assert.equal(level.status, "active");
  });

  test("cancels the load it replaces, even once its assets arrive", async() => {
    const { sceneManager, assets, statuses, createScene } = createLoads(["a", "b"]);
    const first = sceneManager.loadScene(createScene("first", { assets: [assets.reference("a")] }));
    const scene = createScene("second", { assets: [assets.reference("b")] });
    const second = sceneManager.loadScene(scene);
    first.cancel();
    await assert.rejects(first.done, /Scene load was cancelled/);
    assets.resolve("a");
    assets.resolve("b");
    await second.done;
    sceneManager.beginFrame();
    assert.deepEqual(statuses("first"), ["loading", "cancelled"]);
    assert.equal(sceneManager.currentScene, scene);
  });

  test("waits for the scene to prepare before it loads assets", async() => {
    const { sceneManager, assets, createScene } = createLoads(["a"]);
    const prepared = Promise.withResolvers<void>();
    const load = sceneManager.loadScene(createScene("level", {
      assets: [assets.reference("a")],
      prepare: () => prepared.promise
    }));
    assert.equal(load.status, "requested");
    prepared.resolve();
    await setImmediate();
    assert.deepEqual([load.status, load.total], ["loading", 1]);
    assets.resolve("a");
    await load.done;
    assert.equal(load.status, "ready");
  });

  test("loads no asset of a scene cancelled while it prepares", async() => {
    const { sceneManager, assets, createScene } = createLoads(["a"]);
    const prepared = Promise.withResolvers<void>();
    const level = sceneManager.loadScene(createScene("level", {
      assets: [assets.reference("a")],
      prepare: () => prepared.promise
    }));
    sceneManager.loadScene(createScene("menu"));
    prepared.resolve();
    await setImmediate();
    assert.equal(level.status, "cancelled");
    assert.deepEqual(assets.requested, []);
  });

  test("stays cancelled when listing its assets cancels it, even if one fails", async() => {
    const { sceneManager, assets, statuses } = createLoads(["a"]);
    class CancellingScene extends RecordedScene {
      override assetsToLoad() {
        sceneManager.sceneLoad?.cancel();

        return [assets.reference("a")];
      }
    }
    const load = sceneManager.loadScene(new CancellingScene("level", []));
    assets.reject("a", new Error("no bytes"));
    await assert.rejects(load.done, /cancelled/);
    await setImmediate();
    assert.deepEqual(statuses("level"), ["cancelled"]);
  });

  test("fails without replacing the scene, keeping the error", async() => {
    const { sceneManager, assets, createScene } = createLoads(["a"]);
    const menu = createScene("menu");
    sceneManager.loadScene(menu);
    sceneManager.beginFrame();
    const error = new Error("no file");
    const missing = sceneManager.loadScene(createScene("missing", {
      assets: [assets.reference("ghost")]
    }));
    await assert.rejects(missing.done, AssetNotFoundError);
    assert.ok(missing.error instanceof AssetNotFoundError);
    const broken = sceneManager.loadScene(createScene("broken", {
      assets: [assets.reference("a")]
    }));
    assets.reject("a", error);
    await assert.rejects(broken.done);
    assert.ok(broken.error instanceof AssetBatchLoadError);
    assert.equal(broken.error.failures[0]?.error, error);
    const loads = [missing, broken];
    for (const prepare of [
      () => Promise.reject(error),
      () => {
        throw error;
      }
    ]) {
      const load = sceneManager.loadScene(createScene("unprepared", { prepare }));
      await assert.rejects(load.done, error);
      assert.equal(load.error, error);
      loads.push(load);
    }
    sceneManager.beginFrame();
    assert.deepEqual(loads.map(({ status }) => status), ["failed", "failed", "failed", "failed"]);
    assert.equal(sceneManager.currentScene, menu);
  });

  test("loads the scene its source returns for a ref, and throws without a source", () => {
    const { sceneManager, createScene } = createLoads();
    assert.throws(
      () => sceneManager.loadSceneAsset("level-2"),
      /No scene source to load scene "level-2" from/
    );
    sceneManager.sceneSource = { scene: (ref) => createScene(ref) };
    const load = sceneManager.loadSceneAsset("levels/level-2", { activation: "manual" });
    assert.equal(load.scene.name, "levels/level-2");
    assert.equal(load.activationAllowed, false);
    assert.equal(sceneManager.sceneLoad, load);
  });
});
