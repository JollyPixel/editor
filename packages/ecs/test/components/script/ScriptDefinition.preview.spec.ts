// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetReference } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { Actor } from "../../../src/actor/Actor.ts";
import {
  Behavior,
  EditorPreview,
  InputListener,
  SceneProperty,
  SCRIPT_MODULE_ASSET,
  ScriptDefinition,
  type ScriptAssets,
  type ScriptModule
} from "../../../src/index.ts";
import { ComponentBindings } from "../../../src/systems/scene/file/definitions/ComponentBindings.ts";
import {
  ComponentAssets,
  type ComponentContext
} from "../../../src/systems/scene/file/definitions/ComponentDefinition.ts";
import { createSceneSetup } from "../../helpers/scene/sceneSetup.ts";
import { createWarningLogger } from "../../helpers/scene/sceneFile.ts";

// CONSTANTS
const kScriptReference = new AssetReference("platform-script", SCRIPT_MODULE_ASSET);

class Platform extends Behavior {
  distance = 9;
  steps = 0;

  fixedUpdate() {
    this.steps++;
  }
}
SceneProperty({ type: "number" })(Platform.prototype, "distance");
EditorPreview()(Platform);

class Player extends Behavior {}

class Listener extends Behavior {
  onKeyDown() {
    return;
  }
}
InputListener("keyboard.down")(Listener.prototype, "onKeyDown");
EditorPreview()(Listener);

class Broken extends Behavior {
  update() {
    throw new Error("boom");
  }
}
EditorPreview()(Broken);

class BrokenAwake extends Behavior {
  awake() {
    throw new Error("boom");
  }
}
EditorPreview()(BrokenAwake);

class BrokenDriven extends Behavior {
  fixedUpdates = 0;

  awake() {
    this.drive({
      step() {
        throw new Error("boom");
      }
    });
  }

  fixedUpdate() {
    this.fixedUpdates++;
  }
}
EditorPreview()(BrokenDriven);

const kModule: ScriptModule = {
  Platform,
  Player,
  Listener,
  Broken,
  BrokenAwake,
  BrokenDriven
};

function editContext(
  definition: ScriptDefinition
): ComponentContext<ScriptAssets> {
  return {
    mode: "edit",
    preview: true,
    bindings: ComponentBindings.NONE,
    assets: new ComponentAssets(
      definition.assets,
      { script: kScriptReference.toJSON() },
      {
        resolve: <TValue>() => kModule as TValue
      }
    )
  };
}

function createPreview(
  behavior: string
) {
  const { logger, warnings, errors } = createWarningLogger();
  const { world } = createSceneSetup({ logger });
  const actor = new Actor(world as any, { name: "platform" });
  actor.awake();
  const definition = new ScriptDefinition();
  const data = definition.parse({ behavior, properties: { distance: 4 } });
  const component = definition.createPreview(actor, data, kModule, editContext(definition).assets);

  return { actor, definition, data, component, warnings, errors };
}

describe("Components.ScriptDefinition preview", () => {
  test("builds a behavior marked for the editor preview while the scene previews it", () => {
    const { actor, component, warnings } = createPreview("Platform");

    assert.ok(component instanceof Platform);
    assert.strictEqual(component.previewing, true);
    assert.strictEqual(component.distance, 4);
    assert.strictEqual(component.constructor.name, "Platform");
    assert.deepEqual([...actor.components], [component]);
    assert.strictEqual(warnings().length, 0);
  });

  test("builds nothing from create in edit mode, even in a preview", () => {
    const { logger } = createWarningLogger();
    const { world } = createSceneSetup({ logger });
    const actor = new Actor(world as any, { name: "platform" });
    const definition = new ScriptDefinition();

    const component = definition.create(
      actor,
      definition.parse({ behavior: "Platform" }),
      editContext(definition)
    );

    assert.strictEqual(component, null);
    assert.deepEqual([...actor.components], []);
  });

  test("builds nothing, silently, for a behavior not marked for the editor preview", () => {
    const { component, warnings } = createPreview("Player");

    assert.strictEqual(component, null);
    assert.strictEqual(warnings().length, 0);
  });

  test("builds nothing, silently, while the behavior is missing from the module", () => {
    const { component, warnings } = createPreview("Jumper");

    assert.strictEqual(component, null);
    assert.strictEqual(warnings().length, 0);
  });

  test("binds no input listener while previewing", () => {
    const { component } = createPreview("Listener");

    assert.ok(component instanceof Listener);
  });

  test("stops a behavior whose hook throws and reports the error", () => {
    const { component, errors } = createPreview("Broken");
    const broken = component as Broken;

    assert.doesNotThrow(() => broken.update());
    assert.strictEqual(broken.needUpdate, false);
    assert.strictEqual(broken.pendingForDestruction, true);
    assert.strictEqual(errors().length, 1);
  });

  test("stops a behavior whose awake throws", () => {
    const { component, errors } = createPreview("BrokenAwake");

    assert.ok(component instanceof BrokenAwake);
    assert.strictEqual(component.pendingForDestruction, true);
    assert.strictEqual(errors().length, 1);
  });

  test("stops a behavior whose driven object throws", () => {
    const { actor, component, errors } = createPreview("BrokenDriven");
    const { sceneManager } = actor.world;

    sceneManager.beginFrame();
    assert.doesNotThrow(() => sceneManager.fixedUpdate(0.5));

    assert.ok(component instanceof BrokenDriven);
    assert.strictEqual(component.pendingForDestruction, true);
    assert.strictEqual(component.fixedUpdates, 0);
    assert.strictEqual(errors().length, 1);
  });

  test("builds every preview of a behavior from the same class", () => {
    const { actor, definition, data, component } = createPreview("Platform");

    const again = definition.createPreview(actor, data, kModule, editContext(definition).assets);

    assert.ok(again instanceof Platform);
    assert.strictEqual(again.constructor, component?.constructor);
  });
});
