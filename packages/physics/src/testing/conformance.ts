// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Vector3Like } from "@jolly-pixel/math";

// Import Internal Dependencies
import type { TrimeshShape } from "../ColliderShape.ts";
import type { PhysicsBody } from "../PhysicsBody.ts";
import type { PhysicsCollider } from "../PhysicsCollider.ts";
import type {
  ContactEvent,
  PhysicsWorld
} from "../PhysicsWorld.ts";

// CONSTANTS
const kStep = 1 / 60;
const kGridCells = 24;
const kZeroGravity = {
  x: 0,
  y: 0,
  z: 0
};
const kHalfTurnY = {
  x: 0,
  y: 1,
  z: 0,
  w: 0
};
const kSphere = {
  shape: {
    type: "sphere",
    radius: 0.5
  }
} as const;
const kDownFromAbove = {
  origin: {
    x: 0,
    y: 10,
    z: 0
  },
  direction: {
    x: 0,
    y: -1,
    z: 0
  },
  maxDistance: 100
};

export interface PhysicsConformanceCase {
  name: string;
  run(world: PhysicsWorld): void;
}

export const BODY_LIFECYCLE_CASES: readonly PhysicsConformanceCase[] = [
  {
    name: "creates a body at its description pose, or at the origin",
    run(world) {
      const placed = world.createBody({
        kind: "kinematic",
        position: { x: 1, y: 2, z: 3 },
        rotation: kHalfTurnY
      });
      const origin = world.createBody({ kind: "fixed" });

      assert.equal(placed.kind, "kinematic");
      assert.deepEqual(placed.position, { x: 1, y: 2, z: 3 });
      assert.deepEqual(placed.rotation, kHalfTurnY);
      assert.deepEqual(origin.position, { x: 0, y: 0, z: 0 });
      assert.deepEqual(origin.rotation, { x: 0, y: 0, z: 0, w: 1 });
    }
  },
  {
    name: "teleports a body, keeping its rotation when none is given",
    run(world) {
      const body = world.createBody({ kind: "dynamic" });

      body.teleport({ x: 5, y: 0, z: 0 }, kHalfTurnY);
      body.teleport({ x: 6, y: 0, z: 0 });

      assert.deepEqual(body.position, { x: 6, y: 0, z: 0 });
      assert.deepEqual(body.rotation, kHalfTurnY);
    }
  },
  {
    name: "reads back the velocities it was given",
    run(world) {
      const body = world.createBody({ kind: "dynamic" });
      body.attach(kSphere);

      body.linearVelocity = { x: 0, y: 0, z: -3 };
      body.angularVelocity = { x: 0, y: 1, z: 0 };

      assert.deepEqual(body.linearVelocity, { x: 0, y: 0, z: -3 });
      assert.deepEqual(body.angularVelocity, { x: 0, y: 1, z: 0 });
    }
  },
  {
    name: "attaches colliders that know their body and sensor flag",
    run(world) {
      const body = world.createBody({ kind: "fixed" });

      const solid = body.attach(kSphere);
      const sensor = body.attach({
        ...kSphere,
        sensor: true
      });

      assert.equal(solid.body, body);
      assert.equal(solid.sensor, false);
      assert.equal(sensor.sensor, true);
    }
  },
  {
    name: "rejects a removed body but ignores a second removal",
    run(world) {
      const body = world.createBody({ kind: "dynamic" });

      body.remove();
      body.remove();

      assert.throws(() => body.position);
      assert.throws(() => body.attach(kSphere));
      assert.throws(() => body.applyImpulse({ x: 1, y: 0, z: 0 }));
    }
  },
  {
    name: "rejects new bodies and steps once disposed",
    run(world) {
      world.dispose();
      world.dispose();

      assert.throws(() => world.createBody({ kind: "fixed" }));
      assert.throws(() => world.step(kStep));
    }
  }
];

