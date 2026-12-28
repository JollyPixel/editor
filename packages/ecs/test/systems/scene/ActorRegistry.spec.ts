// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { Actor } from "../../../src/actor/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import {
  Probe,
  type ProbeOptions
} from "../../helpers/actor/probe.ts";

function createRegistry() {
  const world = new HeadlessWorld();
  const { actors: registry } = world.sceneManager;
  const log: string[] = [];

  return {
    world,
    registry,
    log,
    createProbe: (
      name: string,
      on: ProbeOptions["on"] = {},
      parent: Actor | null = null
    ) => world.createActor(name, { parent }).addComponentAndGet(Probe, { log, on }),
    frame() {
      log.length = 0;
      registry.beginFrame();
      registry.fixedUpdate(0, 0);
      registry.update(0, 0);
      registry.endFrame();

      return [...log];
    }
  };
}

describe("ActorRegistry frames", () => {
  test("awakes and starts every component before the first step and update", () => {
    const { registry, createProbe, frame } = createRegistry();
    registry.awake();
    createProbe("first");
    createProbe("second");
    const expected = ["awake", "start", "fixedUpdate", "update"].flatMap(
      (hook) => [`first.${hook}`, `second.${hook}`]
    );
    assert.deepEqual(frame(), expected);
    assert.deepEqual(frame(), expected.slice(4));
  });

  test("awakes an actor spawned while others awake or start before starting it", () => {
    const { registry, world, log, createProbe } = createRegistry();
    const first = world.createActor("first");
    createProbe("spawner", {
      awake: () => createProbe("child", {}, first),
      start: () => createProbe("late")
    });
    registry.beginFrame();
    registry.beginFrame();
    assert.deepEqual(log, [
      "spawner.awake",
      "child.awake",
      "spawner.start",
      "child.start",
      "late.awake",
      "late.start"
    ]);
  });

  test("runs only the components and actors a pass started with, once they are started", () => {
    const { log, createProbe, frame } = createRegistry();
    const first = createProbe("first", {
      update: () => {
        first.on.update = undefined;
        first.needUpdate = false;
        first.actor.addComponent(Probe, { log, label: "added" });
        createProbe("spawned");
      }
    });
    first.actor.addComponent(Probe, { log, label: "sibling" });
    for (const updates of [
      ["first.update", "sibling.update"],
      ["sibling.update", "added.update", "spawned.update"]
    ]) {
      assert.deepEqual(frame().filter((call) => call.endsWith(".update")), updates);
    }
  });

  test("updates actors in creation order, even one that starts updating late", () => {
    const { world, log, createProbe, frame } = createRegistry();
    const late = world.createActor("late");
    createProbe("early");
    frame();
    late.addComponent(Probe, { log });
    assert.deepEqual(frame().slice(-2), ["late.update", "early.update"]);
  });

  test("reports updating only while an actor holds a started updating component", () => {
    const { registry, createProbe } = createRegistry();
    assert.equal(registry.updating, false);
    const probe = createProbe("actor");
    assert.equal(registry.updating, false);
    registry.beginFrame();
    assert.equal(registry.updating, true);
    probe.needUpdate = false;
    assert.equal(registry.updating, false);
    probe.needUpdate = true;
    assert.equal(registry.updating, true);
    probe.actor.destroy();
    assert.equal(registry.updating, false);
  });
});

