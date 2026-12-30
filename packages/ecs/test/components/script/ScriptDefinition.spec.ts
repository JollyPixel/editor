// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetType } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  type Actor,
  Behavior,
  EditorPreview,
  InputListener,
  SceneProperty,
  ScriptDefinition,
  type Vector3Like
} from "../../../src/index.ts";
import {
  ComponentAssets,
  ComponentBindings,
  type SceneMode
} from "../../../src/systems/scene/file/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import { createCaptureLogger } from "../../helpers/captureLogger.ts";

class Mover extends Behavior {
  speed = 5;
  label = "idle";
  offset: Vector3Like = { x: 0, y: 0, z: 0 };
  tint = "#ffffff";
  speedSeenInAwake = 0;

  awake() {
    this.speedSeenInAwake = this.speed;
  }
}
SceneProperty({ type: "number" })(Mover.prototype, "speed");
SceneProperty({ type: "string" })(Mover.prototype, "label");
SceneProperty({ type: "Vector3" })(Mover.prototype, "offset");
SceneProperty({ type: "Color" })(Mover.prototype, "tint");

class TaggedMover extends Mover {
  tag = "red";
}
SceneProperty({ type: "string" })(TaggedMover.prototype, "tag");

class Follower extends Behavior {
  target: Actor | null = null;
  sound: unknown = null;
}
SceneProperty({ type: "Actor" })(Follower.prototype, "target");
SceneProperty({ type: "Sound" })(Follower.prototype, "sound");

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
}

// CONSTANTS
const kSoundAsset = new AssetType<string>("sound");
const kModule = {
  Mover, Follower, Platform, BrokenUpdate, BrokenAwake, BrokenDriven, BrokenConstructor, speed: 3
};
const kMoverDefaults = { speed: 5, label: "idle", offset: [0, 0, 0], tint: "#ffffff" };

