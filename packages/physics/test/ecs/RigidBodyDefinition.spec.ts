// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  type Actor,
  ActorComponent,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  COLLIDER_SETTINGS_DEFAULTS,
  RigidBody,
  RIGID_BODY_DEFAULTS,
  type RigidBodySettings
} from "#src/ecs/RigidBody.ts";
import {
  RigidBodyDefinition,
  type RigidBodyEditView
} from "#src/ecs/RigidBodyDefinition.ts";
import { createPhysicsHarness } from "../helpers/fakePhysics.ts";

class SketchedBody extends ActorComponent implements RigidBodyEditView {
  settings: Readonly<RigidBodySettings>;

  constructor(
    actor: Actor<any>,
    settings: Readonly<RigidBodySettings>
  ) {
    super({
      actor,
      typeName: "SketchedBody"
    });
    this.settings = settings;
  }

  draw(
    settings: Readonly<RigidBodySettings>
  ): void {
    this.settings = settings;
  }
}

function setup(
  mode: Systems.SceneMode
) {
  const { world, physics } = createPhysicsHarness();
  const definition = new RigidBodyDefinition(SketchedBody);

  return {
    actor: world.createActor("thing"),
    physics,
    definition,
    create: (data: Systems.JSONObject) => definition.create(
      world.createActor("created"),
      definition.parse(data),
      { mode } as Systems.ComponentContext
    )
  };
}

describe("RigidBodyDefinition", () => {
  it("falls back to defaults for missing or invalid fields", () => {
    const { definition } = setup("edit");
    const defaults = COLLIDER_SETTINGS_DEFAULTS;

    assert.deepEqual(
      definition.parse({ kind: "floating", gravityScale: "x" }),
      RIGID_BODY_DEFAULTS
    );
    assert.deepEqual(definition.parse({ colliders: [] }).colliders, []);
    assert.deepEqual(definition.parse({
      colliders: [
        42,
        { shape: { type: "cone" } },
        { shape: { type: "box", halfExtents: { x: 2 } }, offset: { y: 3 } },
        { shape: { type: "sphere" }, groups: { memberships: "all" } },
        { shape: { type: "capsule" }, groups: { memberships: 0b10, filter: 0x1_0005 } }
      ]
    }).colliders, [
      defaults,
      {
        ...defaults,
        shape: { type: "box", halfExtents: { x: 2, y: 0.5, z: 0.5 } },
        offset: { x: 0, y: 3, z: 0 }
      },
      { ...defaults, shape: { type: "sphere", radius: 0.5 } },
      {
        ...defaults,
        shape: { type: "capsule", halfHeight: 0.5, radius: 0.5 },
        groups: { memberships: 0b10, filter: 0b101 }
      }
    ]);
  });

  it("creates and redraws its edit view in edit mode, without a body", () => {
    const { physics, definition, create } = setup("edit");

    const sketch = create({ kind: "kinematic" });

    assert.ok(sketch instanceof SketchedBody);
    assert.equal(sketch.settings.kind, "kinematic");
    assert.equal(definition.apply(sketch, definition.parse({ colliders: [] })), true);
    assert.deepEqual(sketch.settings.colliders, []);
    assert.equal(definition.owns(sketch), false);
    assert.equal(physics.bodies.length, 0);
  });

  it("round-trips every scene field through a RigidBody it asks to rebuild", () => {
    const { definition, create } = setup("play");
    const material = {
      friction: 0.25,
      restitution: 0.4,
      density: 2,
      sensor: true,
      offset: { x: 1, y: 2, z: 3 },
      groups: { memberships: 0b10, filter: 0b101 }
    };
    const data: Systems.JSONObject = {
      kind: "fixed",
      linearDamping: 0.1,
      angularDamping: 0.2,
      gravityScale: 0.5,
      ccd: true,
      lockRotations: true,
      colliders: [
        { ...material, shape: { type: "box", halfExtents: { x: 1, y: 2, z: 3 } } },
        { ...material, shape: { type: "sphere", radius: 2 } },
        { ...material, shape: { type: "capsule", halfHeight: 1, radius: 0.25 } }
      ]
    };

    const component = create(data);

    assert.ok(component instanceof RigidBody);
    assert.equal(definition.className, RigidBody.name);
    assert.ok(component.actor.findComponent("RigidBody") === component);
    assert.equal(definition.owns(component), true);
    assert.equal(definition.apply(component, definition.parse({})), false);
    assert.deepEqual(definition.capture(component), data);
  });

  it("neither owns nor saves a RigidBody with a trimesh collider made in code", () => {
    const { actor, definition } = setup("play");
    const component = actor.addComponentAndGet(RigidBody, {
      colliders: [
        {},
        {
          shape: {
            type: "trimesh",
            vertices: new Float32Array(9),
            indices: new Uint32Array([0, 1, 2])
          }
        }
      ]
    });

    assert.equal(definition.owns(component), false);
    assert.throws(() => definition.capture(component), /trimesh collider cannot be saved/);
  });

  it("does not own a subclass, which would come back as a plain RigidBody", () => {
    const { actor, definition } = setup("play");
    class Crate extends RigidBody {}

    assert.equal(definition.owns(actor.addComponentAndGet(Crate, {})), false);
  });
});
