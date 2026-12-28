// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PHYSICS_CONTRACT } from "@jolly-pixel/physics";
import {
  BODY_LIFECYCLE_CASES,
  SIMULATION_CASES
} from "@jolly-pixel/physics/testing";

// Import Internal Dependencies
import { PHYSICS_BACKEND } from "#src/backendModule.ts";
import { RapierBackend } from "#src/RapierBackend.ts";

// CONSTANTS
const kBackend = await RapierBackend.load();
const kSphere = { type: "sphere", radius: 0.5 } as const;

describe("RapierWorld", () => {
  for (const { name, run } of [...BODY_LIFECYCLE_CASES, ...SIMULATION_CASES]) {
    it(name, (t) => {
      const world = kBackend.createWorld();
      t.after(() => world.dispose());
      run(world);
    });
  }

  it("applies every world, body and collider option, with inherited rotation components", (t) => {
    const gravity = { x: 1, y: 2, z: 3 };
    const halfTurn = { x: 0, y: 1, z: 0, w: 0 };
    const rotation = Object.create(halfTurn);
    const world = kBackend.createWorld({ gravity });
    t.after(() => world.dispose());
    const body = world.createBody({
      kind: "dynamic",
      rotation,
      linearDamping: 0.25,
      angularDamping: 0.5,
      ccd: true,
      lockRotations: true
    });
    const { native } = body.attach({
      shape: kSphere,
      rotation,
      friction: 0.25,
      restitution: 0.75,
      density: 4
    });
    body.native.applyTorqueImpulse({ x: 0, y: 5, z: 0 }, true);

    assert.deepEqual(world.gravity, gravity);
    assert.deepEqual(body.rotation, halfTurn);
    assert.deepEqual({ ...native.rotationWrtParent() }, halfTurn);
    assert.deepEqual([body.native.linearDamping(), body.native.angularDamping()], [0.25, 0.5]);
    assert.equal(body.native.isCcdEnabled(), true);
    assert.equal(body.angularVelocity.y, 0);
    assert.deepEqual([native.friction(), native.restitution(), native.density()], [0.25, 0.75, 4]);
  });

  it("forgets the contacts and forces of a removed body", (t) => {
    const world = kBackend.createWorld();
    t.after(() => world.dispose());
    world.createBody({ kind: "fixed" }).attach({ shape: kSphere });
    const body = world.createBody({ kind: "dynamic" });
    body.attach({ shape: kSphere });
    let contacts = 0;

    world.step(0.5);
    body.applyForce({ x: 1, y: 0, z: 0 });
    body.remove();
    world.step(0.5);
    world.drainContacts(() => contacts++);

    assert.equal(contacts, 0);
    assert.equal(world.native.bodies.len(), 1);
    assert.equal(world.native.timestep, 0.5);
  });
});

describe("PHYSICS_BACKEND", () => {
  it("loads the backend for the current contract", async() => {
    assert.equal(PHYSICS_BACKEND.contract, PHYSICS_CONTRACT);
    assert.ok(await PHYSICS_BACKEND.load() instanceof RapierBackend);
  });
});
