// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Behavior,
  InputListener,
  Requires,
  SceneActorComponent,
  SceneProperty,
  type Vector3Like
} from "../src/index.ts";
import { HeadlessWorld } from "../src/systems/HeadlessWorld.ts";
import { createCaptureLogger } from "./helpers/captureLogger.ts";

class Sibling extends Behavior {}

class Mover extends Behavior {
  offset: Vector3Like | undefined = undefined;
  sibling: Sibling | undefined = undefined;
  siblingSeenInAwake: Sibling | undefined = undefined;
  starts = 0;

  bind() {
    throw new Error("the engine called a method of the script");
  }

  awake() {
    this.siblingSeenInAwake = this.sibling;
  }

  start() {
    this.starts++;
  }
}
SceneProperty({ type: "Vector3" })(Mover.prototype, "offset");
SceneActorComponent(Sibling)(Mover.prototype, "sibling");

class KeyListener extends Behavior {
  keys: string[] = [];

  onKeyDown(key: string) {
    this.keys.push(key);
  }
}
InputListener("keyboard.down")(KeyListener.prototype, "onKeyDown");

class Broken extends Behavior {}
SceneActorComponent(Sibling)(Broken.prototype, "sibling");
InputListener("keyboard.down")(Broken.prototype, "onKeyDown");

class Driver extends Behavior {
  sibling: Sibling | undefined = undefined;
  readonly log: string[] = [];

  awake() {
    this.log.push("awake");
    this.drive({ step: () => this.log.push("step") });
  }

  start() {
    this.log.push("start");
  }

  fixedUpdate() {
    this.log.push("fixedUpdate");
  }

  update() {
    this.log.push("update");
  }
}
SceneActorComponent(Sibling)(Driver.prototype, "sibling");
Requires(Sibling)(Driver);

class LoudSibling extends Sibling {}

class Pilot extends Behavior {
  sibling: Sibling | undefined = undefined;
  mover: Mover | undefined = undefined;

  update() {
    return;
  }
}
SceneActorComponent(Sibling)(Pilot.prototype, "sibling");
SceneActorComponent(Mover)(Pilot.prototype, "mover");
SceneActorComponent(LoudSibling)(Pilot.prototype, "undeclared");
Requires(LoudSibling)(Pilot);

class Chicken extends Behavior {
  starts = 0;

  start() {
    this.starts++;
  }
}
class Egg extends Behavior {
  starts = 0;

  start() {
    this.starts++;
  }
}
Requires(Egg, Sibling)(Chicken);
Requires(Chicken)(Egg);

function createDriver() {
  const { logger, warnings } = createCaptureLogger();
  const world = new HeadlessWorld({ logger });
  const actor = world.createActor("owner");
  const driver = actor.addComponentAndGet(Driver);

  return {
    world,
    actor,
    driver,
    warnings,
    frame() {
      driver.log.length = 0;
      world.sceneManager.beginFrame();
      world.sceneManager.fixedUpdate(0);
      world.sceneManager.update(0);
      world.sceneManager.endFrame();

      return [...driver.log];
    }
  };
}

