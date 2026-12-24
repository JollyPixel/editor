// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  PhysicsSystem,
  type ActorContact
} from "#src/ecs/PhysicsSystem.ts";
import { RigidBody } from "#src/ecs/RigidBody.ts";
import type {
  Ray,
  ShapeCast
} from "#src/index.ts";
import {
  createPhysicsHarness,
  FAKE_BACKEND
} from "../helpers/fakePhysics.ts";

// CONSTANTS
const kSphere = { type: "sphere", radius: 1 } as const;
const kUp = { x: 0, y: 1, z: 0 };
const kOrigin = { x: 0, y: 0, z: 0 };

describe("PhysicsSystem", () => {
  it("is required before a physics component can be added", () => {
    const actor = new Systems.HeadlessWorld().createActor("box");

    assert.throws(() => actor.addComponentAndGet(RigidBody), /No PhysicsSystem/);
  });

  it("creates its physics world from the backend with the given options", () => {
    const gravity = { x: 0, y: -1.62, z: 0 };
    const { world, system } = createPhysicsHarness({ gravity });

    assert.deepEqual(system.physics.gravity, gravity);
    assert.equal(PhysicsSystem.require(world), system);
  });

  it("refuses a second system without creating its physics world", () => {
    const { world, physics } = createPhysicsHarness();
    const backend = {
      ...FAKE_BACKEND,
      createWorld: () => assert.fail("created a second physics world")
    };

    assert.throws(() => PhysicsSystem.attach(world, backend), /already attached/);
    assert.throws(() => new PhysicsSystem(world, physics), /already attached/);
  });

  it("steps the physics world once per fixed step, in seconds, until disposed", () => {
    const { world, physics, system, tick } = createPhysicsHarness();

    tick(3);
    system.dispose();
    tick();

    const step = ["step", 1000 / 60 / 1000];
    assert.deepEqual(physics.calls, [step, step, step]);
    assert.equal(physics.disposed, true);
    assert.throws(() => PhysicsSystem.require(world), /No PhysicsSystem/);
  });

  it("names the owning actor in query results, or null for a loose body", () => {
    const { world, physics, system } = createPhysicsHarness();
    const terrain = world.createActor("terrain");
    const ground = system.ownedBodies(terrain)
      .createBody({ kind: "fixed" })
      .attach({ shape: kSphere });
    const loose = physics.createBody({ kind: "dynamic" }).attach({ shape: kSphere });
    const ray: Ray = { origin: kUp, direction: kUp, maxDistance: 100 };
    const cast: ShapeCast = {
      shape: kSphere,
      position: kUp,
      direction: kUp,
      maxDistance: 10
    };
    const hit = { collider: ground, distance: 1, point: kOrigin, normal: kUp };

    assert.equal(system.castRay(ray), null);
    physics.castRay = (query) => (query === ray ? hit : null);
    physics.castShape = (query) => (query === cast ? { ...hit, collider: loose } : null);
    physics.overlapShape = (query) => (query === cast ? [ground, loose] : []);

    assert.deepEqual(system.castRay(ray), { ...hit, actor: terrain });
    assert.deepEqual(system.castShape(cast), { ...hit, collider: loose, actor: null });
    assert.deepEqual(system.overlapShape(cast), [
      { collider: ground, actor: terrain },
      { collider: loose, actor: null }
    ]);
  });

  it("reports a contact to each owner with its own collider and the other actor", () => {
    const { world, physics, system, tick } = createPhysicsHarness();
    const player = world.createActor("player").addComponentAndGet(RigidBody);
    const terrain = world.createActor("terrain");
    const seen: [string, ActorContact][] = [];
    const ground = system
      .ownedBodies(terrain, (contact) => seen.push(["ground", contact]))
      .createBody({ kind: "fixed" })
      .attach({ shape: kSphere });
    const loose = physics.createBody({ kind: "dynamic" }).attach({ shape: kSphere });
    player.contactStarted.connect((contact) => seen.push(["started", contact]));
    player.contactEnded.connect((contact) => seen.push(["ended", contact]));
    const [first] = player.colliders;
    const touch = { point: { x: 1, y: 2, z: 3 }, normal: kUp };

    physics.pendingContacts.push(
      { started: true, first, second: ground, touch },
      { started: false, first, second: ground, touch: null },
      { started: true, first: loose, second: ground, touch: null }
    );
    tick();

    const toPlayer = { collider: first, other: ground, actor: terrain };
    const toGround = { collider: ground, other: first, actor: player.actor };
    const reversed = { ...touch, normal: { x: 0, y: -1, z: 0 } };
    assert.deepEqual(seen, [
      ["started", { ...toPlayer, started: true, touch }],
      ["ground", { ...toGround, started: true, touch: reversed }],
      ["ended", { ...toPlayer, started: false, touch: null }],
      ["ground", { ...toGround, started: false, touch: null }],
      ["ground", { ...toGround, started: true, other: loose, actor: null, touch: null }]
    ]);
  });
});
