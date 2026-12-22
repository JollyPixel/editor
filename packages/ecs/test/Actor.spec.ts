// Import Node.js Dependencies
import {
  describe,
  test,
  mock
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Actor,
  ActorComponent
} from "../src/index.ts";
import { HeadlessWorld } from "../src/systems/HeadlessWorld.ts";
import { UpdateProbe } from "./helpers/actor/updateProbe.ts";

class UpdateOnly extends ActorComponent {
  updates = 0;

  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "UpdateOnly" });
  }

  update() {
    this.updates++;
  }
}

describe("Actor", () => {
  describe("status", () => {
    test("should move from alive to pending to destroyed", () => {
      const actor = new Actor(new HeadlessWorld() as any, { name: "foobar" });
      const statuses = [actor.status];

      actor.markDestructionPending();
      statuses.push(actor.status);
      actor.destroy();
      actor.markDestructionPending();
      statuses.push(actor.status);

      assert.deepStrictEqual(statuses, ["alive", "pending", "destroyed"]);
    });
  });

  describe("lifecycle", () => {
    test("should call awake on all components", () => {
      const actor = new Actor(new HeadlessWorld() as any, { name: "foobar" });

      const component = { awake: mock.fn() };
      actor.components.attach(component as any);
      actor.awake();

      assert.strictEqual(component.awake.mock.calls.length, 1);
    });

    test("should awake components added during awake", () => {
      const actor = new Actor(new HeadlessWorld() as any, { name: "foobar" });

      const secondAwake = mock.fn();
      const firstComponent = {
        awake: mock.fn(() => {
          actor.components.attach({ awake: secondAwake } as any);
        })
      };
      actor.components.attach(firstComponent as any);

      actor.awake();

      assert.strictEqual(firstComponent.awake.mock.calls.length, 1);
      assert.strictEqual(secondAwake.mock.calls.length, 1);
    });

    test("should call update on components requiring update", () => {
      const actor = new Actor(new HeadlessWorld() as any, { name: "foobar" });

      const component = { update: mock.fn() };
      actor.components.requireUpdate(component as any, true);
      actor.update(0);

      assert.strictEqual(component.update.mock.calls.length, 1);
    });

    test("should not call update on components not in componentsRequiringUpdate", () => {
      const actor = new Actor(new HeadlessWorld() as any, { name: "foobar" });

      const component = { update: mock.fn() };
      actor.components.attach(component as any);
      actor.update(0);

      assert.strictEqual(component.update.mock.calls.length, 0);
    });

    test("should not call update if actor is marked for destruction", () => {
      const actor = new Actor(new HeadlessWorld() as any, { name: "foobar" });

      const component = { update: mock.fn() };
      actor.components.requireUpdate(component as any, true);
      actor.markDestructionPending();
      actor.update(0);

      assert.strictEqual(component.update.mock.calls.length, 0);
    });

    test("should call fixedUpdate on components requiring update", () => {
      const actor = new Actor(new HeadlessWorld() as any, { name: "foobar" });

      const component = new UpdateProbe(actor);
      actor.components.requireUpdate(component, true);
      actor.fixedUpdate(0);

      assert.strictEqual(component.fixedUpdates, 1);
    });

    test("should not call fixedUpdate if actor is marked for destruction", () => {
      const actor = new Actor(new HeadlessWorld() as any, { name: "foobar" });

      const component = new UpdateProbe(actor);
      actor.components.requireUpdate(component, true);
      actor.markDestructionPending();
      actor.fixedUpdate(0);

      assert.strictEqual(component.fixedUpdates, 0);
    });

    test("should skip components without fixedUpdate in fixedUpdate loop", () => {
      const actor = new Actor(new HeadlessWorld() as any, { name: "foobar" });

      const componentWithUpdate = new UpdateOnly(actor);
      const componentWithFixed = new UpdateProbe(actor);
      actor.components.requireUpdate(componentWithUpdate, true);
      actor.components.requireUpdate(componentWithFixed, true);
      actor.fixedUpdate(0);

      assert.strictEqual(componentWithUpdate.updates, 0);
      assert.strictEqual(componentWithFixed.fixedUpdates, 1);
    });

    test("should call destroy on all components", () => {
      const world = new HeadlessWorld();

      const actor = new Actor(world as any, { name: "foobar" });

      const component = { destroy: mock.fn() };
      actor.components.attach(component as any);
      actor.destroy();

      assert.strictEqual(component.destroy.mock.calls.length, 1);
      assert.deepStrictEqual(world.sceneManager.tree.children, []);
    });

    test("should destroy all components even when destroy splices the components array", () => {
      const world = new HeadlessWorld();
      const actor = new Actor(world as any, { name: "foobar" });

      const destroySpies: ReturnType<typeof mock.fn>[] = [];

      for (let i = 0; i < 3; i++) {
        const spy = mock.fn();
        const component = {
          destroy() {
            spy();
            actor.components.detach(this as any);
          }
        };
        actor.components.attach(component as any);
        destroySpies.push(spy);
      }

      assert.strictEqual([...actor.components].length, 3);
      actor.destroy();

      assert.strictEqual([...actor.components].length, 0);
      for (const spy of destroySpies) {
        assert.strictEqual(spy.mock.calls.length, 1);
      }
    });
  });

  describe("markDestructionPending", () => {
    test("should mark the actor and every descendant pending", () => {
      const world = new HeadlessWorld();
      const actor = world.createActor("foobar");
      const child = world.createActor("child", { parent: actor });
      const grandChild = world.createActor("grandChild", { parent: child });

      actor.markDestructionPending();

      assert.deepEqual(
        [actor, child, grandChild].map(({ status }) => status),
        ["pending", "pending", "pending"]
      );
    });
  });
});
