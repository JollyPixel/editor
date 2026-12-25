// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  ComponentChange,
  SceneDocument,
  SceneTransform
} from "@jolly-pixel/asset.scene/client";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  assertClose,
  at,
  component,
  mapLevel,
  takeSnapshot,
  SPAWN
} from "../helpers/levels.ts";
import {
  createProbeBinding,
  Probe
} from "../helpers/probeComponents.ts";
import { createSceneBinding } from "../helpers/sceneBinding.ts";

// CONSTANTS
const kChange = new ComponentChange({ data: { label: "b" } });

function rootLevel() {
  const document = new SceneDocument();
  document.addActor({ id: "root", name: "Root", transform: { position: at(1, 2, 3) } });
  document.addActor({
    id: "child",
    name: "Child",
    parentId: "root",
    components: [
      component("patched", "Patched", { label: "a" }),
      component("rebuilt", "Rebuilt", { label: "a" })
    ]
  });

  return document;
}

describe("SceneBinding", () => {
  test("builds the document's actors under their parents with their components", () => {
    const document = rootLevel();
    const { binding, environments } = createProbeBinding(document);

    const root = binding.actor("root");
    assert.ok(root);
    assert.strictEqual(binding.actor("child")?.parent, root);
    assert.deepEqual(root.transform.local.position, at(1, 2, 3));
    assert.strictEqual((binding.component("patched") as Probe).label, "a");
    assert.deepEqual(environments, [document.tree.environment]);
  });

  test("puts an actor on the layers of the document, and back on the default one", () => {
    const document = rootLevel();
    const { binding } = createProbeBinding(document);

    for (const layers of [0b1010, 1]) {
      document.changeLayers("root", layers);
      assert.strictEqual(binding.actor("root")?.layers.bits, layers);
    }
  });

  test("builds an added subtree under its parent and forgets a removed one", () => {
    const document = rootLevel();
    const { binding, world } = createProbeBinding(document);

    document.addActor({
      id: "added",
      name: "Added",
      parentId: "root",
      components: [component("probe", "Patched")]
    });
    const added = binding.actor("added");
    assert.ok(added);
    assert.strictEqual(added.parent, binding.actor("root"));
    assert.notStrictEqual(binding.component("probe"), null);

    document.remove("root");
    assert.deepEqual(["root", "added"].map((id) => binding.actor(id)), [null, null]);
    assert.strictEqual(binding.component("probe"), null);
    assert.deepEqual(world.sceneManager.tree.children, []);
  });

  test("patches a component through apply, rebuilds one without it, and reports builds and drops", () => {
    const document = rootLevel();
    const { binding } = createProbeBinding(document);
    const patched = binding.component("patched");
    const rebuilt = binding.component("rebuilt");
    const live = new Set(Array.from(binding.components(), (built) => built.component));
    binding.on("componentBuilt", (built) => {
      assert.strictEqual(built.actorId, "child");
      live.add(built.component);
    });
    binding.on("componentDropped", (dropped) => live.delete(dropped));

    document.changeComponent("patched", kChange);
    document.changeComponent("rebuilt", kChange);

    assert.strictEqual(binding.component("patched"), patched);
    assert.strictEqual((patched as Probe).label, "b");
    assert.notStrictEqual(binding.component("rebuilt"), rebuilt);
    assert.strictEqual((binding.component("rebuilt") as Probe).label, "b");
    assert.ok(rebuilt?.pendingForDestruction);
    assert.deepEqual([...live], [patched, binding.component("rebuilt")]);

    document.removeComponent("patched");
    assert.deepEqual([...live], [binding.component("rebuilt")]);
    document.remove("root");
    assert.deepEqual([...live], []);
  });

  test("reparents a moved actor, onto its anchor if any, and writes the transform the move carries", () => {
    const document = mapLevel();
    document.addActor({ id: "coin", name: "Coin" });
    const { binding } = createProbeBinding(document);
    const coin = binding.actor("coin");
    assert.ok(coin);

    document.move("coin", { parentId: "island", anchor: SPAWN }, {
      transform: SceneTransform.create({ position: at(0, 1) })
    });
    assert.strictEqual(coin.parent, binding.actor("island"));
    assertClose(coin.transform.global.position, at(5, 1));
    assert.deepEqual(Array.from(binding.anchors("island"), ({ anchor }) => anchor.label), ["Spawn"]);

    document.move("coin", { parentId: null }, {
      transform: SceneTransform.create({ position: at(4), rotation: at(0, 90) })
    });
    assert.strictEqual(coin.parent, null);
    assert.deepEqual(coin.transform.local.position, at(4));
    assertClose(coin.transform.local.eulerAngles, at(0, Number((Math.PI / 2).toFixed(6))));
  });

  test("rebuilds every actor and the environment when the document resets, until disposed", () => {
    const document = rootLevel();
    const { binding, world, environments } = createProbeBinding(document);
    const environment = { id: "foggy", kind: "environment" } as const;
    const other = new SceneDocument();
    other.addActor({ id: "fresh", name: "Fresh", visible: false });

    document.load(takeSnapshot(other, environment));

    const fresh = binding.actor("fresh");
    assert.strictEqual(binding.actor("root"), null);
    assert.deepEqual(world.sceneManager.tree.children, [fresh]);
    assert.strictEqual(fresh?.transform.visible, false);
    assert.deepEqual(environments.at(-1), environment);

    binding.dispose();
    document.addActor({ id: "late", name: "Late" });
    assert.deepEqual(["fresh", "late"].map((id) => binding.actor(id)), [null, null]);
  });

  test("finds the actor that owns a nested object or, until released, an outside pick target", () => {
    const { binding } = createProbeBinding(rootLevel());
    const mesh = new THREE.Object3D();
    binding.actor("child")?.node.object3D.add(mesh);
    const marker = new THREE.Group().add(new THREE.Object3D());

    const release = binding.addPickTarget(marker, "root");
    assert.deepEqual(
      [mesh, marker.children[0], new THREE.Object3D()].map((object) => binding.findActorId(object)),
      ["child", "root", null]
    );

    release();
    assert.strictEqual(binding.findActorId(marker.children[0]), null);
  });

  test("rebuilds only the components whose slots reference a refreshed asset, or that waited for it", () => {
    const loaded = new Set(["lava"]);
    const document = new SceneDocument();
    document.addActor({
      name: "Pool",
      components: ["water", "lava"].map(
        (id) => component(id, "Model", { label: id }, { model: { kind: "model", id } })
      )
    });
    const { binding } = createSceneBinding(document, new Systems.ComponentDefinitions().register({
      type: "Model",
      parse: ({ label }) => String(label),
      create: (actor, label) => (loaded.has(label) ? actor.addComponentAndGet(Probe, { label }) : null)
    }));
    const lava = binding.component("lava");
    let changes = 0;
    binding.subscribe("actorsChange", () => changes++);
    assert.strictEqual(binding.component("water"), null);

    loaded.add("water");
    binding.refreshAsset("water");
    binding.refreshAsset("unused");
    assert.strictEqual((binding.component("water") as Probe).label, "water");
    assert.strictEqual(binding.component("lava"), lava);
    assert.equal(changes, 1);

    binding.refreshAsset("lava");
    assert.notStrictEqual(binding.component("lava"), lava);
  });
});

describe("SceneBinding folders", () => {
  function folderLevel() {
    const document = rootLevel();
    document.addFolder({ id: "props", name: "Props", parentId: "root" });
    document.addFolder({ id: "rocks", name: "Rocks", parentId: "props" });
    document.addActor({ id: "rock", name: "Rock", parentId: "rocks" });

    return { document, ...createProbeBinding(document) };
  }

  test("builds a folder's actors under the actor holding it, moves them and drops them with it", () => {
    const { document, binding } = folderLevel();
    const rock = binding.actor("rock");
    assert.ok(rock);
    assert.strictEqual(binding.actor("props"), null);
    assert.strictEqual(rock.parent, binding.actor("root"));

    document.moveFolder("rocks", "child");
    assert.strictEqual(rock.parent, binding.actor("child"));

    document.remove("rocks");
    assert.strictEqual(binding.actor("rock"), null);
  });

  test("hides the actors of a hidden folder in the editor and keeps them visible in the document", () => {
    const { document, binding } = folderLevel();

    for (const visible of [false, true]) {
      document.changeVisibility("props", visible);
      assert.equal(binding.actor("rock")?.transform.visible, visible);
      assert.equal(document.tree.actor("rock")?.visible, true);
    }
  });
});
