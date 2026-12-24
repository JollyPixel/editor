// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry,
  AssetRecord,
  AssetReference
} from "@jolly-pixel/asset";
import { assertDeclaresSceneComponents } from "@jolly-pixel/asset.common/testing";
import {
  PIXEL_ART_DOCUMENT,
  RUNTIME_COMPONENTS as PIXEL_ART_RUNTIME
} from "@jolly-pixel/asset.pixel-art/runtime";
import { ThreeSceneGraph } from "@jolly-pixel/backend.three";
import {
  RenderHints,
  Systems
} from "@jolly-pixel/ecs";
import { createPixelArtFile } from "@jolly-pixel/pixel-draw.renderer";
import * as THREE from "three";

// Import Internal Dependencies
import {
  createVoxelModelFile,
  VOXEL_MODEL_KIND
} from "#src/asset/voxelModel.ts";
import { GameVoxelModel } from "#src/runtime/GameVoxelModel.ts";
import {
  RUNTIME_COMPONENTS,
  VOXEL_MODEL_DEFINITION,
  VOXEL_MODEL_SOURCE,
  type VoxelModelSource,
  type VoxelModelViewOptions
} from "#src/runtime/index.ts";
import { ModelCopy } from "#src/runtime/ModelCopy.ts";

// CONSTANTS
const kPackageDir = path.join(import.meta.dirname, "../..");
const kFiles: Record<string, unknown> = {
  "models/truck.voxelmodel.json": createVoxelModelFile({
    texture: { id: "truck-texture", kind: "pixelart" },
    blocks: ["Chassis", "Wheel"]
  }),
  "models/truck.pixelart": createPixelArtFile({ x: 32, y: 16 })
};

function createModel(
  options: { data?: Systems.JSONObject; render?: RenderHints; picked?: boolean; } = {}
) {
  const { data = {}, render = RenderHints.NONE, picked = true } = options;
  const world = new Systems.HeadlessWorld({ graph: new ThreeSceneGraph() });
  const frames = { requested: 0 };
  world.on("invalidate", () => frames.requested++);
  const actor = world.createActor("model", { render });
  const views: VoxelModelViewOptions[] = [];
  const source: VoxelModelSource = {
    createView: (view) => {
      views.push(view);

      return new ModelCopy(new THREE.Group());
    }
  };
  const renderer = VOXEL_MODEL_DEFINITION.create(actor, VOXEL_MODEL_DEFINITION.parse(data), {
    mode: "edit",
    preview: false,
    bindings: Systems.ComponentBindings.NONE,
    assets: new Systems.ComponentAssets(
      VOXEL_MODEL_DEFINITION.assets,
      { model: picked ? { id: "model-1", kind: VOXEL_MODEL_KIND } : null },
      { resolve: <TValue>(): TValue => source as TValue }
    )
  });

  return { actor, renderer, views, frames };
}

describe("RUNTIME_COMPONENTS", () => {
  it("matches the scene components the package declares", () => {
    assertDeclaresSceneComponents(kPackageDir, RUNTIME_COMPONENTS);
    assert.equal(VOXEL_MODEL_SOURCE.kind.value, VOXEL_MODEL_KIND);
  });

  it("loads a voxel model with the pixel-art texture it references", async(t) => {
    const previous = globalThis.ProgressEvent;
    t.after(() => {
      globalThis.ProgressEvent = previous;
    });
    Object.assign(globalThis, { ProgressEvent: Event });
    const manager = new THREE.LoadingManager().setURLModifier(
      (url) => `data:application/json,${encodeURIComponent(JSON.stringify(kFiles[url]))}`
    );
    const loaders = new AssetLoaderRegistry();
    for (const { type, create } of [
      ...RUNTIME_COMPONENTS.loaders ?? [],
      ...PIXEL_ART_RUNTIME.loaders ?? []
    ]) {
      loaders.register(type, create(manager));
    }
    const assets = new AssetCoordinator({
      catalog: new AssetCatalog([
        new AssetRecord({ id: "truck", kind: "voxelmodel", path: "models/truck.voxelmodel.json" }),
        new AssetRecord({ id: "truck-texture", kind: "pixelart", path: "models/truck.pixelart" })
      ]),
      loaders
    });

    const model = await assets.load(new AssetReference("truck", VOXEL_MODEL_SOURCE));

    assert.ok(model instanceof GameVoxelModel);
    assert.deepEqual(Array.from(model.tree.nodes.blocks(), ({ name }) => name), ["Chassis", "Wheel"]);
    assert.deepEqual(model.texture.size(), { x: 32, y: 16 });
    assert.equal(assets.request(new AssetReference("truck-texture", PIXEL_ART_DOCUMENT)).status, "ready");
    for (const [baked, meshes] of [[false, 2], [true, 1]] as const) {
      const { root } = model.createView({ baked, requestFrame: () => undefined });
      assert.equal(root.children.length, meshes);
    }
  });
});

describe("VoxelModelDefinition", () => {
  it("builds nothing until a model is picked", () => {
    assert.equal(createModel({ picked: false }).renderer, null);
  });

  it("draws the picked model under the actor, asks it for frames and lets it go on destroy", () => {
    const { actor, renderer, views, frames } = createModel();
    assert.ok(renderer);

    renderer.awake();
    assert.equal(renderer.view.root.parent, actor.node.object3D);
    frames.requested = 0;
    views[0].requestFrame();
    assert.equal(frames.requested, 1);

    renderer.destroy();
    assert.equal(renderer.view.root.parent, null);
  });

  it("asks for a baked view on a static actor only", () => {
    const { views: [still] } = createModel({ render: new RenderHints(true, false) });
    const { views: [moving] } = createModel();

    assert.deepEqual([still.baked, moving.baked], [true, false]);
  });

  it("captures the settings it was given, invalid ones as their default, and applies edits", () => {
    const { renderer } = createModel({ data: { castShadow: true, receiveShadow: "yes" } });
    assert.ok(renderer);
    assert.deepEqual(VOXEL_MODEL_DEFINITION.parse({}), { castShadow: false, receiveShadow: false });
    assert.deepEqual(VOXEL_MODEL_DEFINITION.capture(renderer), { castShadow: true, receiveShadow: false });

    const edited = { castShadow: false, receiveShadow: true };
    VOXEL_MODEL_DEFINITION.apply(renderer, edited);
    assert.deepEqual(VOXEL_MODEL_DEFINITION.capture(renderer), edited);
  });
});
