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
  SignalEvent
} from "../src/index.ts";
import { HeadlessWorld } from "../src/systems/HeadlessWorld.ts";
import { OpenComponent } from "./helpers/actor/openComponent.ts";
import { Probe } from "./helpers/actor/probe.ts";

function createHookless() {
  const world = new HeadlessWorld();
  const actor = world.createActor("platform");

  return {
    world,
    actor,
    component: actor.addComponentAndGet(OpenComponent),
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
    const component = world.createActor("reader").addComponentAndGet(OpenComponent);
    assert.equal(component.resolveAsset(reference), "prepared dialogue");
    assert.equal(get.mock.calls[0].arguments[0], reference);
  });

  test("silences its timers once it is removed, and drops them at the end of the frame", () => {
    const { world, actor, component: removed } = createHookless();
    const { timers } = world;
    const kept = actor.addComponentAndGet(OpenComponent);
    const tick = mock.fn();
    removed.schedule(1, tick, { repeat: true });
    kept.schedule(1, tick, { repeat: true });
    kept.schedule(0.5, tick);
    actor.removeComponent(removed);
    timers.advance(1);
    assert.equal(tick.mock.callCount(), 2);
    world.sceneManager.endFrame();
    actor.removeComponent(kept);
    timers.advance(2);
    assert.equal(tick.mock.callCount(), 2);
    assert.equal(timers.pending, true);
    world.sceneManager.endFrame();
    assert.equal(timers.pending, false);
  });

  test("runs its hooks even when a script declares its own `live` field", () => {
    const { world, actor } = createHookless();
    const probe = actor.addComponentAndGet(Probe);
    Object.defineProperty(probe, "live", { value: false });
    world.sceneManager.beginFrame();
    assert.deepEqual(probe.log, ["platform.awake", "platform.start"]);
  });

  test("listens to a signal as itself until it is removed", () => {
    const { actor, component } = createHookless();
    const signal = new SignalEvent<[amount: number]>();
    const received: [OpenComponent, number][] = [];
    component.listenToSignal(signal, function onDamage(amount) {
      received.push([this, amount]);
    });
    signal.emit(3);
    actor.removeComponent(component);
    signal.emit(5);
    assert.deepEqual(received, [[component, 3]]);
  });

  test("silences its timers and listeners as soon as its actor is pending", () => {
    const { world, actor, component } = createHookless();
    const signal = new SignalEvent();
    const connected = mock.fn();
    const listener = mock.fn();
    const tick = mock.fn();
    signal.connect(() => actor.destroy());
    signal.connect(connected);
    component.listenToSignal(signal, listener);
    component.schedule(1, tick);
    signal.emit();
    world.timers.advance(1);
    assert.equal(component.live, false);
    assert.deepEqual(
      [connected, listener, tick].map((fn) => fn.mock.callCount()),
      [1, 0, 0]
    );
  });
});

describe("ActorComponent ownership", () => {
  test("releases what it owns in reverse order, once, when it is destroyed", () => {
    const { actor, component, frame } = createHookless();
    const log: string[] = [];
    const geometry = { dispose: () => log.push("geometry") };
    const batch = {
      dispose: () => log.push("batch disposed twice"),
      [Symbol.dispose]: () => log.push("batch")
    };
    assert.equal(component.own(geometry), geometry);
    component.addTeardown(() => log.push("teardown"));
    assert.equal(component.own(batch), batch);
    actor.removeComponent(component);
    assert.deepEqual(log, []);
    frame();
    frame();
    assert.deepEqual(log, ["batch", "teardown", "geometry"]);
  });

  test("releases at once what it is given after its destruction", () => {
    const { actor, component, frame } = createHookless();
    const dispose = mock.fn();
    actor.removeComponent(component);
    frame();
    component.own({ dispose });
    assert.equal(dispose.mock.callCount(), 1);
    component.own(actor.addComponentAndGet(Probe));
    assert.deepEqual([...actor.components], []);
  });

  test("takes the exact component it owns with it, and leaves its twin", () => {
    const { world, actor, component } = createHookless();
    const twin = actor.addComponentAndGet(Probe);
    const owned = component.own(actor.addComponentAndGet(Probe, { label: "owned" }));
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
      (actor: Actor) => actor.destroy()
    ]) {
      const { world, actor, component } = createHookless();
      const owned = component.own(actor.addComponentAndGet(Probe));
      const cleanup = mock.fn();
      owned.addTeardown(cleanup);
      remove(actor, owned);
      world.sceneManager.endFrame();
      actor.removeComponent(component);
      world.sceneManager.endFrame();
      assert.equal(owned.live, false);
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
    component.drive({ step: () => actor.destroy() });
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