export const SIMULATION_CASES: readonly PhysicsConformanceCase[] = [
  {
    name: "drops a dynamic box onto fixed ground where it comes to rest",
    run(world) {
      addGround(world);
      const box = addUnitBox(world, { x: 0, y: 3, z: 0 });

      runSteps(world, 180);

      assertNear(box.position.y, 0.5, 0.02);
      assertNear(box.linearVelocity.y, 0, 0.01);
    }
  },
  {
    name: "moves a kinematic body to its target on the next step",
    run(world) {
      const platform = world.createBody({ kind: "kinematic" });

      platform.moveTo({ x: 1, y: 2, z: 3 });
      assert.deepEqual(platform.position, { x: 0, y: 0, z: 0 });
      world.step(kStep);

      assertNear(platform.position.x, 1, 1e-3);
      assertNear(platform.position.y, 2, 1e-3);
      assertNear(platform.position.z, 3, 1e-3);
    }
  },
  {
    name: "holds a kinematic body at its target when no new target is given",
    run(world) {
      const platform = world.createBody({ kind: "kinematic" });

      platform.moveTo({ x: 1, y: 0, z: 0 });
      runSteps(world, 3);

      assertNear(platform.position.x, 1, 1e-3);
      assertNear(platform.linearVelocity.x, 0, 1e-3);
    }
  },
  {
    name: "rests a box on the counter-clockwise front face of a fixed trimesh",
    run(world) {
      const ground = world.createBody({ kind: "fixed" });
      ground.attach({
        shape: {
          type: "trimesh",
          vertices: new Float32Array([
            -5, 0, -5,
            5, 0, -5,
            5, 0, 5,
            -5, 0, 5
          ]),
          indices: new Uint32Array([0, 2, 1, 0, 3, 2])
        }
      });
      const box = addUnitBox(world, { x: 0, y: 2, z: 0 });

      runSteps(world, 120);

      assertNear(box.position.y, 0.5, 0.02);
    }
  },
  {
    name: "drops a box through the back face of a fixed trimesh",
    run(world) {
      const ground = world.createBody({ kind: "fixed" });
      ground.attach({
        shape: {
          type: "trimesh",
          vertices: new Float32Array([
            -5, 0, -5,
            5, 0, -5,
            5, 0, 5,
            -5, 0, 5
          ]),
          indices: new Uint32Array([0, 1, 2, 0, 2, 3])
        }
      });
      const box = addUnitBox(world, { x: 0, y: 2, z: 0 });

      runSteps(world, 120);

      assert.ok(box.position.y < -1, "the box should fall through the back face");
    }
  },
  {
    name: "rolls a ball across the shared edges of a trimesh without lifting off",
    run(world) {
      world.createBody({ kind: "fixed" }).attach({
        shape: gridTrimesh(kGridCells, 4)
      });
      const ball = world.createBody({
        kind: "dynamic",
        position: { x: 1, y: 0.55, z: 0 }
      });
      ball.attach(kSphere);
      runSteps(world, 60);
      const restY = ball.position.y;

      let highest = restY;
      for (let step = 0; step < 150 && ball.position.x < kGridCells - 4; step++) {
        ball.linearVelocity = {
          ...ball.linearVelocity,
          x: 9
        };
        world.step(kStep);
        highest = Math.max(highest, ball.position.y);
      }

      assert.ok(ball.position.x > kGridCells / 2, "the ball should roll past the middle");
      assertNear(highest, restY, 0.01);
    }
  },
  {
    name: "changes velocity by impulse divided by mass",
    run(world) {
      world.gravity = kZeroGravity;
      const box = addUnitBox(world, { x: 0, y: 0, z: 0 });

      box.applyImpulse({ x: 2, y: 0, z: 0 });

      assertNear(box.linearVelocity.x, 2, 1e-6);
    }
  },
  {
    name: "applies a force during the next step only",
    run(world) {
      world.gravity = kZeroGravity;
      const box = addUnitBox(world, { x: 0, y: 0, z: 0 });

      box.applyForce({ x: 60, y: 0, z: 0 });
      world.step(kStep);
      const afterFirstStep = box.linearVelocity.x;
      world.step(kStep);

      assertNear(afterFirstStep, 1, 1e-4);
      assert.equal(box.linearVelocity.x, afterFirstStep);
    }
  },
  {
    name: "applies gravity scale and a changed world gravity",
    run(world) {
      world.gravity = kZeroGravity;
      const floating = world.createBody({
        kind: "dynamic",
        gravityScale: 0
      });
      floating.attach(kSphere);
      const falling = addUnitBox(world, { x: 5, y: 0, z: 0 });

      world.gravity = { x: 0, y: -10, z: 0 };
      runSteps(world, 10);

      assert.deepEqual(world.gravity, { x: 0, y: -10, z: 0 });
      assert.equal(floating.position.y, 0);
      assert.ok(falling.position.y < 0, `y = ${falling.position.y}`);
    }
  },
  {
    name: "casts a ray to the nearest hit with its distance, point and normal",
    run(world) {
      world.gravity = kZeroGravity;
      addGround(world);
      const box = addUnitBox(world, { x: 0, y: 2, z: 0 });
      world.step(kStep);

      const hit = world.castRay({
        ...kDownFromAbove,
        direction: { x: 0, y: -2, z: 0 }
      });

      assert.ok(hit !== null);
      assert.equal(hit.collider.body, box);
      assertNear(hit.distance, 7.5, 1e-4);
      assertNear(hit.point.y, 2.5, 1e-4);
      assertNear(hit.normal.y, 1, 1e-4);
    }
  },
  {
    name: "casts a ray past the excluded body",
    run(world) {
      world.gravity = kZeroGravity;
      const ground = addGround(world);
      const box = addUnitBox(world, { x: 0, y: 2, z: 0 });
      world.step(kStep);

      const hit = world.castRay({
        ...kDownFromAbove,
        exclude: box
      });

      assert.equal(hit?.collider.body, ground);
    }
  },
  {
    name: "casts no hit past the max distance or for a zero direction",
    run(world) {
      addGround(world);
      world.step(kStep);

      assert.equal(world.castRay({
        ...kDownFromAbove,
        maxDistance: 5
      }), null);
      assert.equal(world.castRay({
        ...kDownFromAbove,
        direction: { x: 0, y: 0, z: 0 }
      }), null);
    }
  },
  {
    name: "no longer hits a detached collider or a removed body",
    run(world) {
      const anchor = world.createBody({ kind: "fixed" });
      const collider = anchor.attach(kSphere);
      const box = addUnitBox(world, { x: 3, y: 0, z: 0 });
      world.step(kStep);

      collider.detach();
      collider.detach();
      box.remove();
      world.step(kStep);

      assert.equal(world.castRay(kDownFromAbove), null);
      assert.equal(world.castRay({
        ...kDownFromAbove,
        origin: { x: 3, y: 10, z: 0 }
      }), null);
    }
  },
  {
    name: "reports a started contact on landing, and an ended one on leaving",
    run(world) {
      const ground = addGround(world);
      const box = addUnitBox(world, { x: 0, y: 1, z: 0 });
      const events: ContactEvent[] = [];

      for (let index = 0; index < 60; index++) {
        world.step(kStep);
        world.drainContacts((event) => events.push(event));
      }
      box.teleport({ x: 0, y: 20, z: 0 });
      world.step(kStep);
      world.drainContacts((event) => events.push(event));

      assert.deepEqual(
        events.map(({ started, first, second }) => [
          started,
          new Set([first.body, second.body])
        ]),
        [
          [true, new Set([ground, box])],
          [false, new Set([ground, box])]
        ]
      );
    }
  },
  {
    name: "lets a body fall through a sensor while reporting the contact",
    run(world) {
      const trigger = world.createBody({ kind: "fixed" });
      const sensor = trigger.attach({
        shape: {
          type: "box",
          halfExtents: { x: 5, y: 0.1, z: 5 }
        },
        sensor: true
      });
      const box = addUnitBox(world, { x: 0, y: 1, z: 0 });
      const touched: boolean[] = [];

      for (let index = 0; index < 60; index++) {
        world.step(kStep);
        world.drainContacts((event) => {
          if (event.first === sensor || event.second === sensor) {
            touched.push(event.started);
          }
        });
      }

      assert.deepEqual(touched, [true, false]);
      assert.ok(box.position.y < -1, `y = ${box.position.y}`);
    }
  },
  {
    name: "gives a started contact a touch with a normal from first to second, and an ended one none",
    run(world) {
      const ground = addGround(world);
      const box = addUnitBox(world, { x: 0, y: 1, z: 0 });
      const events: ContactEvent[] = [];

      for (let index = 0; index < 60; index++) {
        world.step(kStep);
        world.drainContacts((event) => events.push(event));
      }
      box.teleport({ x: 0, y: 20, z: 0 });
      world.step(kStep);
      world.drainContacts((event) => events.push(event));

      assert.equal(events.length, 2);
      const [{ first, touch }, ended] = events;
      assert.ok(touch !== null);
      assertNear(touch.point.y, 0, 0.05);
      assertNear(touch.normal.y, first.body === ground ? 1 : -1, 1e-3);
      assert.equal(ended.touch, null);
    }
  },
  {
    name: "reports sensor contacts without a touch",
    run(world) {
      const trigger = world.createBody({ kind: "fixed" });
      trigger.attach({
        shape: {
          type: "box",
          halfExtents: { x: 5, y: 0.1, z: 5 }
        },
        sensor: true
      });
      addUnitBox(world, { x: 0, y: 1, z: 0 });
      const touches: unknown[] = [];

      for (let index = 0; index < 60; index++) {
        world.step(kStep);
        world.drainContacts(({ touch }) => touches.push(touch));
      }

      assert.deepEqual(touches, [null, null]);
    }
  },
  {
    name: "reports no contact between two sensors",
    run(world) {
      const trigger = world.createBody({ kind: "fixed" });
      trigger.attach({
        ...kSphere,
        sensor: true
      });
      const probe = world.createBody({
        kind: "dynamic",
        position: { x: 0, y: 2, z: 0 }
      });
      probe.attach({
        ...kSphere,
        sensor: true
      });
      const events: ContactEvent[] = [];

      for (let index = 0; index < 60; index++) {
        world.step(kStep);
        world.drainContacts((event) => events.push(event));
      }

      assert.ok(probe.position.y < -1, `y = ${probe.position.y}`);
      assert.deepEqual(events, []);
    }
  },
  {
    name: "lets colliders in groups that filter each other out pass through",
    run(world) {
      const ground = world.createBody({ kind: "fixed" });
      ground.attach({
        shape: {
          type: "box",
          halfExtents: { x: 10, y: 0.5, z: 10 }
        },
        offset: { x: 0, y: -0.5, z: 0 },
        groups: { memberships: 0b01, filter: 0b11 }
      });
      const ghost = world.createBody({
        kind: "dynamic",
        position: { x: 0, y: 1, z: 0 }
      });
      ghost.attach({
        ...kSphere,
        groups: { memberships: 0b10, filter: 0b10 }
      });
      const events: ContactEvent[] = [];

      for (let index = 0; index < 60; index++) {
        world.step(kStep);
        world.drainContacts((event) => events.push(event));
      }

      assert.ok(ghost.position.y < -1, `y = ${ghost.position.y}`);
      assert.deepEqual(events, []);
    }
  },
  {
    name: "casts a ray past sensors and colliders outside its groups",
    run(world) {
      const ground = addGround(world);
      const trigger = world.createBody({
        kind: "fixed",
        position: { x: 0, y: 5, z: 0 }
      });
      trigger.attach({
        ...kSphere,
        sensor: true
      });
      const shelf = world.createBody({
        kind: "fixed",
        position: { x: 0, y: 3, z: 0 }
      });
      shelf.attach({
        ...kSphere,
        groups: { memberships: 0b10, filter: 0b11 }
      });
      world.step(kStep);

      assert.equal(world.castRay(kDownFromAbove)?.collider.body, shelf);
      assert.equal(world.castRay({
        ...kDownFromAbove,
        filter: 0b01
      })?.collider.body, ground);
    }
  },
  {
    name: "casts a shape to the nearest hit with its distance, point and normal",
    run(world) {
      world.gravity = kZeroGravity;
      const ground = addGround(world);
      world.step(kStep);

      const hit = world.castShape({
        shape: kSphere.shape,
        position: { x: 0, y: 10, z: 0 },
        direction: { x: 0, y: -3, z: 0 },
        maxDistance: 100
      });

      assert.ok(hit !== null);
      assert.equal(hit.collider.body, ground);
      assertNear(hit.distance, 9.5, 0.02);
      assertNear(hit.point.y, 0, 0.02);
      assertNear(hit.normal.y, 1, 1e-3);
    }
  },
  {
    name: "casts a rotated box past the excluded body and within its max distance",
    run(world) {
      world.gravity = kZeroGravity;
      const ground = addGround(world);
      const box = addUnitBox(world, { x: 0, y: 3, z: 0 });
      world.step(kStep);
      const cast = {
        shape: {
          type: "box",
          halfExtents: { x: 2, y: 0.25, z: 0.25 }
        },
        position: { x: 0, y: 10, z: 0 },
        rotation: { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 },
        direction: { x: 0, y: -1, z: 0 },
        maxDistance: 100
      } as const;

      const hit = world.castShape({
        ...cast,
        exclude: box
      });

      assert.ok(hit !== null);
      assert.equal(hit.collider.body, ground);
      assertNear(hit.distance, 8, 0.02);
      assert.equal(world.castShape({
        ...cast,
        maxDistance: 4
      }), null);
      assert.equal(world.castShape({
        ...cast,
        direction: { x: 0, y: 0, z: 0 }
      }), null);
    }
  },
  {
    name: "lists the colliders overlapping a shape, past sensors and excluded bodies",
    run(world) {
      world.gravity = kZeroGravity;
      const ground = addGround(world);
      const box = addUnitBox(world, { x: 0, y: 0.5, z: 0 });
      const far = addUnitBox(world, { x: 6, y: 0.5, z: 0 });
      const trigger = world.createBody({ kind: "fixed" });
      trigger.attach({
        ...kSphere,
        sensor: true
      });
      world.step(kStep);
      const overlap = {
        shape: kSphere.shape,
        position: { x: 0, y: 0.25, z: 0 }
      };

      assert.deepEqual(colliderBodies(world.overlapShape(overlap)), new Set([ground, box]));
      assert.deepEqual(colliderBodies(world.overlapShape({
        ...overlap,
        exclude: ground
      })), new Set([box]));
      assert.ok(!colliderBodies(world.overlapShape(overlap)).has(far));
    }
  }
];

