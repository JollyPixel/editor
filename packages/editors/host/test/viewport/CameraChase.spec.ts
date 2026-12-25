// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CameraChase } from "#src/viewport/CameraChase.ts";

function createChase() {
  const chase = new CameraChase();

  return {
    chase,
    aim: (x: number) => chase.aim({
      position: { x, y: 0, z: 0 },
      quaternion: { x: 0, y: 0, z: 0, w: 1 }
    }),
    step: () => chase.step(0.016)?.position.x ?? null
  };
}

describe("CameraChase", () => {
  test("lands in one step on the first pose, and on the first after a release", () => {
    const { chase, aim, step } = createChase();

    aim(10);
    assert.equal(step(), 10);
    assert.equal(chase.moving, false);
    assert.equal(step(), null);

    aim(10);
    assert.equal(chase.moving, false);
    assert.equal(step(), null);

    chase.release();
    aim(20);
    assert.equal(step(), 20);
  });

  test("glides toward a later pose, then lands on it", () => {
    const { chase, aim, step } = createChase();
    aim(0);
    step();

    aim(10);
    const path = [0];
    while (chase.moving && path.length < 200) {
      path.push(step() ?? 0);
    }

    assert.ok(path.length > 3);
    assert.ok(path.every((x, index) => index === 0 || x > path[index - 1]));
    assert.equal(path.at(-1), 10);
    assert.equal(chase.moving, false);
  });
});
