// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Behavior,
  EditorPreview,
  InputListener,
  SceneProperty,
  ScriptDefinition,
  SignalEvent
} from "../../../src/index.ts";
import { actorInternals } from "../../../src/actor/Actor.ts";
import { ComponentBindings } from "../../../src/systems/scene/file/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import { createCaptureLogger } from "../../helpers/captureLogger.ts";

class Mover extends Behavior {
  speed = 5;
}
SceneProperty({ type: "number" })(Mover.prototype, "speed");

class Platform extends Mover {
  onKeyDown() {
    return;
  }
}
InputListener("keyboard.down")(Platform.prototype, "onKeyDown");
EditorPreview()(Platform);

class BrokenUpdate extends Behavior {
  update() {
    throw new Error("boom");
  }
}
class BrokenAwake extends Behavior {
  awake() {
    throw new Error("boom");
  }
}
class BrokenDriven extends Behavior {
  awake() {
    this.drive({
      step() {
        throw new Error("boom");
      }
    });
  }
}
class BrokenConstructor extends Behavior {
  field = Reflect.construct(Symbol as any, []);
  awake() {
    throw new Error("must not run");
  }
}
class BrokenTimer extends Behavior {
  start() {
    this.schedule(0, () => {
      throw new Error("boom");
    });
  }
}
class BrokenListener extends Behavior {
  awake() {
    this.listen(kSignal, () => {
      throw new Error("boom");
    });
  }
}
class BrokenBinding extends Behavior {
  awake() {
    this.bindTo(this.actor.componentRef(BrokenBinding), () => {
      throw new Error("boom");
    });
  }
}
class BrokenField extends Behavior {
  door: Behavior | null = null;
}
SceneProperty({
  type: () => {
    throw new Error("boom");
  }
})(BrokenField.prototype, "door");
class BrokenOwned extends Behavior {
  awake() {
    this.own(this.actor.addComponentAndGet(BrokenUpdate));
  }
}
class BrokenTeardown extends Behavior {
  override onDestroy() {
    throw new Error("boom");
  }
}

// CONSTANTS
const kSignal = new SignalEvent();
const kModule = {
  Mover, Platform, BrokenUpdate, BrokenAwake, BrokenDriven, BrokenConstructor,
  BrokenTimer, BrokenListener, BrokenBinding, BrokenField, BrokenOwned, BrokenTeardown
};

function createPreviews() {
  const { logger, warnings, errors } = createCaptureLogger();
  const world = new HeadlessWorld({ logger });
  const actor = world.createActor("player");
  world.sceneManager.awake();
  const definition = new ScriptDefinition();

  return {
    world, actor, warnings, errors,
    preview: (behavior: string) => definition.createPreview(
      actor,
      definition.parse({ behavior, properties: { speed: 4 } }),
      kModule,
      {
        assets: { resolveSlot: () => null },
        bindings: ComponentBindings.NONE
      }
    )
  };
}

describe("ScriptDefinition createPreview", () => {
  test("builds a marked behavior of its own class, without input listeners", () => {
    const { world, actor, preview, warnings } = createPreviews();
    world.input = {} as any;
    const platform = preview("Platform");
    const again = preview("Platform");
    assert.ok(platform instanceof Platform);
    assert.equal(platform.previewing, true);
    assert.equal(platform.speed, 4);
    assert.equal(platform.constructor, Platform);
    assert.deepEqual([...actor.components], [platform, again]);
    assert.equal(preview("Mover"), null);
    assert.equal(preview("Jumper"), null);
    assert.equal(warnings.length, 0);
  });

  for (const broken of [
    BrokenUpdate, BrokenAwake, BrokenDriven, BrokenConstructor,
    BrokenTimer, BrokenListener, BrokenBinding, BrokenField
  ]) {
    test(`stops a behavior that throws and reports the error: ${broken.name}`, () => {
      EditorPreview()(broken);
      const { world: { sceneManager, timers }, actor, preview, errors } = createPreviews();
      const component = preview(broken.name);
      sceneManager.beginFrame();
      timers.advance(1);
      kSignal.emit();
      sceneManager.fixedUpdate(0.5);
      sceneManager.update(0.5);
      sceneManager.update(0.5);
      assert.equal(component?.live ?? false, false);
      assert.equal(component?.needUpdate ?? false, false);
      assert.equal(component === null, broken === BrokenConstructor);
      assert.deepEqual([...actor.components], []);
      assert.equal(errors.length, 1);
    });
  }

  test("stops a component that a previewed behavior owns, and not the behavior", () => {
    EditorPreview()(BrokenOwned);
    const { world: { sceneManager }, actor, preview, errors } = createPreviews();
    const component = preview("BrokenOwned");
    sceneManager.beginFrame();
    sceneManager.update(0.5);
    sceneManager.endFrame();
    assert.deepEqual([...actor.components], [component]);
    assert.equal(errors.length, 1);
  });

  test("contains the errors of the previewed actor and its new children only", () => {
    const { world, actor, preview } = createPreviews();
    const other = world.createActor("camera");
    assert.equal(actorInternals.components(actor).containsErrors, false);
    preview("Platform");
    const child = world.createActor("child", { parent: actor });
    assert.equal(actorInternals.components(child).containsErrors, true);
    assert.equal(actorInternals.components(other).containsErrors, false);
  });

  test("finishes removing a behavior whose cleanup throws", () => {
    EditorPreview()(BrokenTeardown);
    const { world, actor, preview, errors } = createPreviews();
    const component = preview("BrokenTeardown");
    assert.ok(component);
    let released = false;
    component.addTeardown(() => {
      released = true;
    });
    actor.removeComponent(component);
    world.sceneManager.endFrame();
    assert.equal(released, true);
    assert.equal(errors.length, 1);
  });

  test("lets the error of a behavior in play through", () => {
    const { world, actor } = createPreviews();
    actor.addComponent(BrokenUpdate);
    world.sceneManager.beginFrame();
    assert.throws(() => world.sceneManager.update(0.5), /boom/);
  });
});
