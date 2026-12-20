// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { VoxelRenderer } from "../../../src/plugins/engine/VoxelRenderer.ts";
import { VoxelDocument } from "../../../src/document/VoxelDocument.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import { makeActor } from "../../helpers/engineActor.ts";

describe("VoxelRenderer", () => {
  it("offers the occupancy of its visible layers as a field", () => {
    const renderer = new VoxelRenderer(makeActor());
    const layer = renderer.document.world.addLayer("Banks");
    layer.writeVoxelAt({ x: -3, y: -1, z: 5 }, makeVoxelEntry(1));
    layer.writeVoxelAt({ x: -1, y: 33, z: 5 }, makeVoxelEntry(1));

    assert.ok(Systems.providesScalarField(renderer));
    assert.deepEqual(
      [...renderer.fieldAt(-0.2)?.data ?? []],
      [0, 0, 0, 0, 255, 0, 0, 0, 0]
    );
    assert.equal(renderer.fieldAt(0), null);
    assert.equal(renderer.fieldAt(0, "footprint")?.width, 5);
    assert.equal(renderer.fieldAt(-1, "unknown"), null);

    renderer.view.layerVisibility.override("Banks", false);
    assert.equal(renderer.fieldAt(-1), null);
    renderer.destroy();
  });

  it("runs the view through the actor component lifecycle", (context) => {
    const actor = makeActor();
    actor.node.object3D.position.set(1, 2, 3);
    const focus = new THREE.Object3D();
    focus.position.set(5, 6, 7);
    focus.updateMatrixWorld(true);

    const renderer = new VoxelRenderer(actor, { focus });
    const init = context.mock.method(renderer.view, "init", () => void 0);
    const tick = context.mock.method(renderer.view, "tick", () => void 0);
    const dispose = context.mock.method(
      renderer.view,
      "dispose",
      () => void 0
    );

    renderer.awake();
    actor.node.object3D.updateMatrixWorld(true);
    renderer.update(0.25);

    assert.strictEqual(renderer.view.root.parent, actor.node.object3D);
    assert.strictEqual(init.mock.callCount(), 1);
    assert.deepStrictEqual(tick.mock.calls[0].arguments, [0.25]);
    assert.deepStrictEqual(renderer.view.focus, new THREE.Vector3(4, 4, 4));

    renderer.destroy();

    assert.strictEqual(renderer.view.root.parent, null);
    assert.strictEqual(dispose.mock.callCount(), 1);
    assert.strictEqual(actor.components.has(renderer), false);
  });

  it("prefers an explicit rendering layout over the project setting", () => {
    const actor = makeActor();
    actor.world.context.runtimeOptions = {
      voxelmap: {
        regions: "xy"
      }
    };

    const inherited = new VoxelRenderer(actor);
    assert.equal(inherited.view.rendering.regions, "xy");
    actor.world.context.runtimeOptions = {
      voxelmap: {
        regions: "y"
      }
    };
    inherited.update(0);
    assert.equal(inherited.view.rendering.regions, "y");
    inherited.destroy();

    const explicit = new VoxelRenderer(actor, {
      rendering: { regions: "off" }
    });
    explicit.update(0);
    assert.equal(explicit.view.rendering.regions, "off");
    explicit.destroy();
  });

  it("follows the project face limit until one is set on the component", () => {
    const actor = makeActor();
    actor.world.context.runtimeOptions = {
      voxelmap: {
        singleDrawMaxFaces: 128
      }
    };

    const renderer = new VoxelRenderer(actor);
    assert.equal(renderer.view.rendering.singleDrawMaxFaces, 128);

    renderer.singleDrawMaxFaces = 16;
    actor.world.context.runtimeOptions = {
      voxelmap: {
        singleDrawMaxFaces: 256
      }
    };
    renderer.update(0);
    assert.equal(renderer.view.rendering.singleDrawMaxFaces, 16);

    renderer.singleDrawMaxFaces = "project";
    assert.equal(renderer.view.rendering.singleDrawMaxFaces, 256);
    renderer.destroy();
  });

  it("leaves the view's own layout alone when the project sets none", () => {
    const renderer = new VoxelRenderer(makeActor());
    renderer.view.rendering.regions = "world";
    renderer.update(0);

    assert.equal(renderer.view.rendering.regions, "world");
    renderer.destroy();
  });

  it("shades block light as the scene environment asks", (context) => {
    const actor = makeActor();
    const renderer = new VoxelRenderer(actor);
    context.mock.method(renderer.view, "tick", () => void 0);

    actor.world.sceneManager.graph.environment = Systems.ENVIRONMENT_PRESETS.night;
    renderer.update(0);

    assert.strictEqual(renderer.view.lighting.blockLightFalloff, "focused");
    assert.strictEqual(renderer.view.lighting.shadowFill, 1);

    renderer.destroy();
  });

  it("builds and disposes its own document from the document options", (context) => {
    const renderer = new VoxelRenderer(makeActor(), {
      document: { layers: ["Ground"] }
    });
    const dispose = context.mock.method(renderer.document, "dispose");

    assert.ok(renderer.document.world.findLayer("Ground"));
    assert.strictEqual(renderer.view.document, renderer.document);

    renderer.destroy();

    assert.strictEqual(dispose.mock.callCount(), 1);
  });

  it("draws a given document and leaves it to its owner", (context) => {
    const document = new VoxelDocument({ layers: ["Ground"] });
    const dispose = context.mock.method(document, "dispose");
    const renderer = new VoxelRenderer(makeActor(), { document });

    assert.strictEqual(renderer.document, document);
    assert.strictEqual(renderer.view.document, document);

    renderer.destroy();

    assert.strictEqual(dispose.mock.callCount(), 0);
  });

  it("asks the world for frames while the view changes or rebuilds", (context) => {
    const actor = makeActor();
    const { world } = actor;
    const renderer = new VoxelRenderer(actor, {
      document: { layers: ["Ground"] }
    });
    let pendingRebuilds = 0;
    context.mock.getter(renderer.view, "pendingRebuilds", () => pendingRebuilds);
    const invalidate = context.mock.fn();
    world.on("invalidate", invalidate);
    assert.strictEqual(world.animating, false);

    pendingRebuilds = 1;
    renderer.view.markAllChunksDirty("test");
    assert.strictEqual(invalidate.mock.callCount(), 1);
    assert.strictEqual(world.animating, true);

    renderer.destroy();
    assert.strictEqual(world.animating, false);
  });
});