describe("Behavior requirements", () => {
  test("hold back start and updates until they are met, warning once", () => {
    const { actor, driver, warnings, frame } = createDriver();
    assert.deepEqual(frame(), ["awake"]);
    assert.deepEqual(frame(), []);
    assert.deepEqual(warnings, [
      ["[WARN] [ecs.behavior] Behavior requirement not found", { behavior: "Driver", name: "Sibling" }]
    ]);
    const sibling = actor.addComponentAndGet(Sibling);
    assert.equal(driver.sibling, undefined);
    assert.deepEqual(frame(), ["start", "step", "fixedUpdate", "update"]);
    assert.equal(driver.sibling, sibling);
  });

  test("suspend the updates once lost, then resume with the new component without starting again", () => {
    const { world, actor, driver, warnings, frame } = createDriver();
    const first = actor.addComponentAndGet(Sibling);
    frame();
    driver.log.length = 0;
    world.sceneManager.beginFrame();
    world.sceneManager.fixedUpdate(0);
    actor.removeComponent(first);
    world.sceneManager.update(0);
    world.sceneManager.endFrame();
    assert.deepEqual(driver.log, ["step", "fixedUpdate"]);
    assert.deepEqual(frame(), []);
    const second = actor.addComponentAndGet(Sibling);
    assert.deepEqual(frame(), ["step", "fixedUpdate", "update"]);
    assert.equal(driver.sibling, second);
    assert.deepEqual(warnings, []);
  });

  test("follow a component replaced between two updates", () => {
    const { actor, driver, frame } = createDriver();
    const first = actor.addComponentAndGet(Sibling);
    frame();
    actor.removeComponent(first);
    const second = actor.addComponentAndGet(Sibling);
    assert.deepEqual(frame(), ["step", "fixedUpdate", "update"]);
    assert.equal(driver.sibling, second);
  });

  test("refresh only the fields they guarantee, and only once their component changed", () => {
    const { logger, warnings } = createCaptureLogger();
    const world = new HeadlessWorld({ logger });
    const actor = world.createActor("owner");
    const { sceneManager } = world;
    const sibling = actor.addComponentAndGet(LoudSibling);
    const pilot = actor.addComponentAndGet(Pilot);
    const mover = new Mover(world.createActor("elsewhere"));
    sceneManager.beginFrame();
    pilot.mover = mover;
    pilot.sibling = undefined;
    world.createActor("stranger");
    sceneManager.update(0);
    assert.deepEqual([pilot.sibling, pilot.mover], [undefined, mover]);
    actor.removeComponent(sibling);
    const replacement = actor.addComponentAndGet(LoudSibling);
    sceneManager.update(0);
    assert.deepEqual([pilot.sibling, pilot.mover], [replacement, mover]);
    assert.deepEqual(
      warnings.map(([, details]) => (details as { name: string; }).name),
      ["undeclared"]
    );
  });

  test("let a waiting behavior be removed with its cleanup, without ever starting", () => {
    const { actor, driver, frame } = createDriver();
    const cleanup = mock.fn();
    driver.addTeardown(cleanup);
    frame();
    actor.removeComponent(driver);
    actor.addComponent(Sibling);
    assert.deepEqual(frame(), []);
    assert.equal(cleanup.mock.callCount(), 1);
  });

  test("let two behaviors require each other, and report each missing component", () => {
    const { logger, warnings } = createCaptureLogger();
    const world = new HeadlessWorld({ logger });
    const actor = world.createActor("owner");
    const chicken = actor.addComponentAndGet(Chicken);
    world.sceneManager.beginFrame();
    assert.deepEqual(
      warnings.map(([, details]) => (details as { name: string; }).name),
      ["Egg", "Sibling"]
    );
    const egg = actor.addComponentAndGet(Egg);
    actor.addComponent(Sibling);
    world.sceneManager.beginFrame();
    assert.deepEqual([chicken.starts, egg.starts], [1, 1]);
  });
});

describe("Behavior", () => {
  test("starts on the next frame, and leaves its actor once destroyed", () => {
    const world = new HeadlessWorld();
    const actor = world.createActor("owner");
    const behaviors = [new Mover(actor), new Mover(actor), new Mover(actor)];
    const [first, second, last] = behaviors;
    assert.deepEqual([...actor.components], behaviors);
    assert.equal(first.starts, 0);
    world.sceneManager.beginFrame();
    world.sceneManager.beginFrame();
    assert.equal(first.starts, 1);
    const destroyed = mock.fn();
    first.addTeardown(destroyed);
    actor.removeComponent(first);
    actor.removeComponent(first);
    assert.deepEqual([...actor.components], [second, last]);
    world.sceneManager.endFrame();
    world.sceneManager.endFrame();
    assert.equal(destroyed.mock.callCount(), 1);
  });

  test("resolves its properties and siblings before awake, even on an awoken actor", () => {
    const world = new HeadlessWorld();
    const actor = world.createActor("owner");
    const first = actor.addComponentAndGet(Mover);
    const sibling = actor.addComponentAndGet(Sibling);
    world.sceneManager.awake();
    const late = actor.addComponentAndGet(Mover);
    assert.equal(first.siblingSeenInAwake, sibling);
    assert.equal(late.siblingSeenInAwake, sibling);
    assert.ok(first.offset);
    first.offset.x = 1;
    assert.deepEqual(late.offset, { x: 0, y: 0, z: 0 });
  });

  test("listens to an input as itself while it is live, until it is destroyed", () => {
    const keyboard = { on: mock.fn(), off: mock.fn() };
    const world = new HeadlessWorld({ input: { keyboard } as any });
    const actor = world.createActor("owner");
    const listener = actor.addComponentAndGet(KeyListener);
    world.sceneManager.awake();
    assert.equal(keyboard.on.mock.callCount(), 1);
    const [event, handler] = keyboard.on.mock.calls[0].arguments;
    assert.equal(event, "down");
    handler("KeyA");
    assert.deepEqual(listener.keys, ["KeyA"]);
    actor.destroy();
    handler("KeyB");
    assert.deepEqual(listener.keys, ["KeyA"]);
    assert.equal(keyboard.off.mock.callCount(), 0);
    world.sceneManager.endFrame();
    assert.deepEqual(keyboard.off.mock.calls.map((call) => call.arguments), [[event, handler]]);
  });

  test("warns about a decorated member it does not have", () => {
    const { logger, warnings } = createCaptureLogger();
    const world = new HeadlessWorld({ logger });
    world.createActor("owner").addComponent(Broken);
    world.sceneManager.awake();
    assert.deepEqual(warnings, [
      ["[WARN] [ecs.behavior] Behavior component not found", { behavior: "Broken", name: "sibling" }],
      ["[WARN] [ecs.behavior] Behavior method not found", { behavior: "Broken", name: "onKeyDown" }]
    ]);
  });
});
