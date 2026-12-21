// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { PeerFrustumPose } from "@jolly-pixel/three/network";

// Import Internal Dependencies
import { CameraChase } from "#src/viewport/CameraChase.ts";

function poseAt(
  x: number
): PeerFrustumPose {
  return {
    position: { x, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 }
  };
}

describe("CameraChase", () => {
  test("lands on the first pose in one step", () => {
    const chase = new CameraChase();

    chase.aim(poseAt(10));
    const pose = chase.step(0.016);

    assert.equal(pose?.position.x, 10);
    assert.equal(chase.moving, false);
    assert.equal(chase.step(0.016), null);
  });

  test("glides toward a later pose, then lands on it", () => {
    const chase = new CameraChase();
    chase.aim(poseAt(0));
    chase.step(0.016);

    chase.aim(poseAt(10));
    const first = chase.step(0.016);
    const second = chase.step(0.016);
    let last = second;
    for (let frame = 0; frame < 200 && chase.moving; frame++) {
      last = chase.step(0.016);
    }

    assert.ok(first !== null && first.position.x > 0 && first.position.x < 10);
    assert.ok(second !== null && second.position.x > first.position.x);
    assert.equal(last?.position.x, 10);
    assert.equal(chase.moving, false);
  });

  test("lands at once on the pose aimed after a release", () => {
    const chase = new CameraChase();
    chase.aim(poseAt(0));
    chase.step(0.016);

    chase.release();
    chase.aim(poseAt(10));

    assert.equal(chase.step(0.016)?.position.x, 10);
  });

  test("stays at rest when aimed again at the pose it holds", () => {
    const chase = new CameraChase();
    chase.aim(poseAt(10));
    chase.step(0.016);

    chase.aim(poseAt(10));

    assert.equal(chase.moving, false);
    assert.equal(chase.step(0.016), null);
  });
});