describe("ActorRegistry destruction", () => {
  test("destroys a component at the end of the frame, without awaking or starting it", () => {
    const { createProbe, frame } = createRegistry();
    const probe = createProbe("owner");
    probe.markDestructionPending();
    probe.markDestructionPending();
    assert.equal(probe.status, "pending");
    assert.deepEqual(frame(), []);
    assert.equal(probe.status, "destroyed");
    assert.deepEqual(frame(), []);
  });

  test("destroys a pending subtree at the end of the frame", () => {
    const { world, registry, createProbe, frame } = createRegistry();
    const parent = createProbe("parent");
    const child = createProbe("child", {}, parent.actor);
    const other = world.createActor("other");
    registry.beginFrame();
    child.actor.markDestructionPending();
    parent.actor.markDestructionPending();
    assert.deepEqual(frame(), []);
    assert.deepEqual([parent.status, child.actor.status], ["destroyed", "destroyed"]);
    assert.deepEqual(registry.tree.children, [other]);
  });

  test("finds an actor by its unique persistent id until it is destroyed", () => {
    const { world, registry } = createRegistry();
    const options = { persistentId: "door-1" };
    const door = world.createActor("door", options);
    assert.equal(registry.find("door-1"), door);
    assert.throws(() => world.createActor("copy", options), /already in use/);
    door.destroy();
    assert.equal(registry.find("door-1"), null);
    assert.equal(world.createActor("door", options).persistentId, "door-1");
  });
});

describe("ActorRegistry pending removals", () => {
  for (const hook of ["awake", "start", "fixedUpdate", "update"] as const) {
    test(`skips the ${hook} of a component and of an actor removed earlier in the pass`, () => {
      const { world, log, createProbe, frame } = createRegistry();
      const remover = createProbe("remover", {
        [hook]: () => {
          remover.actor.removeComponent(sibling);
          doomed.markDestructionPending();
        }
      });
      const sibling = remover.actor.addComponentAndGet(Probe, { log, label: "sibling" });
      const doomed = world.createActor("doomed").addComponent(Probe, { log });
      createProbe("child", {}, doomed);
      const calls = frame();
      assert.deepEqual(
        calls.slice(calls.indexOf(`remover.${hook}`) + 1).filter((call) => !call.startsWith("remover.")),
        []
      );
      assert.deepEqual([sibling.status, doomed.status], ["destroyed", "destroyed"]);
    });
  }

  test("stops the remaining components of an actor that removes itself", () => {
    const { log, createProbe, frame } = createRegistry();
    const first = createProbe("first", {
      update: () => first.actor.markDestructionPending()
    });
    const last = first.actor.addComponentAndGet(Probe, { log, label: "last" });
    assert.equal(last.live, true);
    assert.deepEqual(frame().slice(-1), ["first.update"]);
    assert.equal(last.live, false);
  });

  test("leaves a component added to a pending actor asleep until both are destroyed", () => {
    const { log, createProbe, frame } = createRegistry();
    const { actor } = createProbe("owner");
    frame();
    actor.markDestructionPending();
    const late = actor.addComponentAndGet(Probe, { log, label: "late" });
    assert.deepEqual(frame(), []);
    assert.equal(late.status, "destroyed");
  });
});

describe("ActorRegistry active actors", () => {
  test("pauses an inactive actor and its descendants until reactivated", () => {
    const { createProbe, frame } = createRegistry();
    const parent = createProbe("parent");
    const child = createProbe("child", {}, parent.actor);
    const paused = createProbe("paused", {}, parent.actor);
    createProbe("sibling");
    frame();
    paused.actor.active = false;
    parent.actor.active = false;
    assert.deepEqual(frame(), ["sibling.fixedUpdate", "sibling.update"]);
    assert.equal(child.actor.active, true);
    assert.equal(child.actor.activeInHierarchy, false);
    parent.actor.active = true;
    assert.deepEqual(frame().slice(3), ["parent.update", "child.update", "sibling.update"]);
  });

  test("pauses an actor moved or added under an inactive parent, until moved out", () => {
    const { world, createProbe, frame } = createRegistry();
    const inactive = world.createActor("inactive");
    const mover = createProbe("mover");
    frame();
    inactive.active = false;
    mover.actor.reparent(inactive);
    createProbe("late", {}, inactive);
    assert.deepEqual(frame(), ["late.awake", "late.start"]);
    mover.actor.reparent(null);
    assert.deepEqual(frame(), ["mover.fixedUpdate", "mover.update"]);
  });
});
