// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Mat4 } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  type Actor,
  ActorComponent,
  LayerMask
} from "../src/index.ts";
import { HeadlessWorld } from "../src/systems/HeadlessWorld.ts";
import { HeadlessSceneGraph } from "../src/systems/scene/HeadlessSceneGraph.ts";
import { DETACHED_ACTOR_NODE } from "../src/systems/scene/SceneGraph.ts";
import { Probe } from "./helpers/actor/probe.ts";

class Health extends ActorComponent {
  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Health" });
  }
}
class Shield extends Health {}
class Weapon extends ActorComponent {
  updates = 0;

  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Weapon" });
  }

  update() {
    this.updates++;
  }
}

function createFamily() {
  const world = new HeadlessWorld();
  const root = world.createActor("root");
  const arm = world.createActor("arm", { parent: root });
  const hand = world.createActor("hand", { parent: arm });

  return { world, root, arm, hand };
}

describe("Actor lifecycle", () => {
  test("goes from alive to pending to destroyed with its descendants, only once", () => {
    const { world, root, arm, hand } = createFamily();
    const torn: string[] = [];
    for (const name of ["first", "second", "third"]) {
      root.addComponentAndGet(Health).addTeardown(() => torn.push(name));
    }
    function statuses() {
      return [root, arm, hand].map(({ status }) => status);
    }
    assert.deepEqual(statuses(), ["alive", "alive", "alive"]);
    root.markDestructionPending();
    assert.deepEqual(statuses(), ["pending", "pending", "pending"]);
    root.destroy();
    root.destroy();
    root.markDestructionPending();
    assert.deepEqual(statuses(), ["destroyed", "destroyed", "destroyed"]);
    assert.deepEqual(torn, ["third", "second", "first"]);
    assert.deepEqual([...root.components], []);
    assert.deepEqual(world.sceneManager.tree.children, []);
  });

  test("awakes the components added while it awakes", () => {
    const actor = new HeadlessWorld().createActor("hero");
    const log: string[] = [];
    actor.addComponent(Probe, {
      log,
      on: { awake: () => actor.addComponent(Probe, { log, label: "second" }) }
    });
    actor.awake();
    assert.deepEqual(log, ["hero.awake", "second.awake"]);
  });

  test("runs the hooks its updating components have until it is pending", () => {
    const world = new HeadlessWorld();
    const actor = world.createActor("hero");
    const probe = actor.addComponentAndGet(Probe);
    const paused = actor.addComponentAndGet(Probe);
    const weapon = actor.addComponentAndGet(Weapon);
    world.sceneManager.beginFrame();
    paused.needUpdate = false;
    actor.fixedUpdate(0);
    assert.equal(weapon.updates, 0);
    actor.update(0);
    actor.markDestructionPending();
    actor.fixedUpdate(0);
    actor.update(0);
    assert.equal(weapon.updates, 1);
    assert.deepEqual(probe.log, ["hero.awake", "hero.start", "hero.fixedUpdate", "hero.update"]);
    assert.deepEqual(paused.log, ["hero.awake", "hero.start"]);
  });

  test("refuses a parent that is pending, and to move once pending", () => {
    const { world, root, arm, hand } = createFamily();
    arm.markDestructionPending();
    assert.throws(() => world.createActor("late", { parent: arm }), /pending for destruction/);
    assert.throws(() => root.reparent(arm), /to destroyed actor/);
    assert.throws(() => hand.reparent(root), /Cannot reparent destroyed actor/);
  });
});

describe("Actor components", () => {
  test("are found by class, base class or type name, in order, until pending", () => {
    const actor = new HeadlessWorld().createActor("hero");
    assert.equal(actor.findComponent(Health), null);
    assert.deepEqual([...actor.findComponents(Health)], []);
    const health = actor.addComponentAndGet(Health);
    const shield = actor.addComponentAndGet(Shield);
    const weapon = actor.addComponentAndGet(Weapon);
    assert.equal(actor.findComponent(Health), health);
    assert.equal(actor.findComponent("Weapon"), weapon);
    assert.deepEqual([...actor.findComponents(Health)], [health, shield]);
    assert.deepEqual([...actor.findComponents(Shield)], [shield]);
    health.markDestructionPending();
    assert.equal(actor.findComponent(Health), shield);
    assert.deepEqual([...actor.findComponents(Health)], [shield]);
    shield.markDestructionPending();
    assert.equal(actor.hasComponent(Health), false);
    assert.equal(actor.hasComponent("Health"), false);
    assert.equal(actor.hasComponent(Weapon), true);
  });

  test("are removed once, by their own actor, at the end of the frame", () => {
    const { world, root, arm } = createFamily();
    const health = root.addComponentAndGet(Health);
    root.addComponent(Weapon);
    assert.equal(arm.removeComponent(health), false);
    assert.equal(arm.removeComponent(Health), false);
    assert.equal(root.removeComponent(health), true);
    assert.equal(root.removeComponent(health), false);
    assert.equal(root.removeComponent(Weapon), true);
    assert.equal(health.status, "pending");
    world.sceneManager.endFrame();
    assert.equal(health.status, "destroyed");
  });

  test("are ensured by returning the live one or adding a new one", () => {
    const actor = new HeadlessWorld().createActor("hero");
    const health = actor.addComponentAndGet(Health);
    assert.equal(actor.ensureComponent(Health), health);
    const weapon = actor.ensureComponent(Weapon);
    assert.ok(weapon instanceof Weapon);
    assert.deepEqual([...actor.components], [health, weapon]);
  });

  test("are found on the nearest live relative, never on the actor itself", () => {
    const { root, arm, hand } = createFamily();
    const [health, , sword] = [root, arm, hand].map((actor, index) => actor.addComponentAndGet(
      index === 0 ? Health : Weapon
    ));
    const [armWeapon] = arm.components;
    assert.equal(root.findComponentInChildren(Weapon), armWeapon);
    assert.equal(root.findComponentInChildren(Health), null);
    assert.equal(arm.findComponentInChildren(Weapon), sword);
    assert.equal(hand.findComponentInParent(Health), health);
    assert.equal(hand.findComponentInParent(Weapon), armWeapon);
    assert.equal(arm.findComponentInParent(Weapon), null);
    assert.deepEqual([...root.findComponentsInChildren(Weapon)], [armWeapon, sword]);
    assert.deepEqual([...hand.findComponentsInParent(ActorComponent)], [armWeapon, health]);
    root.markDestructionPending();
    assert.equal(root.findComponentInChildren(Weapon), null);
    assert.equal(hand.findComponentInParent(Health), null);
    assert.deepEqual([...root.findComponentsInChildren(Weapon)], []);
    assert.deepEqual([...hand.findComponentsInParent(ActorComponent)], []);
  });
});

