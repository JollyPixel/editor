// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  ActorComponent,
  LayerMask,
  RenderHints,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { findActor } from "../../../src/scene/ThreeSceneGraph.ts";
import { createTestWorld } from "../../helpers/scene/testWorld.ts";

function setup() {
  const world = createTestWorld();
  const { graph } = world.sceneManager;

  return { world, graph, scene: graph.scene };
}

function worldPosition(
  object: THREE.Object3D
): number[] {
  return object
    .getWorldPosition(new THREE.Vector3())
    .toArray()
    .map((value) => (Math.round(value * 1e6) / 1e6) + 0);
}

function layerMasks(
  ...objects: THREE.Object3D[]
): number[] {
  return objects.map(({ layers }) => layers.mask);
}

describe("Systems.ThreeSceneGraph", () => {
  test("mirrors the actor hierarchy, name and visibility until destroyed", () => {
    const { world, scene } = setup();
    const parent = world.createActor("parent");
    const child = world.createActor("child", { parent });
    const { object3D } = child.node;
    assert.deepStrictEqual(scene.children, [parent.node.object3D]);
    assert.strictEqual(object3D.parent, parent.node.object3D);

    child.name = "renamed";
    child.transform.visible = false;
    child.reparent(null);
    assert.deepStrictEqual([object3D.name, object3D.visible], ["renamed", false]);
    assert.deepStrictEqual(scene.children, [parent.node.object3D, object3D]);

    child.reparent(parent);
    parent.destroy();
    world.sceneManager.endFrame();
    assert.deepStrictEqual(scene.children, []);
    assert.strictEqual(world.sceneManager.actors.has(child), false);
  });

  test("removes destroyed actors and loose objects but keeps survivors when cleared", () => {
    const { world, scene } = setup();
    const kept = world.createActor("kept", { persistent: true });
    world.createActor("dropped");
    scene.add(new THREE.Object3D());
    world.sceneManager.actors.clear();

    assert.deepEqual(scene.children, [kept.node.object3D]);
  });

  test("puts every object of an actor on its layers, but not nested actors", () => {
    const { world } = setup();
    const actor = world.createActor("actor", { layers: LayerMask.from([3]) });
    const { object3D } = actor.node;
    const group = new THREE.Group();
    const nested = new THREE.Mesh();
    object3D.add(group);
    group.add(nested);
    const child = world.createActor("child", { parent: actor });
    assert.deepEqual(layerMasks(object3D, group, nested, child.node.object3D), [8, 8, 8, 1]);

    actor.layers = LayerMask.from([1, 4]);
    assert.deepEqual(layerMasks(object3D, group, nested, child.node.object3D), [18, 18, 18, 1]);

    group.removeFromParent();
    assert.deepEqual(layerMasks(group, nested), [1, 1]);
    const late = new THREE.Mesh();
    group.add(late);
    assert.deepEqual(layerMasks(late), [1]);
  });

  test("leaves the layers of added objects alone on the default layer", () => {
    const { world } = setup();
    const actor = world.createActor("actor", { layers: LayerMask.from([2]) });
    const mesh = new THREE.Mesh();
    actor.node.object3D.add(mesh);
    actor.layers = LayerMask.DEFAULT;
    const added = new THREE.Mesh();
    added.layers.set(5);
    actor.node.object3D.add(added);

    assert.deepEqual(layerMasks(mesh, added), [1, 0b100000]);
  });

  test("places a node where the engine transform puts the actor", () => {
    const { world } = setup();
    const parent = world.createActor("parent");
    parent.transform.local.position = { x: 10, y: 0, z: 0 };
    parent.transform.local.eulerAngles = new THREE.Euler(0, Math.PI / 2, 0);
    const child = world.createActor("child", { parent });
    child.transform.local.position = { x: 0, y: 0, z: -2 };
    assert.deepEqual(worldPosition(child.node.object3D), [8, 0, 0]);
    child.reparent(null);

    assert.deepEqual(worldPosition(child.node.object3D), [8, 0, 0]);
    assert.ok(new THREE.Vector3(8, 0, 0).distanceTo(child.transform.global.position) < 1e-6);
  });

  test("seats an anchored actor in a socket so its node keeps the local pose", () => {
    const { world, scene } = setup();
    const pose = {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 }
    };
    const spawn = {
      key: "spawn",
      label: "spawn",
      kind: "marker",
      pose: { ...pose, position: { x: 5, y: 0, z: 0 } }
    };
    const instance = new Systems.SceneInstance({
      world: world as any,
      mode: "edit",
      components: new Systems.ComponentDefinitions().register({
        type: "Markers",
        parse: (data) => data,
        create: (actor) => new ActorComponent({ actor, typeName: "Markers" }),
        anchors: () => {
          return { list: () => [spawn], subscribe: () => () => undefined };
        }
      }),
      assets: { resolve: () => null }
    });
    const file = {
      parentId: null,
      visible: true,
      transform: { ...pose, scale: { x: 1, y: 1, z: 1 } },
      components: []
    };
    instance.add([
      {
        ...file,
        id: "map",
        name: "map",
        transform: { ...file.transform, position: { x: 100, y: 0, z: 0 } },
        components: [{ id: "markers", type: "Markers", data: {}, assets: {} }]
      },
      { ...file, id: "hero", name: "hero", parentId: "map", anchor: { component: "markers", key: "spawn" } }
    ]);
    const hero = instance.actor("hero");
    assert.ok(hero);
    const { object3D } = hero.node;
    const socket = object3D.parent;

    assert.ok(socket);
    assert.strictEqual(socket.parent, instance.actor("map")?.node.object3D);
    assert.deepEqual(object3D.position.toArray(), [0, 0, 0]);
    assert.deepEqual(worldPosition(object3D), [105, 0, 0]);
    hero.reparent(null);
    assert.strictEqual(object3D.parent, scene);
    assert.strictEqual(socket.parent, null);
  });

  test("unseats a node under the parent its socket has", () => {
    const { world } = setup();
    const parent = world.createActor("parent").node;
    const child = world.createActor("child").node;
    child.attach(parent);
    child.seat([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1]);
    const socket = child.object3D.parent;
    assert.deepEqual(worldPosition(child.object3D), [5, 0, 0]);

    child.seat(null);
    assert.strictEqual(child.object3D.parent, parent.object3D);
    assert.strictEqual(socket?.parent, null);
    assert.throws(() => child.attach({} as Systems.ActorNode), /not a ThreeActorNode/);
  });

  test("finds the actor owning a nested three object", () => {
    const actor = setup().world.createActor("owner");
    const mesh = new THREE.Object3D();
    actor.node.object3D.add(mesh);

    assert.strictEqual(findActor(mesh), actor);
    assert.strictEqual(findActor(new THREE.Object3D()), null);
  });

  test("keeps a static actor matrix until its transform is written", () => {
    const { world, scene } = setup();
    const actor = world.createActor("wall", { render: new RenderHints(true, false) });
    const { object3D } = actor.node;
    object3D.position.x = 4;
    scene.updateMatrixWorld();
    assert.equal(object3D.matrixAutoUpdate, false);
    assert.deepEqual(worldPosition(object3D), [0, 0, 0]);

    actor.transform.local.position = { x: 2, y: 0, z: 0 };
    scene.updateMatrixWorld();
    assert.deepEqual(worldPosition(object3D), [2, 0, 0]);
  });

  test("batches the meshes of batch-hinted actors only, until it is disposed", () => {
    const { world, graph } = setup();
    const material = new THREE.MeshStandardMaterial();
    const geometry = new THREE.BoxGeometry();
    const meshes = [true, true, false].map((batched) => {
      const actor = world.createActor("tile", { render: new RenderHints(false, batched) });
      const mesh = new THREE.Mesh(geometry, material);
      actor.node.object3D.add(mesh);

      return mesh;
    });
    function visible(): boolean[] {
      return meshes.map((mesh) => mesh.visible);
    }
    graph.batches.sync();
    graph.prune(meshes.map(({ parent }) => findActor(parent)?.node).filter((node) => node !== undefined));
    assert.strictEqual(graph.batches.root.parent, graph.scene);
    assert.equal(graph.batches.batchedCount, 2);
    assert.deepEqual(visible(), [false, false, true]);

    graph.dispose();
    assert.equal(graph.batches.batchedCount, 0);
    assert.deepEqual(visible(), [true, true, true]);
  });
});