function colliderBodies(
  colliders: readonly PhysicsCollider[]
): Set<PhysicsBody> {
  return new Set(colliders.map((collider) => collider.body));
}

function addGround(
  world: PhysicsWorld
): PhysicsBody {
  const ground = world.createBody({ kind: "fixed" });
  ground.attach({
    shape: {
      type: "box",
      halfExtents: { x: 10, y: 0.5, z: 10 }
    },
    offset: { x: 0, y: -0.5, z: 0 }
  });

  return ground;
}

function gridTrimesh(
  columns: number,
  rows: number
): TrimeshShape {
  const vertices: number[] = [];
  for (let x = 0; x <= columns; x++) {
    for (let z = 0; z <= rows; z++) {
      vertices.push(x, 0, z - (rows / 2));
    }
  }

  const indices: number[] = [];
  const stride = rows + 1;
  for (let x = 0; x < columns; x++) {
    for (let z = 0; z < rows; z++) {
      const corner = (x * stride) + z;
      indices.push(
        corner,
        corner + 1,
        corner + stride + 1,
        corner,
        corner + stride + 1,
        corner + stride
      );
    }
  }

  return {
    type: "trimesh",
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices)
  };
}

function addUnitBox(
  world: PhysicsWorld,
  position: Vector3Like
): PhysicsBody {
  const body = world.createBody({
    kind: "dynamic",
    position
  });
  body.attach({
    shape: {
      type: "box",
      halfExtents: { x: 0.5, y: 0.5, z: 0.5 }
    }
  });

  return body;
}

function runSteps(
  world: PhysicsWorld,
  steps: number
): void {
  for (let index = 0; index < steps; index++) {
    world.step(kStep);
  }
}

function assertNear(
  actual: number,
  expected: number,
  tolerance: number
): void {
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`
  );
}