describe("Actor hierarchy", () => {
  test("names the root of an actor and the actors below it", () => {
    const { world, root, hand } = createFamily();
    assert.equal(hand.root, root);
    assert.equal(root.root, root);
    assert.equal(root.hasDescendant(hand), true);
    assert.equal(hand.hasDescendant(root), false);
    assert.equal(world.createActor("other").hasDescendant(hand), false);
  });

  test("finds a sibling and the nearest ancestor by name, never itself nor a pending one", () => {
    const { world, root, arm, hand } = createFamily();
    const twin = world.createActor("arm", { parent: root });
    const marker = world.createActor("marker", { parent: root });
    const spawn = world.createActor("spawn");
    assert.equal(arm.findSibling("marker"), marker);
    assert.equal(arm.findSibling("arm"), twin);
    assert.equal(marker.findSibling("marker"), null);
    assert.equal(hand.findSibling("marker"), null);
    assert.equal(root.findSibling("spawn"), spawn);
    assert.equal(hand.findAncestor("arm"), arm);
    assert.equal(hand.findAncestor("root"), root);
    assert.equal(hand.findAncestor("hand"), null);
    marker.markDestructionPending();
    assert.equal(arm.findSibling("marker"), null);
    root.markDestructionPending();
    assert.equal(hand.findAncestor("root"), null);
  });

  test("keeps the world position when it changes parent, unless told to keep the local one", () => {
    const world = new HeadlessWorld();
    const { tree } = world.sceneManager;
    const parent = world.createActor("parent");
    const child = world.createActor("child");
    parent.transform.local.position = { x: 10, y: 0, z: 0 };
    child.transform.local.position = { x: 1, y: 2, z: 3 };
    child.reparent(parent);
    assert.deepEqual(child.transform.global.position, { x: 1, y: 2, z: 3 });
    assert.deepEqual(child.transform.local.position, { x: -9, y: 2, z: 3 });
    assert.deepEqual([parent.children, tree.children], [[child], [parent]]);
    child.reparent(null);
    assert.equal(child.parent, null);
    assert.deepEqual(child.transform.global.position, { x: 1, y: 2, z: 3 });
    assert.deepEqual([parent.children, tree.children], [[], [parent, child]]);
    child.reparent(parent, true);
    assert.deepEqual(child.transform.global.position, { x: 11, y: 2, z: 3 });
  });
});

test("Actor pushes its name, visibility, seat and changed layers to its node, then disposes it", () => {
  const pushed: unknown[] = [];
  class RecordingGraph extends HeadlessSceneGraph {
    override createNode() {
      return {
        ...DETACHED_ACTOR_NODE,
        rename: (name: string) => pushed.push(name),
        applyLayers: ({ bits }: LayerMask) => pushed.push(bits),
        show: (visible: boolean) => pushed.push(visible),
        seat: (socket: Readonly<Mat4> | null) => pushed.push(socket),
        dispose: () => pushed.push("disposed")
      };
    }
  }
  const world = new HeadlessWorld({ graph: new RecordingGraph() });
  const actor = world.createActor("crate");
  assert.equal(actor.layers, LayerMask.DEFAULT);
  actor.name = "box";
  actor.layers = LayerMask.from([0, 1]);
  actor.layers = new LayerMask(0b11);
  actor.layers = LayerMask.DEFAULT;
  world.createActor("hud", { layers: LayerMask.from([2]) });
  assert.equal(actor.name, "box");
  assert.deepEqual(pushed, ["crate", 0b1, true, "box", 0b11, 0b1, "hud", 0b100, true]);
  pushed.length = 0;
  const matrix: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 3, 0, 1];
  actor.transform.visible = false;
  actor.transform.seat({ matrix }).attach(null);
  actor.destroy();
  assert.deepEqual(pushed, [false, matrix, null, "disposed"]);
});
