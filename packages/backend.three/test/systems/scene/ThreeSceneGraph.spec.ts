// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  Actor,
  LayerMask,
  RenderHints
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { fakeWorld } from "../../helpers/world/fakeWorld.ts";
import {
  ThreeSceneGraph,
  findActor
} from "../../../src/scene/ThreeSceneGraph.ts";
import { createInstance } from "../../helpers/scene/sceneInstance.ts";
import {
  createActorFile,
  createComponentFile
} from "../../helpers/scene/sceneFile.ts";

function createWorld() {
  const world = fakeWorld() as any;

  return {
    world,
    createActor(name: string, parent: Actor | null = null) {
      return new Actor(world, { name, parent });
    }
  };
}

function worldPosition(
  object: THREE.Object3D
): number[] {
  object.updateWorldMatrix(true, false);

  return object
    .getWorldPosition(new THREE.Vector3())
    .toArray()
    .map((value) => (Math.round(value * 1e6) / 1e6) + 0);
}

describe("Systems.ThreeSceneGraph", () => {
  test("mirrors the actor hierarchy, name and visibility", () => {
    const { world, createActor } = createWorld();
    const parent = createActor("parent");
    const child = createActor("child", parent);
    const other = createActor("other");

    child.name = "renamed";
    child.transform.visible = false;
    child.reparent(other);

    assert.strictEqual(child.node.object3D.parent, other.node.object3D);
    assert.strictEqual(child.node.object3D.name, "renamed");
    assert.strictEqual(child.node.object3D.visible, false);

    child.reparent(null);

    assert.strictEqual(child.node.object3D.parent, world.sceneManager.graph.scene);
  });

  test("puts every object of an actor on its layers, but not nested actors", () => {
    const { world, createActor } = createWorld();
    const parent = new Actor(world, {
      name: "parent",
      layers: LayerMask.from([3])
    });
    const mesh = new THREE.Mesh();
    parent.node.object3D.add(mesh);
    const child = createActor("child", parent);

    assert.strictEqual(parent.node.object3D.layers.mask, 0b1000);
    assert.strictEqual(mesh.layers.mask, 0b1000);
    assert.strictEqual(child.node.object3D.layers.mask, LayerMask.DEFAULT.bits);
  });

  test("puts objects added later on the actor's layers, at any depth", () => {
    const { createActor } = createWorld();
    const actor = createActor("actor");
    const group = new THREE.Group();
    actor.node.object3D.add(group);

    actor.layers = LayerMask.from([1, 4]);
    const nested = new THREE.Mesh();
    group.add(nested);

    assert.strictEqual(group.layers.mask, 0b10010);
    assert.strictEqual(nested.layers.mask, 0b10010);
  });

  test("moves an actor's objects back to the default layer", () => {
    const { createActor } = createWorld();
    const actor = createActor("actor");
    const mesh = new THREE.Mesh();
    actor.node.object3D.add(mesh);
    actor.layers = LayerMask.from([2]);

    actor.layers = LayerMask.DEFAULT;
    const added = new THREE.Mesh();
    added.layers.set(5);
    actor.node.object3D.add(added);

    assert.strictEqual(mesh.layers.mask, LayerMask.DEFAULT.bits);
    assert.strictEqual(added.layers.mask, 0b100000);
  });

  test("puts an object removed from a layered actor back on the default layer", () => {
    const { createActor } = createWorld();
    const actor = createActor("actor");
    actor.layers = LayerMask.from([2]);
    const mesh = new THREE.Mesh();
    actor.node.object3D.add(mesh);

    mesh.removeFromParent();

    assert.strictEqual(mesh.layers.mask, LayerMask.DEFAULT.bits);
  });

  test("places a node where the engine transform puts the actor", () => {
    const { createActor } = createWorld();
    const parent = createActor("parent");
    parent.transform.local.position = { x: 10, y: 0, z: 0 };
    parent.transform.local.eulerAngles = new THREE.Euler(0, Math.PI / 2, 0);
    const child = createActor("child", parent);
    child.transform.local.position = { x: 0, y: 0, z: -2 };

    child.reparent(null);

    assert.deepEqual(
      worldPosition(child.node.object3D),
      Object.values(child.transform.global.position).map((value) => (Math.round(value * 1e6) / 1e6) + 0)
    );
    assert.deepEqual(worldPosition(child.node.object3D), [8, 0, 0]);
  });

  test("seats an anchored actor in a socket so its node keeps the local pose", () => {
    const { instance } = createInstance("edit", { graph: new ThreeSceneGraph() });
    instance.add([
      createActorFile("map", {
        transform: {
          position: { x: 100, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 }
        },
        components: [createComponentFile("markers", "Markers", { spawn: 5 })]
      }),
      createActorFile("hero", {
        parentId: "map",
        anchor: { component: "markers", key: "spawn" }
      })
    ]);
    const hero = instance.actor("hero");
    assert.ok(hero);
    const socket = hero.node.object3D.parent;
    assert.ok(socket);

    const mapActor = instance.actor("map");
    assert.ok(mapActor);
    assert.strictEqual(socket.parent, mapActor.node.object3D);
    assert.deepEqual(hero.node.object3D.position.toArray(), [0, 0, 0]);
    assert.deepEqual(worldPosition(hero.node.object3D), [105, 0, 0]);

    hero.reparent(null);

    assert.strictEqual(hero.node.object3D.parent, mapActor.world.sceneManager.graph.scene);
    assert.strictEqual(socket.parent, null);
  });

  test("places root actors on the scene and takes them off once destroyed", () => {
    const { world, createActor } = createWorld();
    const actor = createActor("root");
    const child = createActor("child", actor);

    assert.deepStrictEqual(world.sceneManager.graph.scene.children, [actor.node.object3D]);
    assert.strictEqual(child.node.object3D.parent, actor.node.object3D);

    actor.destroy();

    assert.deepStrictEqual(world.sceneManager.graph.scene.children, []);
    assert.strictEqual(world.sceneManager.actors.has(child), false);
  });

  test("finds the actor owning a nested three object", () => {
    const { createActor } = createWorld();
    const actor = createActor("owner");
    const mesh = new THREE.Object3D();
    actor.node.object3D.add(mesh);

    assert.strictEqual(findActor(mesh), actor);
    assert.strictEqual(findActor(new THREE.Object3D()), null);
  });

  test("removes destroyed actors and loose objects but keeps survivors when cleared", () => {
    const { world, createActor } = createWorld();
    const kept = createActor("kept");
    kept.persistent = true;
    createActor("dropped");
    world.sceneManager.graph.scene.add(new THREE.Object3D());

    world.sceneManager.actors.clear();

    assert.deepEqual(world.sceneManager.graph.scene.children, [kept.node.object3D]);
  });
});

