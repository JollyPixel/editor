// Import Node.js Dependencies
import {
  describe,
  it,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  VoxelRenderer,
  type VoxelRendererOptions
} from "../../../src/plugins/engine/VoxelRenderer.ts";
import { VoxelMapDefinition } from "../../../src/plugins/engine/VoxelMapDefinition.ts";
import { VoxelDocument } from "../../../src/document/VoxelDocument.ts";
import { placeCube } from "../../helpers/view.ts";
import { makeActor } from "../../helpers/engineActor.ts";

function makeRenderer(
  context: TestContext,
  options?: VoxelRendererOptions,
  voxelmap?: Systems.JSONObject
) {
  const actor = makeActor();

  function setProject(
    settings: Systems.JSONObject
  ): void {
    actor.world.context.runtimeOptions = { voxelmap: settings };
  }

  if (voxelmap) {
    setProject(voxelmap);
  }
  const renderer = new VoxelRenderer(actor, options);
  context.after(() => {
    actor.destroy();
    actor.world.sceneManager.endFrame();
  });

  return { actor, renderer, view: renderer.view, setProject };
}

describe("VoxelRenderer", () => {
  it("goes by the names its package registers", (context) => {
    const { actor, renderer } = makeRenderer(context);
    assert.ok(actor.findComponent("VoxelRenderer") === renderer);
    assert.equal(new VoxelMapDefinition().className, VoxelRenderer.name);
  });

  it("offers the occupancy of its visible layers as a field", (context) => {
    const { renderer, view } = makeRenderer(context, { document: { layers: ["Banks"] } });
    placeCube(view, "Banks", { x: -3, y: -1, z: 5 });
    placeCube(view, "Banks", { x: -1, y: 33, z: 5 });
    assert.ok(Systems.providesScalarField(renderer));
    assert.deepEqual([...renderer.fieldAt(-0.2)?.data ?? []], [0, 0, 0, 0, 255, 0, 0, 0, 0]);
    assert.equal(renderer.fieldAt(0), null);
    assert.equal(renderer.fieldAt(0, "footprint")?.width, 5);
    assert.equal(renderer.fieldAt(-1, "unknown"), null);
    view.layerVisibility.override("Banks", false);
    assert.equal(renderer.fieldAt(-1), null);
  });

  it("runs the view through the actor component lifecycle", ({ mock }) => {
    const actor = makeActor();
    const { object3D } = actor.node;
    object3D.position.set(1, 2, 3);
    const focus = new THREE.Object3D();
    focus.position.set(5, 6, 7);
    focus.updateMatrixWorld(true);
    const renderer = new VoxelRenderer(actor, { focus });
    const { view } = renderer;
    const init = mock.method(view, "init", () => void 0);
    const tick = mock.method(view, "tick", () => void 0);
    const dispose = mock.method(view, "dispose", () => void 0);
    renderer.awake();
    object3D.updateMatrixWorld(true);
    renderer.update(0.25);
    assert.equal(view.root.parent, object3D);
    assert.equal(init.mock.callCount(), 1);
    assert.deepEqual(tick.mock.calls[0].arguments, [0.25]);
    assert.deepEqual(view.focus, new THREE.Vector3(4, 4, 4));
    renderer.actor.removeComponent(renderer);
    renderer.actor.world.sceneManager.endFrame();
    assert.equal(view.root.parent, null);
    assert.equal(dispose.mock.callCount(), 1);
    assert.deepEqual([...actor.components], []);
  });

  it("follows the project layout unless one is set explicitly", (context) => {
    const inherited = makeRenderer(context, {}, { regions: "xy" });
    assert.equal(inherited.view.rendering.regions, "xy");
    inherited.setProject({ regions: "y" });
    inherited.renderer.update(0);
    assert.equal(inherited.view.rendering.regions, "y");
    const explicit = makeRenderer(context, { rendering: { regions: "off" } }, { regions: "y" });
    explicit.renderer.update(0);
    assert.equal(explicit.view.rendering.regions, "off");
    const unset = makeRenderer(context);
    unset.view.rendering.regions = "world";
    unset.renderer.update(0);
    assert.equal(unset.view.rendering.regions, "world");
  });

  it("follows the project face limit until one is set on the component", (context) => {
    const { renderer, view, setProject } = makeRenderer(context, {}, { singleDrawMaxFaces: 128 });
    assert.equal(view.rendering.singleDrawMaxFaces, 128);
    renderer.singleDrawMaxFaces = 16;
    setProject({ singleDrawMaxFaces: 256 });
    renderer.update(0);
    assert.equal(view.rendering.singleDrawMaxFaces, 16);
    renderer.singleDrawMaxFaces = "project";
    assert.equal(view.rendering.singleDrawMaxFaces, 256);
  });

  it("shades block light as the scene environment asks", (context) => {
    const { actor, renderer, view } = makeRenderer(context);
    actor.world.sceneManager.graph.environment = Systems.ENVIRONMENT_PRESETS.night;
    renderer.update(0);
    assert.equal(view.lighting.blockLightFalloff, "focused");
    assert.equal(view.lighting.shadowFill, 1);
  });

  it("disposes the document it built, not one it was given", ({ mock }) => {
    const given = new VoxelDocument();
    for (const document of [{ layers: ["Ground"] }, given]) {
      const renderer = new VoxelRenderer(makeActor(), { document });
      const dispose = mock.method(renderer.document, "dispose");
      assert.equal(renderer.view.document, renderer.document);
      assert.equal(renderer.document === given, document === given);
      assert.equal(renderer.document.world.findLayer("Ground") === undefined, document === given);
      renderer.actor.removeComponent(renderer);
      renderer.actor.world.sceneManager.endFrame();
      assert.equal(dispose.mock.callCount(), document === given ? 0 : 1);
    }
  });

  it("asks the world for frames while the view changes or rebuilds", (context) => {
    const { actor: { world }, renderer, view } = makeRenderer(context);
    let pendingRebuilds = 0;
    context.mock.getter(view, "pendingRebuilds", () => pendingRebuilds);
    const invalidate = context.mock.fn();
    world.on("invalidate", invalidate);
    assert.equal(world.animating, false);
    pendingRebuilds = 1;
    view.markAllChunksDirty("test");
    assert.equal(invalidate.mock.callCount(), 1);
    assert.equal(world.animating, true);
    renderer.actor.removeComponent(renderer);
    renderer.actor.world.sceneManager.endFrame();
    assert.equal(world.animating, false);
  });
});