function createScripts(
  definition = new ScriptDefinition({ Mover, Follower })
) {
  const { logger, warnings, errors } = createCaptureLogger();
  const world = new HeadlessWorld({ logger });
  const actor = world.createActor("player");
  actor.awake();

  return {
    world, actor, definition, warnings, errors,
    create(
      behavior: string,
      properties: Record<string, any> = {},
      options: { mode?: SceneMode; script?: boolean; sound?: string; } = {}
    ) {
      const { mode = "play", script = false, sound } = options;

      return definition.create(actor, definition.parse({ behavior, properties }), {
        mode,
        preview: mode === "edit",
        bindings: ComponentBindings.NONE,
        assets: new ComponentAssets(definition.assets, {
          script: script ? { id: "player-script", kind: "script" } : null,
          "property:sound": sound === undefined ? null : { id: sound, kind: "sound" }
        }, {
          resolve: ({ id, kind }) => (kind === "script" ? kModule : id) as any
        })
      });
    },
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

test("component assets tell an empty slot from one that has not loaded", () => {
  const assets = new ComponentAssets(new ScriptDefinition().assets, {
    script: { id: "player-script", kind: "script" },
    "property:sound": null
  }, { resolve: () => null });

  assert.deepEqual(
    ["script", "property:sound", "property:other"].map((slot) => assets.has(slot)),
    [true, false, false]
  );
  assert.strictEqual(assets.resolve("script"), null);
});

describe("ScriptDefinition create", () => {
  test("builds the registered behavior with its declared properties converted", () => {
    const { actor, create } = createScripts();
    const mover = create("Mover", {
      speed: 3, label: 4, offset: [0, 1, 0], tint: "#ff0000", extra: [1, 2]
    });
    assert.ok(mover instanceof Mover);
    assert.deepEqual([...actor.components], [mover]);
    assert.equal(mover.speed, 3);
    assert.equal(mover.speedSeenInAwake, 3);
    assert.equal(mover.label, "idle");
    assert.deepEqual(mover.offset, { x: 0, y: 1, z: 0 });
    assert.equal(mover.tint, "#ff0000");
    assert.equal("extra" in mover, false);
  });

  test("builds nothing in edit mode, and warns about a behavior it cannot find in play", () => {
    const { actor, create, warnings } = createScripts();
    assert.equal(create("Mover", {}, { mode: "edit" }), null);
    assert.equal(create("Platform", {}, { mode: "edit", script: true }), null);
    assert.equal(warnings.length, 0);
    assert.equal(create("Jumper"), null);
    assert.equal(create("toString"), null);
    assert.equal(create("speed", {}, { script: true }), null);
    assert.equal(warnings.length, 3);
    assert.deepEqual([...actor.components], []);
  });

  test("builds and owns the behavior its script asset exports under the name", () => {
    const { definition, create } = createScripts(new ScriptDefinition());
    const follower = create("Follower", {}, { script: true });
    assert.ok(follower instanceof Follower);
    assert.equal(definition.owns(follower), true);
    assert.deepEqual(definition.capture(follower), {
      behavior: "Follower",
      properties: {}
    });
  });

  test("resolves an Actor property an older save stored as a persistent id", () => {
    const { world, create, warnings } = createScripts();
    const door = world.createActor("door", { persistentId: "door-1" });
    const follower = create("Follower", { target: "door-1" });
    const lost = create("Follower", { target: "gone" });
    assert.ok(follower instanceof Follower);
    assert.ok(lost instanceof Follower);
    assert.equal(follower.target, door);
    assert.equal(lost.target, null);
    assert.equal(warnings.length, 1);
  });

  test("loads an asset property from its slot once its asset type is known", () => {
    const definition = new ScriptDefinition({ Follower }, { assetTypes: { Sound: kSoundAsset } });
    const follower = createScripts(definition).create("Follower", {}, { sound: "theme" });
    assert.ok(follower instanceof Follower);
    assert.equal(follower.sound, "theme");
    assert.equal(definition.slotType("property:sound", { id: "a", kind: "sound" }), kSoundAsset);
    assert.equal(definition.slotType("property:sound", { id: "a", kind: "texture" }), null);
    assert.equal(definition.slotType("sound", { id: "a", kind: "sound" }), null);
  });
});

describe("ScriptDefinition capture", () => {
  test("writes the declared properties a behavior holds now", () => {
    const { definition, create } = createScripts();
    const mover = create("Mover", { speed: 3 });
    assert.ok(mover instanceof Mover);
    mover.speed = 8;
    mover.offset = { x: 1, y: 2, z: 3 };
    assert.deepEqual(definition.capture(mover), {
      behavior: "Mover",
      properties: { ...kMoverDefaults, speed: 8, offset: [1, 2, 3] }
    });
  });

  test("owns a behavior by its exact class, and writes a subclass property on it only", () => {
    const { actor, definition, create } = createScripts();
    const mover = create("Mover");
    assert.ok(mover);
    const tagged = actor.addComponentAndGet(TaggedMover);
    const taggedDefinition = new ScriptDefinition({ TaggedMover });
    assert.equal(definition.owns(mover), true);
    assert.equal(definition.owns(tagged), false);
    assert.equal(taggedDefinition.owns(mover), false);
    assert.deepEqual(definition.capture(mover).properties, kMoverDefaults);
    assert.deepEqual(taggedDefinition.capture(tagged), {
      behavior: "TaggedMover",
      properties: { ...kMoverDefaults, tag: "red" }
    });
  });
});

describe("ScriptDefinition createPreview", () => {
  test("builds a marked behavior from one class per behavior, without input listeners", () => {
    const { world, actor, preview, warnings } = createScripts();
    world.input = {} as any;
    const platform = preview("Platform");
    const again = preview("Platform");
    assert.ok(platform instanceof Platform);
    assert.equal(platform.previewing, true);
    assert.equal(platform.speed, 4);
    assert.equal(platform.constructor.name, "Platform");
    assert.equal(again?.constructor, platform.constructor);
    assert.deepEqual([...actor.components], [platform, again]);
    assert.equal(preview("Mover"), null);
    assert.equal(preview("Jumper"), null);
    assert.equal(warnings.length, 0);
  });

  for (const broken of [BrokenUpdate, BrokenAwake, BrokenDriven, BrokenConstructor]) {
    test(`stops a behavior that throws and reports the error: ${broken.name}`, () => {
      EditorPreview()(broken);
      const { world: { sceneManager }, preview, errors } = createScripts();
      const component = preview(broken.name);
      sceneManager.beginFrame();
      sceneManager.fixedUpdate(0.5);
      sceneManager.update(0.5);
      sceneManager.update(0.5);
      assert.equal(component?.pendingForDestruction ?? true, true);
      assert.equal(component?.needUpdate ?? false, false);
      assert.equal(component === null, broken === BrokenConstructor);
      assert.equal(errors.length, 1);
    });
  }
});
