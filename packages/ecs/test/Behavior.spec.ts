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

describe("Behavior", () => {
  test("starts on the next frame, and leaves its actor once destroyed", () => {
    const world = new HeadlessWorld();
    const actor = world.createActor("owner");
    const behaviors = [new Mover(actor), new Mover(actor), new Mover(actor)];
    const [first, pending, last] = behaviors;
    assert.deepEqual([...actor.components], behaviors);
    assert.equal(first.starts, 0);
    world.sceneManager.beginFrame();
    world.sceneManager.beginFrame();
    assert.equal(first.starts, 1);
    first.destroy();
    first.destroy();
    pending.markDestructionPending();
    pending.destroy();
    assert.equal(pending.status, "destroyed");
    assert.deepEqual([...actor.components], [last]);
  });

  test("resolves its properties and siblings before awake, even on an awoken actor", () => {
    const actor = new HeadlessWorld().createActor("owner");
    const first = actor.addComponentAndGet(Mover);
    const sibling = actor.addComponentAndGet(Sibling);
    actor.awake();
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
    actor.awake();
    assert.equal(keyboard.on.mock.callCount(), 1);
    const [event, handler] = keyboard.on.mock.calls[0].arguments;
    assert.equal(event, "down");
    handler("KeyA");
    assert.deepEqual(listener.keys, ["KeyA"]);
    actor.markDestructionPending();
    handler("KeyB");
    assert.deepEqual(listener.keys, ["KeyA"]);
    listener.destroy();
    assert.deepEqual(keyboard.off.mock.calls.map((call) => call.arguments), [[event, handler]]);
  });

  test("warns about a decorated member it does not have", () => {
    const { logger, warnings } = createCaptureLogger();
    const actor = new HeadlessWorld({ logger }).createActor("owner");
    actor.addComponent(Broken).awake();
    assert.deepEqual(warnings, [
      ["[WARN] [ecs.behavior] Behavior component not found", { behavior: "Broken", name: "sibling" }],
      ["[WARN] [ecs.behavior] Behavior method not found", { behavior: "Broken", name: "onKeyDown" }]
    ]);
  });
});
