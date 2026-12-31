// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { RigidBody } from "#src/ecs/RigidBody.ts";
import {
  createPhysicsHarness,
  type FakeBody,
  type FakeCollider
} from "../helpers/fakePhysics.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kHalfTurnY = { x: 0, y: 1, z: 0, w: 0 };

function colliderDescs(
  { colliders }: RigidBody
) {
  return colliders.map((collider) => (collider as FakeCollider).desc);
}

describe("RigidBody", () => {
  it("creates its body at the actor world pose with its settings", () => {
    const { world } = createPhysicsHarness();
    const parent = world.createActor("parent");
    parent.transform.local.position = { x: 10, y: 0, z: 0 };
    const actor = world.createActor("box", { parent });
    actor.transform.local.position = { x: 0, y: 2, z: 0 };
    actor.transform.local.orientation = kHalfTurnY;

    const { body } = actor.addComponentAndGet(RigidBody, { linearDamping: 0.3 });

    assert.deepEqual((body as FakeBody).desc, {
      kind: "dynamic",
      linearDamping: 0.3,
      angularDamping: 0,
      gravityScale: 1,
      ccd: false,
      lockRotations: false,
      position: { x: 10, y: 2, z: 0 },
      rotation: kHalfTurnY
    });
  });

  it("renders a dynamic body between its last two step poses", () => {
    const { world, tick } = createPhysicsHarness();
    const actor = world.createActor("box");
    actor.transform.local.position = { x: 0, y: 2, z: 0 };
    const { body } = actor.addComponentAndGet(RigidBody);

    tick(0, 0.5);
    assert.equal(actor.transform.global.position.y, 2);

    body.teleport({ x: 0, y: -1, z: 0 }, kHalfTurnY);
    tick(1, 0.5);
    const { y, w } = actor.transform.global.orientation;
    assert.equal(actor.transform.global.position.y, 0.5);
    assert.ok(Math.abs(y - Math.SQRT1_2) < 1e-6 && Math.abs(w - Math.SQRT1_2) < 1e-6);

    body.teleport({ x: 0, y: -3, z: 0 });
    tick(1, 0.25);
    assert.equal(actor.transform.global.position.y, -1.5);
  });

  it("follows the actor when kinematic, and leaves it alone when fixed", () => {
    const { world, physics, tick } = createPhysicsHarness();
    const position = { x: 4, y: 0, z: 0 };
    const actors = (["kinematic", "fixed"] as const).map((kind) => {
      const actor = world.createActor(kind);
      actor.addComponentAndGet(RigidBody, { kind });
      actor.transform.local.position = position;
      actor.transform.local.orientation = kHalfTurnY;

      return actor;
    });

    tick();

    assert.deepEqual(physics.calls.map(([type]) => type), ["moveTo", "step"]);
    assert.deepEqual(physics.calls[0], ["moveTo", position, kHalfTurnY]);
    for (const { name, transform } of actors) {
      assert.deepEqual(transform.global.position, position, name);
    }
  });

  it("teleports without interpolating, keeping its rotation when none is given", () => {
    const { world, tick } = createPhysicsHarness();
    const actor = world.createActor("box");
    const rigidBody = actor.addComponentAndGet(RigidBody);

    rigidBody.teleport({ x: 0, y: 4, z: 0 }, kHalfTurnY);
    rigidBody.teleport({ x: 0, y: 8, z: 0 });
    assert.equal(actor.transform.global.position.y, 8);
    tick(0, 0.5);

    assert.equal(actor.transform.global.position.y, 8);
    assert.deepEqual(actor.transform.global.orientation, kHalfTurnY);
    assert.deepEqual(rigidBody.body.position, { x: 0, y: 8, z: 0 });
    assert.deepEqual(rigidBody.body.rotation, kHalfTurnY);
  });

  it("attaches one unit box by default, or the colliders it is given", () => {
    const { world } = createPhysicsHarness();
    const shape = { type: "sphere", radius: 0.3 } as const;
    const unitBox = {
      shape: { type: "box", halfExtents: { x: 0.5, y: 0.5, z: 0.5 } },
      offset: kOrigin,
      friction: 0.5,
      restitution: 0,
      density: 1,
      sensor: false,
      groups: { memberships: 0xFFFF, filter: 0xFFFF }
    };

    const crate = world.createActor("crate").addComponentAndGet(RigidBody);
    const coin = world.createActor("coin").addComponentAndGet(RigidBody, {
      colliders: [{ shape, sensor: true }, { friction: 0.9 }]
    });

    assert.deepEqual(colliderDescs(crate), [unitBox]);
    assert.deepEqual(colliderDescs(coin), [
      { ...unitBox, shape, sensor: true },
      { ...unitBox, friction: 0.9 }
    ]);
    assert.ok(coin.colliders.every(({ body }) => body === coin.body));
  });

  it("scales collider shapes and offsets by the actor's world scale", () => {
    const { world } = createPhysicsHarness();
    const parent = world.createActor("parent");
    parent.transform.local.scale = { x: 2, y: 2, z: 2 };
    const actor = world.createActor("mirrored plank", { parent });
    actor.transform.local.scale = { x: -2, y: 0.5, z: 1 };
    const indices = new Uint32Array([0, 1, 2]);
    const vertices = new Float32Array([0, 1, 1, 0, 2, 0, 0, 0, 3]);

    const rigidBody = actor.addComponentAndGet(RigidBody, {
      colliders: [
        { offset: { x: 1, y: 1, z: 1 } },
        { shape: { type: "sphere", radius: 0.5 } },
        { shape: { type: "capsule", halfHeight: 1, radius: 0.5 } },
        { shape: { type: "trimesh", vertices, indices } }
      ]
    });

    const descs = colliderDescs(rigidBody);
    assert.deepEqual(descs[0].offset, { x: -4, y: 1, z: 2 });
    assert.deepEqual(descs.map(({ shape }) => shape), [
      { type: "box", halfExtents: { x: 2, y: 0.5, z: 1 } },
      { type: "sphere", radius: 2 },
      { type: "capsule", halfHeight: 1, radius: 2 },
      {
        type: "trimesh",
        vertices: new Float32Array([0, 1, 2, 0, 2, 0, 0, 0, 6]),
        indices
      }
    ]);
  });

  it("removes its body and goes silent when destroyed", () => {
    const { world, physics, tick } = createPhysicsHarness();
    const rigidBody = world.createActor("box").addComponentAndGet(RigidBody);
    const [first] = rigidBody.colliders;
    for (const signal of [rigidBody.contactStarted, rigidBody.contactEnded]) {
      signal.connect(() => assert.fail("reported a contact"));
    }

    rigidBody.actor.removeComponent(rigidBody);
    rigidBody.actor.world.sceneManager.endFrame();
    physics.pendingContacts.push(
      { started: true, first, second: first, touch: null },
      { started: false, first, second: first, touch: null }
    );
    tick();

    assert.equal((rigidBody.body as FakeBody).removed, true);
  });
});
