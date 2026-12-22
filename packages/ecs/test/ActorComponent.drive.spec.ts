// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  mock,
  test
} from "node:test";

// Import Internal Dependencies
import {
  Actor,
  ActorComponent
} from "../src/index.ts";
import { UpdateProbe } from "./helpers/actor/updateProbe.ts";
import { createSceneSetup } from "./helpers/scene/sceneSetup.ts";

class Hookless extends ActorComponent {
  constructor(
    actor: Actor
  ) {
    super({ actor, typeName: "Hookless" });
  }
}

function createDriven() {
  const { sm, world } = createSceneSetup();
  const actor = world.createActor("platform");
  const component = actor.addComponentAndGet(Hookless);
  const steppable = {
    step: mock.fn((_deltaTime: number) => undefined)
  };

  return { sm, actor, component, steppable };
}

describe("ActorComponent.drive", () => {
  test("steps the object on fixed steps, even without an update hook", () => {
    const { sm, component, steppable } = createDriven();

    assert.strictEqual(component.drive(steppable), steppable);
    component.drive(steppable);
    sm.beginFrame();
    sm.fixedUpdate(0.5);
    sm.update(0.25);

    assert.deepEqual(
      steppable.step.mock.calls.map((call) => call.arguments),
      [[0.5]]
    );
  });

  test("steps just before the fixedUpdate of its component", () => {
    const { sm, actor, steppable } = createDriven();
    const calls: string[] = [];
    const probe = actor.addComponentAndGet(UpdateProbe);
    probe.onFixedUpdate = () => {
      calls.push("fixedUpdate");
    };
    steppable.step.mock.mockImplementation(() => {
      calls.push("step");

      return undefined;
    });

    probe.drive(steppable);
    sm.beginFrame();
    sm.fixedUpdate(0.5);

    assert.deepEqual(calls, ["step", "fixedUpdate"]);
  });

  test("pauses while the actor is inactive", () => {
    const { sm, actor, component, steppable } = createDriven();
    component.drive(steppable);

    actor.active = false;
    sm.beginFrame();
    sm.fixedUpdate(0.5);
    assert.strictEqual(steppable.step.mock.callCount(), 0);

    actor.active = true;
    sm.beginFrame();
    sm.fixedUpdate(0.5);
    assert.strictEqual(steppable.step.mock.callCount(), 1);
  });

  test("skips fixedUpdate when a driven object removes the component", () => {
    const { sm, actor } = createDriven();
    const probe = actor.addComponentAndGet(UpdateProbe);
    probe.drive({
      step: () => actor.removeComponent(probe)
    });

    sm.beginFrame();
    sm.fixedUpdate(0.5);

    assert.strictEqual(probe.fixedUpdates, 0);
  });

  test("stops as soon as the component is removed", () => {
    const { sm, actor, component, steppable } = createDriven();
    component.drive({
      step: () => actor.removeComponent(component)
    });
    component.drive(steppable);

    sm.beginFrame();
    sm.fixedUpdate(0.5);
    sm.endFrame();
    component.drive(steppable);
    sm.beginFrame();
    sm.fixedUpdate(0.5);

    assert.strictEqual(steppable.step.mock.callCount(), 0);
  });
});