describe("Systems.ThreeSceneGraph render hints", () => {
  test("keeps a static actor matrix until its transform is written", () => {
    const { world } = createWorld();
    const actor = new Actor(world, {
      name: "wall",
      render: new RenderHints(true, false)
    });
    const { object3D } = actor.node;

    object3D.position.x = 4;
    world.sceneManager.graph.scene.updateMatrixWorld();
    assert.equal(object3D.matrixAutoUpdate, false);
    assert.deepEqual(worldPosition(object3D), [0, 0, 0]);

    actor.transform.local.position = { x: 2, y: 0, z: 0 };
    world.sceneManager.graph.scene.updateMatrixWorld();
    assert.deepEqual(worldPosition(object3D), [2, 0, 0]);
  });

  test("batches the meshes of batch-hinted actors only, until it is disposed", () => {
    const { world } = createWorld();
    const graph = world.sceneManager.graph as ThreeSceneGraph;
    const material = new THREE.MeshStandardMaterial();
    const geometry = new THREE.BoxGeometry();
    const batched = new RenderHints(false, true);
    const meshes = ["a", "b"].map((name) => {
      const actor = new Actor(world, { name, render: batched });
      const mesh = new THREE.Mesh(geometry, material);
      actor.node.object3D.add(mesh);

      return mesh;
    });
    const plain = new Actor(world, { name: "plain" });
    const unbatched = new THREE.Mesh(geometry, material);
    plain.node.object3D.add(unbatched);

    graph.batches.sync();

    assert.equal(graph.batches.batchedCount, 2);
    assert.equal(unbatched.visible, true);
    assert.deepEqual(meshes.map(({ visible }) => visible), [false, false]);

    graph.dispose();

    assert.equal(graph.batches.batchedCount, 0);
    assert.deepEqual(meshes.map(({ visible }) => visible), [true, true]);
  });
});
