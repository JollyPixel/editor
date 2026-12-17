// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ManagedSceneLoad,
  type SceneLoadOptions,
  type SceneLoadStatus
} from "../../../src/systems/scene/SceneLoad.ts";
import { createSceneAssets } from "../../helpers/scene/sceneAssets.ts";
import { ConcreteScene } from "../../helpers/scene/sceneSetup.ts";

function createLoad(
  scene: ConcreteScene,
  options: SceneLoadOptions = {}
) {
  const statuses: SceneLoadStatus[] = [];
  const load = new ManagedSceneLoad(
    scene,
    options,
    (changed) => statuses.push(changed.status)
  );

  return { load, statuses };
}

describe("ManagedSceneLoad", () => {
  test("goes through loading to ready, then active once activated", async() => {
    const assets = createSceneAssets(["a"]);
    const { load, statuses } = createLoad(new ConcreteScene("level", {
      assets: [assets.reference("a")]
    }));

    load.run(assets.coordinator);
    load.activate();
    assert.strictEqual(load.status, "loading");

    assets.loader.resolve("a");
    await load.done;
    assert.strictEqual(load.activatable, true);
    load.activate();

    assert.deepEqual(statuses, ["loading", "loading", "ready", "active"]);
  });

  test("is activatable only once activation is allowed", () => {
    const assets = createSceneAssets();
    const { load } = createLoad(new ConcreteScene("level"), { activation: "manual" });

    load.run(assets.coordinator);
    assert.strictEqual(load.status, "ready");
    assert.strictEqual(load.activatable, false);

    load.allowActivation();
    assert.strictEqual(load.activatable, true);
  });

  test("stays cancelled when its assets arrive later", async() => {
    const assets = createSceneAssets(["a"]);
    const { load, statuses } = createLoad(new ConcreteScene("level", {
      assets: [assets.reference("a")]
    }));
    load.run(assets.coordinator);

    load.cancel();
    load.cancel();
    assets.loader.resolve("a");
    await assert.rejects(load.done, /cancelled/);
    await assets.coordinator.loadBatch([assets.reference("a")]).done;

    assert.deepEqual(statuses, ["loading", "cancelled"]);
  });

  test("stays cancelled when listing its assets cancels it, even if one fails", async() => {
    const assets = createSceneAssets(["a"]);
    class CancellingScene extends ConcreteScene {
      override assetsToLoad() {
        load.cancel();

        return [assets.reference("a")];
      }
    }
    const { load, statuses } = createLoad(new CancellingScene("level"));

    load.run(assets.coordinator);
    assets.loader.reject("a", new Error("no bytes"));
    await assert.rejects(load.done, /cancelled/);
    await new Promise((resolve) => {
      setImmediate(resolve);
    });

    assert.strictEqual(load.activatable, false);
    assert.deepEqual(statuses, ["cancelled"]);
  });

  test("fails with the error prepare() throws", async() => {
    const assets = createSceneAssets();
    const error = new Error("no file");
    class BrokenScene extends ConcreteScene {
      override prepare(): void {
        throw error;
      }
    }
    const { load } = createLoad(new BrokenScene("level"));

    load.run(assets.coordinator);

    await assert.rejects(load.done, error);
    assert.strictEqual(load.status, "failed");
    assert.strictEqual(load.error, error);
  });
});
