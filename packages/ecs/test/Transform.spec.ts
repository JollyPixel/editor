// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Mat4 } from "@jolly-pixel/math";

// Import Internal Dependencies
import { Transform } from "../src/actor/transform/Transform.ts";
import { assertClose } from "./helpers/assertClose.ts";

// CONSTANTS
const kQuarterTurn = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };

function transformAt(
  x: number,
  y: number,
  z: number
): Transform {
  const transform = new Transform();
  transform.local.position = { x, y, z };

  return transform;
}

function createChild() {
  const parent = transformAt(2, -1, 4);
  parent.local.eulerAngles = { x: 0.3, y: 1.1, z: 0 };

  return { parent, transform: transformAt(1, 2, 3).attach(parent) };
}

describe("Transform", () => {
  test("reads back the global orientation it was given", () => {
    const { transform } = createChild();
    const length = Math.hypot(0.1, -0.2, 0.3, 0.9);
    const target = { x: 0.1 / length, y: -0.2 / length, z: 0.3 / length, w: 0.9 / length };
    transform.global.orientation = target;
    assertClose(transform.global.orientation, target);
    transform.global.eulerAngles = { x: 0.1, y: 0.2, z: 0.3 };
    assertClose(transform.global.eulerAngles, { x: 0.1, y: 0.2, z: 0.3 });
  });

  test("faces a target or looks towards a direction under a rotated parent", () => {
    const { transform } = createChild();
    const target = transformAt(5, 3, -2);
    transform.lookAt(target);
    const { x, y, z } = transform.global.position;
    const length = transform.distanceTo(target);
    assertClose({ length }, { length: Math.hypot(5 - x, 3 - y, -2 - z) });
    const forward = { x: (5 - x) / length, y: (3 - y) / length, z: (-2 - z) / length };
    assertClose(transform.global.forward, forward);
    const reference = transform.global.orientation;
    const towards = createChild().transform;
    towards.lookTowards({ x: x - 5, y: y - 3, z: z + 2 });
    assertClose(towards.global.orientation, { ...reference });
    towards.lookAt({ x: 5, y: 3, z: 100 }, { x: 1, y: 0, z: 0 });
    assert.ok(towards.global.up.x > 0.9);
  });

  test("moves along its own axes, in the world or from its current position", () => {
    const turned = new Transform();
    turned.local.eulerAngles = { x: 0, y: Math.PI / 2, z: 0 };
    turned.moveOriented({ x: 0, y: 0, z: -1 });
    assertClose(turned.local.position, { x: -1, y: 0, z: 0 });
    for (const [method, expected] of [
      ["moveForward", { x: 10, y: 0, z: -2 }],
      ["moveRight", { x: 12, y: 0, z: 0 }],
      ["moveUp", { x: 10, y: 2, z: 0 }]
    ] as const) {
      const transform = transformAt(10, 0, 0);
      transform[method](2);
      assertClose(transform.global.position, expected);
    }
    const child = new Transform().attach(turned);
    child.global.move({ x: 0, y: 0, z: 3 });
    assertClose(child.global.position, { x: -1, y: 0, z: 3 });
  });

  test("rotates in its parent's space or in the world", () => {
    for (const space of ["local", "global"] as const) {
      const transform = new Transform();
      transform[space].rotate(kQuarterTurn);
      assertClose(transform.local.orientation, kQuarterTurn);
      assertClose(transform.global.right, { x: 0, y: 0, z: -1 });
      transform[space].rotateEulerAngles({ x: 0, y: 0, z: Math.PI / 2 });
      assertClose(transform.global.forward, { x: 0, y: -1, z: 0 });
      assertClose(transform.global.up, { x: -1, y: 0, z: 0 });
    }
  });

  test("interpolates its position and orientation", () => {
    const transform = transformAt(2, 0, 0);
    transform.lerpPosition({ x: 4, y: 8, z: 0 }, 0.25);
    transform.slerpOrientation(kQuarterTurn, 0.5);
    assertClose(transform.local.position, { x: 2.5, y: 2, z: 0 });
    assertClose(transform.local.eulerAngles, { x: 0, y: Math.PI / 4, z: 0 });
  });

  test("does not move when a value read from it is mutated", () => {
    const { transform } = createChild();
    const { local, global } = transform;
    const before = [{ ...local.position }, { ...global.position }];
    Object.assign(local.position, { x: 5, y: 5, z: 5 });
    Object.assign(global.position, { x: 0, y: 0, z: 0 });
    // @ts-expect-error
    local.position.x = 9;
    assert.deepEqual([local.position, global.position], before);
  });

  test("is hidden in the hierarchy when an ancestor is hidden", () => {
    const { parent, transform } = createChild();
    assert.equal(transform.visibleInHierarchy, true);
    parent.visible = false;
    assert.equal(transform.visibleInHierarchy, false);
  });

  test("follows an ancestor moved after its global position was read", () => {
    const grandparent = new Transform();
    const parent = new Transform().attach(grandparent);
    const transform = transformAt(1, 0, 0).attach(parent);
    assertClose(transform.global.position, { x: 1, y: 0, z: 0 });
    grandparent.local.position = { x: 0, y: 5, z: 0 };
    assertClose(parent.global.position, { x: 0, y: 5, z: 0 });
    grandparent.local.move({ x: 2, y: 0, z: 0 });
    assertClose(transform.global.position, { x: 3, y: 5, z: 0 });
  });

  test("offsets its global pose by the socket it is seated on, until attached again", () => {
    const parent = transformAt(10, 0, 0);
    const matrix: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 3, 0, 1];
    const transform = transformAt(1, 0, 0).attach(parent).seat({ matrix });
    assertClose(transform.global.position, { x: 11, y: 3, z: 0 });
    transform.global.position = { x: 0, y: 0, z: 0 };
    assertClose(transform.local.position, { x: -10, y: -3, z: 0 });
    transform.seat(null);
    assertClose(transform.global.position, { x: 0, y: -3, z: 0 });
    transform.seat({ matrix }).attach(parent);
    assertClose(transform.global.position, { x: 0, y: -3, z: 0 });
  });
});
