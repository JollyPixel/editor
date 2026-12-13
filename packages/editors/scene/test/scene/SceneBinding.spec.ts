// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  ComponentChange,
  SceneDocument,
  type SceneEnvironmentJSON
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  createProbeBinding,
  Probe
} from "../helpers/probeComponents.ts";

describe("SceneBinding", () => {
  test("builds the document's actors under their parents with their components", () => {
    const document = new SceneDocument();
    const rootId = document.addActor({
      name: "Root",
      transform: { position: { x: 1, y: 2, z: 3 } }
    });
    assert.ok(rootId !== null);
    const childId = document.addActor({
      name: "Child",
      parentId: rootId,
      components: [{ id: "probe", type: "Patched", data: { label: "sun" }, assets: {} }]
    });
    assert.ok(childId !== null);

    const { binding, environments } = createProbeBinding(document);

    const root = binding.actor(rootId);
    assert.ok(root);
    const child = binding.actor(childId);
    assert.ok(child);
    assert.strictEqual(child.parent, root);
    assert.deepEqual(root.transform.local.position, { x: 1, y: 2, z: 3 });
    assert.strictEqual((binding.component("probe") as Probe).label, "sun");
    assert.deepEqual(environments, [document.tree.environment]);
  });

  test("puts an actor on the layers of the document, and back on the default one", () => {
    const document = new SceneDocument();
    const id = document.addActor({ name: "Hud" });
    assert.ok(id !== null);
    const { binding } = createProbeBinding(document);

    document.changeLayers(id, 0b1010);
    const actor = binding.actor(id);
    assert.ok(actor);
    const moved = [...actor.layers.layers()];
    document.changeLayers(id, 1);

    assert.deepEqual(moved, [1, 3]);
    assert.strictEqual(binding.actor(id)?.layers.bits, 1);
  });

  test("builds an added subtree under its parent and forgets a removed one", () => {
    const document = new SceneDocument();
    const rootId = document.addActor({ name: "Root" });
    assert.ok(rootId !== null);
    const { binding, sceneManager } = createProbeBinding(document);

    const addedId = document.addActor({
      name: "Added",
      parentId: rootId,
      components: [{ id: "probe", type: "Patched", data: {}, assets: {} }]
    });
    assert.ok(addedId !== null);
    const added = binding.actor(addedId);
    assert.ok(added);
    assert.strictEqual(added.parent, binding.actor(rootId));

    document.remove(rootId);

    assert.strictEqual(binding.actor(rootId), null);
    assert.strictEqual(binding.actor(addedId), null);
    assert.strictEqual(binding.component("probe"), null);
    assert.deepEqual(sceneManager.tree.children, []);
  });

  test("patches a component through apply and rebuilds one whose definition has none", () => {
    const document = new SceneDocument();
    document.addActor({
      name: "Actor",
      components: [
        { id: "patched", type: "Patched", data: { label: "a" }, assets: {} },
        { id: "rebuilt", type: "Rebuilt", data: { label: "a" }, assets: {} }
      ]
    });
    const { binding } = createProbeBinding(document);
    const patched = binding.component("patched");
    const rebuilt = binding.component("rebuilt");

    document.changeComponent("patched", new ComponentChange({ data: { label: "b" } }));
    document.changeComponent("rebuilt", new ComponentChange({ data: { label: "b" } }));

    assert.strictEqual(binding.component("patched"), patched);
    assert.strictEqual((patched as Probe).label, "b");
    assert.notStrictEqual(binding.component("rebuilt"), rebuilt);
    assert.strictEqual((binding.component("rebuilt") as Probe).label, "b");
    assert.ok(rebuilt?.pendingForDestruction);
  });

  test("reparents a moved actor and writes the transform the move carries", () => {
    const document = new SceneDocument();
    const rootId = document.addActor({ name: "Root" });
    assert.ok(rootId !== null);
    const childId = document.addActor({ name: "Child", parentId: rootId });
    assert.ok(childId !== null);
    const { binding } = createProbeBinding(document);

    document.move(childId, { parentId: null }, {
      transform: {
        position: { x: 4, y: 0, z: 0 },
        rotation: { x: 0, y: 90, z: 0 },
        scale: { x: 1, y: 1, z: 1 }
      }
    });

    const child = binding.actor(childId);
    assert.ok(child);
    assert.strictEqual(child.parent, null);
    assert.deepEqual(child.transform.local.position, { x: 4, y: 0, z: 0 });
    assert.ok(Math.abs(child.transform.local.eulerAngles.y - (Math.PI / 2)) < 1e-9);
  });

  test("moves an actor onto the anchor a move names and lists its owner's anchors", () => {
    const document = new SceneDocument();
    const mapId = document.addActor({
      name: "Map",
      components: [{ id: "map", type: "Anchored", data: {}, assets: {} }]
    });
    assert.ok(mapId !== null);
    const coinId = document.addActor({ name: "Coin" });
    assert.ok(coinId !== null);
    const { binding } = createProbeBinding(document);

    document.move(coinId, {
      parentId: mapId,
      anchor: { component: "map", key: "object:spawn" }
    }, {
      transform: {
        position: { x: 0, y: 1, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 }
      }
    });

    const coin = binding.actor(coinId);
    assert.ok(coin);
    assert.strictEqual(coin.parent, binding.actor(mapId));
    assert.deepEqual(coin.transform.global.position, { x: 5, y: 1, z: 0 });
    assert.deepEqual([...binding.anchors(mapId)].map(({ anchor }) => anchor.label), ["Spawn"]);
  });

  test("rebuilds every actor and the environment when the document resets", () => {
    const document = new SceneDocument();
    const oldId = document.addActor({ name: "Old" });
    assert.ok(oldId !== null);
    const { binding, sceneManager, environments } = createProbeBinding(document);
    const foggy: SceneEnvironmentJSON = {
      id: "foggy",
      kind: "environment"
    };

    document.load({
      environment: foggy,
      nodes: [
        {
          id: "fresh",
          name: "Fresh",
          parentId: null,
          visible: false,
          transform: {
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 }
          },
          components: []
        }
      ]
    });

    const fresh = binding.actor("fresh");
    assert.ok(fresh);
    assert.strictEqual(binding.actor(oldId), null);
    assert.deepEqual(sceneManager.tree.children, [fresh]);
    assert.strictEqual(fresh.transform.visible, false);
    assert.deepEqual(environments.at(-1), foggy);
  });

  test("finds the actor that owns a nested object", () => {
    const document = new SceneDocument();
    const actorId = document.addActor({ name: "Actor" });
    assert.ok(actorId !== null);
    const { binding } = createProbeBinding(document);
    const mesh = new THREE.Object3D();
    const actor = binding.actor(actorId);
    assert.ok(actor);
    actor.node.object3D.add(mesh);

    assert.strictEqual(binding.findActorId(mesh), actorId);
    assert.strictEqual(binding.findActorId(new THREE.Object3D()), null);
  });

  test("resolves an outside pick target to its actor until it is released", () => {
    const document = new SceneDocument();
    const actorId = document.addActor({ name: "Actor" });
    assert.ok(actorId !== null);
    const { binding } = createProbeBinding(document);
    const marker = new THREE.Group();
    marker.add(new THREE.Object3D());

    const release = binding.addPickTarget(marker, actorId);
    assert.strictEqual(binding.findActorId(marker.children[0]), actorId);

    release();
    assert.strictEqual(binding.findActorId(marker.children[0]), null);
  });

  test("reports each component it builds and drops, across a rebuild and a removal", () => {
    const document = new SceneDocument();
    const actorId = document.addActor({
      name: "Actor",
      components: [{ id: "rebuilt", type: "Rebuilt", data: {}, assets: {} }]
    });
    assert.ok(actorId !== null);
    const { binding } = createProbeBinding(document);
    const live = new Set([...binding.components()].map(({ component }) => component));
    binding.on("componentBuilt", ({ component, actorId: ownerId }) => {
      assert.strictEqual(ownerId, actorId);
      live.add(component);
    });
    binding.on("componentDropped", (component) => live.delete(component));

    document.changeComponent("rebuilt", new ComponentChange({ data: { label: "b" } }));
    assert.deepEqual([...live], [binding.component("rebuilt")]);

    document.remove(actorId);
    assert.deepEqual([...live], []);
  });
});
