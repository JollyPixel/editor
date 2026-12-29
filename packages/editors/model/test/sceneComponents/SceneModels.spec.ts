// Import Node.js Dependencies
import { EventEmitter, once } from "node:events";
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Model } from "@jolly-pixel/backend.three";
import type { SceneAssetContext } from "@jolly-pixel/asset.scene/contract";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { SceneModels } from "#src/sceneComponents/SceneModels.ts";
import { cubeModelGlb } from "#src/seed/cubeModel.ts";
import { modelFile } from "../helpers/modelFiles.ts";

// CONSTANTS
const kReference = {
  kind: "model",
  id: "model-1"
};

function sceneModels(
  bytes: Uint8Array | null = cubeModelGlb()
) {
  const { catalog, document } = modelFile("models/cube.glb", bytes);
  catalog.add("models/cube.glb", undefined, kReference.id);
  const release = mock.fn();
  const updates = new EventEmitter();
  const session = {
    assets: {
      open: () => {
        return {
          document,
          ready: Promise.resolve(),
          release
        };
      }
    },
    catalog
  } as unknown as SceneAssetContext;

  return {
    document,
    release,
    updates,
    models: new SceneModels(session, {
      loaded: (assetId) => updates.emit("loaded", assetId)
    })
  };
}

function watchDisposal(
  model: Model | null
) {
  const disposed = mock.fn();
  const mesh = model?.object.getObjectByProperty("type", "Mesh");
  assert.ok(mesh instanceof THREE.Mesh);
  mesh.geometry.addEventListener("dispose", disposed);

  return disposed.mock;
}

describe("SceneModels", () => {
  test("resolves the model once its file is parsed", async() => {
    const { models } = sceneModels();
    assert.equal(models.resolve(kReference), null);

    await models.ready(kReference);
    assert.deepEqual(
      models.resolve(kReference)?.animations.map((clip) => clip.name),
      ["spin", "bounce"]
    );
  });

  test("is ready with no model when the asset has no file yet", async() => {
    const { models } = sceneModels(null);

    await models.ready(kReference);
    assert.equal(models.resolve(kReference), null);
  });

  test("rejects ready for an unreadable file, an unknown asset or once disposed", async() => {
    const { models } = sceneModels(new Uint8Array([1, 2, 3, 4]));

    await assert.rejects(models.ready(kReference));
    assert.equal(models.resolve(kReference), null);
    await assert.rejects(models.ready({ kind: "model", id: "ghost" }), /No catalog record/);

    const late = sceneModels().models;
    const ready = late.ready(kReference);
    late.dispose();
    await assert.rejects(ready, /disposed/);
  });

  test("disposes the model its file replaces, then everything with itself", async() => {
    const { models, document, release, updates } = sceneModels();
    await models.ready(kReference);
    const first = watchDisposal(models.resolve(kReference));

    document.load(cubeModelGlb());
    assert.deepEqual(await once(updates, "loaded"), [kReference.id]);
    const second = watchDisposal(models.resolve(kReference));
    assert.deepEqual([first.callCount(), second.callCount()], [1, 0]);

    models.dispose();
    assert.deepEqual([second.callCount(), release.mock.callCount()], [1, 1]);
  });
});
