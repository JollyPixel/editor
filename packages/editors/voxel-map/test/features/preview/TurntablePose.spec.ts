// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { TurntableOrbit } from "../../../src/features/preview/TurntableOrbit.ts";
import { TurntablePose } from "../../../src/features/preview/TurntablePose.ts";
import { PREVIEW_REST_ANGLE } from "../../../src/features/preview/PreviewStage.ts";

// CONSTANTS
const kQuarterTurn = Math.PI / 2;
const kRest = PREVIEW_REST_ANGLE;

function run(
  pose: TurntablePose,
  frames: number,
  elapsedMs: number
): TurntablePose {
  for (let frame = 0; frame < frames; frame++) {
    pose.advance(elapsedMs);
  }

  return pose;
}

function settle(
  pose: TurntablePose
): number[] {
  run(pose, 20, 100);

  return [pose.yaw, pose.pitch];
}

describe("TurntablePose", () => {
  it("spins by elapsed time whatever the frame rate, capping a long pause", () => {
    const fast = run(new TurntablePose(), 12, 1000 / 120);
    const slow = run(new TurntablePose(), 6, 1000 / 60);

    assert.ok(fast.yaw > kRest.yaw);
    assert.ok(Math.abs(fast.yaw - slow.yaw) < 1e-9);
    assert.equal(
      run(new TurntablePose(), 1, 60_000).yaw,
      run(new TurntablePose(), 1, 100).yaw
    );
  });

  it("stays where it is dragged, between the bottom and top faces, until toggled", () => {
    const pose = new TurntablePose();

    pose.turn(0.5, 0.1);
    pose.advance(16);
    assert.equal(pose.spinning, false);
    assert.deepEqual([pose.yaw, pose.pitch], [kRest.yaw + 0.5, kRest.pitch + 0.1]);

    pose.turn(0, 10);
    assert.equal(pose.pitch, kQuarterTurn);
    pose.turn(0, -20);
    assert.equal(pose.pitch, -kQuarterTurn);

    pose.toggle();
    pose.advance(50);
    assert.equal(pose.spinning, true);
    assert.ok(pose.yaw > kRest.yaw + 0.5);
    assert.equal(pose.pitch, -kQuarterTurn);
  });

  it("eases into the next face, moving until it settles", () => {
    const pose = new TurntablePose();
    assert.equal(pose.moving, true);
    pose.pause();
    assert.equal(pose.moving, false);

    pose.stepYaw(1);
    pose.advance(16);
    assert.equal(pose.moving, true);
    assert.ok(pose.yaw > kRest.yaw && pose.yaw < kQuarterTurn);

    assert.deepEqual(settle(pose), [kQuarterTurn, kRest.pitch]);
    assert.equal(pose.moving, false);
    pose.stepYaw(-1);
    pose.stepYaw(-1);
    assert.equal(settle(pose)[0], -kQuarterTurn);
  });

  it("steps the pitch to face-on, then to the top or bottom face", () => {
    const pose = new TurntablePose();

    for (const [direction, steps, expected] of [
      [-1, 1, 0],
      [-1, 2, -kQuarterTurn],
      [1, 3, kQuarterTurn]
    ] as const) {
      for (let step = 0; step < steps; step++) {
        pose.stepPitch(direction);
      }
      assert.equal(settle(pose)[1], expected);
    }
  });

  it("reports every change made from outside but not its own motion, and resets to rest", () => {
    let changes = 0;
    const pose = new TurntablePose(() => changes++);

    pose.advance(100);
    assert.equal(changes, 0);

    pose.toggle();
    pose.toggle();
    pose.stepYaw(1);
    pose.stepPitch(-1);
    pose.reset();
    assert.equal(changes, 5);
    assert.equal(pose.spinning, true);
    assert.deepEqual([pose.yaw, pose.pitch], [kRest.yaw, kRest.pitch]);
  });
});

describe("TurntableOrbit", () => {
  function setup() {
    const canvas = document.createElement("canvas");
    const pose = new TurntablePose();
    const orbit = new TurntableOrbit(canvas, pose);

    return {
      orbit,
      canvas,
      pose,
      point: (type: string, pointerId: number, clientX = 0) => {
        canvas.dispatchEvent(new PointerEvent(type, {
          pointerId,
          clientX,
          button: 0
        }));

        return pose.yaw;
      }
    };
  }

  it("turns the arrow keys into face steps", () => {
    for (const [key, axis, expected] of [
      ["ArrowRight", "yaw", kQuarterTurn],
      ["ArrowLeft", "yaw", 0],
      ["ArrowUp", "pitch", 0],
      ["ArrowDown", "pitch", kQuarterTurn]
    ] as const) {
      const { canvas, pose } = setup();
      const event = new KeyboardEvent("keydown", {
        key,
        cancelable: true
      });

      canvas.dispatchEvent(event);
      settle(pose);

      assert.equal(pose[axis], expected, key);
      assert.equal(event.defaultPrevented, true, key);
    }
  });

  it("pauses on press and turns only with the pointer that pressed, until disposed", () => {
    const { orbit, pose, point } = setup();

    const start = point("pointerdown", 1);
    assert.equal(pose.spinning, false);
    assert.equal(point("pointermove", 2, 50), start);

    const turned = point("pointermove", 1, 50);
    assert.ok(turned > start);
    point("pointerup", 1, 50);
    assert.equal(point("pointermove", 1, 100), turned);

    orbit.dispose();
    point("pointerdown", 1);
    assert.equal(point("pointermove", 1, 100), turned);
  });
});
