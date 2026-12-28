// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetReference, AssetType } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  type Actor,
  ActorComponent,
  SignalEvent
} from "../src/index.ts";
import { HeadlessWorld } from "../src/systems/HeadlessWorld.ts";
import { Probe } from "./helpers/actor/probe.ts";

class Hookless extends ActorComponent {
  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Hookless" });
  }

  read<TValue>(
    reference: AssetReference<TValue>
  ): TValue {
    return this.resolveAsset(reference);
  }
}

function createHookless() {
  const world = new HeadlessWorld();
  const actor = world.createActor("platform");

  return {
    world,
    actor,
    component: actor.addComponentAndGet(Hookless),
    frame() {
      world.sceneManager.beginFrame();
      world.sceneManager.fixedUpdate(0.5);
      world.sceneManager.update(0.25);
      world.sceneManager.endFrame();
    }
  };
}

describe("ActorComponent", () => {
  test("reads a prepared asset synchronously", () => {
    const reference = new AssetReference("dialogue.intro", new AssetType<string>("text"));
    const get = mock.fn((_reference: AssetReference<string>) => "prepared dialogue");
    const world = new HeadlessWorld({ assetCoordinator: { get } as any });
    const component = world.createActor("reader").addComponentAndGet(Hookless);
    assert.equal(component.read(reference), "prepared dialogue");
    assert.equal(get.mock.calls[0].arguments[0], reference);
  });

  test("stops its timers once it is removed or destroyed", () => {
    const { world, actor, component: removed } = createHookless();
    const { timers } = world;
    const destroyed = actor.addComponentAndGet(Hookless);
    const tick = mock.fn();
    removed.schedule(1, tick, { repeat: true });
    destroyed.schedule(1, tick, { repeat: true });
    destroyed.schedule(0.5, tick);
    actor.removeComponent(removed);
    timers.advance(1);
    destroyed.destroy();
    timers.advance(2);
    assert.equal(tick.mock.callCount(), 2);
    assert.equal(timers.pending, true);
    world.sceneManager.endFrame();
    assert.equal(timers.pending, false);
  });

  test("listens to a signal as itself until it is destroyed", () => {
    const { component } = createHookless();
    const signal = new SignalEvent<[amount: number]>();
    const received: [Hookless, number][] = [];
    component.listen(signal, function onDamage(amount) {
      received.push([this, amount]);
    });
    signal.emit(3);
    component.destroy();
    signal.emit(5);
    assert.deepEqual(received, [[component, 3]]);
  });

  test("silences its timers and listeners as soon as its actor is pending", () => {
    const { world, actor, component } = createHookless();
    const signal = new SignalEvent();
    const connected = mock.fn();
    const listener = mock.fn();
    const tick = mock.fn();
    signal.connect(() => actor.markDestructionPending());
    signal.connect(connected);
    component.listen(signal, listener);
    component.schedule(1, tick);
    signal.emit();
    world.timers.advance(1);
    assert.equal(component.status, "alive");
    assert.deepEqual(
      [connected, listener, tick].map((fn) => fn.mock.callCount()),
      [1, 0, 0]
    );
  });
});

describe("ActorComponent ownership", () => {
  test("releases what it owns in reverse order, once, when it is destroyed", () => {
    const { component } = createHookless();
    const log: string[] = [];
    const geometry = { dispose: () => log.push("geometry") };
    const batch = {
      dispose: () => log.push("batch disposed twice"),
      [Symbol.dispose]: () => log.push("batch")
    };
    assert.equal(component.own(geometry), geometry);
    component.addTeardown(() => log.push("teardown"));
    assert.equal(component.own(batch), batch);
    assert.deepEqual(log, []);
    component.destroy();
    component.destroy();
    assert.deepEqual(log, ["batch", "teardown", "geometry"]);
  });

  test("releases at once what it is given after its destruction", () => {
    const { component } = createHookless();
    const dispose = mock.fn();
    component.destroy();
    component.own({ dispose });
    assert.equal(dispose.mock.callCount(), 1);
    assert.equal(component.ownComponent(Probe).status, "destroyed");
  });

  test("takes the exact component it added with it, and leaves its twin", () => {
    const { world, actor, component } = createHookless();
    const twin = actor.addComponentAndGet(Probe);
    const owned = component.ownComponent(Probe, { label: "owned" });
    const cleanup = mock.fn();
    owned.addTeardown(cleanup);
    assert.deepEqual([...actor.components], [component, twin, owned]);
    actor.removeComponent(component);
    world.sceneManager.endFrame();
    assert.deepEqual([...actor.components], [twin]);
    assert.equal(cleanup.mock.callCount(), 1);
  });

  test("cleans an owned component up once when it goes first or with the whole actor", () => {
    for (const remove of [
      (actor: Actor, owned: Probe) => actor.removeComponent(owned),
      (actor: Actor) => actor.markDestructionPending()
    ]) {
      const { world, actor, component } = createHookless();
      const owned = component.ownComponent(Probe);
      const cleanup = mock.fn();
      owned.addTeardown(cleanup);
      remove(actor, owned);
      world.sceneManager.endFrame();
      component.destroy();
      assert.equal(owned.status, "destroyed");
      assert.equal(cleanup.mock.callCount(), 1);
    }
  });
});

describe("ActorComponent.drive", () => {
  test("steps an object once per fixed step while the actor is active, without any hook", () => {
    const { actor, component, frame } = createHookless();
    const step = mock.fn((_deltaTime: number) => undefined);
    const steppable = { step };
    assert.equal(component.drive(steppable), steppable);
    component.drive(steppable);
    actor.active = false;
    frame();
    assert.equal(step.mock.callCount(), 0);
    actor.active = true;
    frame();
    assert.deepEqual(step.mock.calls.map((call) => call.arguments), [[0.5]]);
  });

  test("steps just before fixedUpdate, which is skipped once the step removed the component", () => {
    const { world: { sceneManager }, actor } = createHookless();
    const probe = actor.addComponentAndGet(Probe);
    let removing = false;
    probe.drive({
      step: () => {
        probe.log.push("step");
        if (removing) {
          actor.removeComponent(probe);
        }
      }
    });
    sceneManager.beginFrame();
    probe.log.length = 0;
    sceneManager.fixedUpdate(0.5);
    removing = true;
    sceneManager.fixedUpdate(0.5);
    assert.deepEqual(probe.log, ["step", "platform.fixedUpdate", "step"]);
  });

  test("stops as soon as the actor is pending", () => {
    const { actor, component, frame } = createHookless();
    const step = mock.fn();
    component.drive({ step: () => actor.markDestructionPending() });
    component.drive({ step });
    frame();
    assert.equal(step.mock.callCount(), 0);
  });

  test("stops as soon as the component is removed, and for good", () => {
    const { actor, component, frame } = createHookless();
    const step = mock.fn();
    component.drive({ step: () => actor.removeComponent(component) });
    component.drive({ step });
    frame();
    component.drive({ step });
    assert.equal(component.needUpdate, false);
    frame();
    assert.equal(step.mock.callCount(), 0);
  });
});
