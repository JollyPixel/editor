// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { CameraComponent } from "../../../src/components/camera/Camera.ts";
import { frameBounds } from "../../../src/components/camera/orbit-fly/cameraFraming.ts";
import { NumberRange } from "../../../src/components/camera/orbit-fly/NumberRange.ts";
import { CameraHarness } from "../../helpers/camera/orbitFlyHarness.ts";

// CONSTANTS
const kPosition = { x: 4, y: 5, z: 6 };

function look(
  pitch: number,
  yaw: number
): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
}

function box(
  min: [number, number, number],
  max: [number, number, number]
): THREE.Box3 {
  return new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));
}

describe("NumberRange", () => {
  test("clamps on both sides and refuses inverted or undefined bounds", () => {
    const range = new NumberRange(2, 240);
    assert.deepEqual([0, 18, 500].map((value) => range.clamp(value)), [2, 18, 240]);
    for (const [min, max] of [[5, 1], [Number.NaN, 1]]) {
      assert.throws(() => new NumberRange(min, max), RangeError);
    }
  });
});

describe("OrbitFlyControls teleport", () => {
  test("adopts the pose for good, dropping its momentum and its locked pivot", () => {
    const quaternion = look(-0.3, 1.2);
    const flying = new CameraHarness();
    flying.hold(["KeyW"]);
    flying.hold([], 0);
    for (const harness of [flying, CameraHarness.locked()]) {
      harness.controls.teleport({ position: kPosition, quaternion });
      for (const frames of [0, 10]) {
        harness.advance(frames);

        assert.deepEqual(harness.position.toArray(), [4, 5, 6]);
        assert.ok(harness.orientation.angleTo(quaternion) < 1e-6);
      }
      assert.equal(harness.controls.isOrbiting, false);
    }
  });

  test("clamps a pitch steeper than the camera allows", () => {
    const harness = new CameraHarness();
    harness.controls.teleport({ position: kPosition, quaternion: look(-1.57, 0) });
    const { x } = new THREE.Euler().setFromQuaternion(harness.orientation, "YXZ");

    assert.ok(Math.abs(x + (Math.PI / 2) - 0.01) < 1e-6, `the pitch is ${x}`);
  });

  test("an elastic camera stays at the pose, its pivot moved ahead at the same trail", () => {
    const harness = new CameraHarness({ focusMode: "elastic", initialTrailDistance: 12 });
    const quaternion = look(-0.3, 1.2);
    harness.controls.teleport({ position: kPosition, quaternion });
    harness.advance(5);
    const ahead = new THREE.Vector3(0, 0, -12).applyQuaternion(quaternion).add(kPosition);

    assert.ok(harness.position.distanceTo(kPosition) < 1e-6);
    assert.ok(harness.pivot.distanceTo(ahead) < 1e-6);
  });
});

describe("OrbitFlyControls frame", () => {
  test("frameBounds sees the bounds whole along the forward direction", () => {
    const { position, quaternion } = frameBounds(box([4, -1, -1], [6, 1, 1]), {
      forward: { x: 0, y: 0, z: -1 },
      fov: 50
    });
    const { x, y, z } = position;

    assert.ok(Math.abs(x - 5) < 1e-6 && Math.abs(y) < 1e-6);
    assert.ok(z * Math.sin(THREE.MathUtils.degToRad(25)) >= Math.sqrt(3));
    assert.ok(new THREE.Quaternion().copy(quaternion).angleTo(new THREE.Quaternion()) < 1e-6);
  });

  test("frameBounds keeps its distance within limits and frames the origin for empty bounds", () => {
    for (const [bounds, center, distance] of [
      [new THREE.Box3(), [0, 0, 0], 16],
      [box([0, 0, 0], [2, 2, 2]), [1, 1, 1], 16],
      [box([0, 0, 0], [400, 8, 400]), [200, 4, 200], 64]
    ] as const) {
      const { position } = frameBounds(bounds, {
        forward: { x: 0, y: -0.6, z: -1 },
        fov: 60,
        minDistance: 16,
        maxDistance: 64
      });

      assert.ok(Math.abs(new THREE.Vector3(...center).distanceTo(position) - distance) < 1e-6);
    }
  });

  test("leaves orbit focus and faces the bounds along its forward", () => {
    const harness = CameraHarness.locked({}, { x: 5, y: 0, z: 0 });
    const facing = harness.orientation.clone();
    harness.actor.addComponent(CameraComponent);
    harness.controls.frame(box([-1, -1, -11], [1, 1, -9]));

    assert.equal(harness.controls.isOrbiting, false);
    assert.ok(harness.orientation.angleTo(facing) < 1e-6);
    assert.ok(harness.angleTo({ x: 0, y: 0, z: -10 }) < 1e-6);
  });

  test("backs off by the field of view of the camera beside it", () => {
    const [wide, narrow] = [90, 30].map((fov) => {
      const harness = new CameraHarness();
      harness.actor.addComponent(CameraComponent, { fov });
      harness.controls.frame(box([-1, -1, -11], [1, 1, -9]));

      return harness.position.distanceTo({ x: 0, y: 0, z: -10 } as THREE.Vector3);
    });
    assert.ok(narrow > wide * 2);

    const { controls, actor } = new CameraHarness();
    assert.throws(() => controls.camera, {
      message: "OrbitFlyControls needs a CameraComponent on actor \"camera\"."
    });
    const camera = actor.addComponentAndGet(CameraComponent);
    assert.strictEqual(controls.camera, camera);
  });
});

describe("OrbitFlyControls worldScale", () => {
  test("flies worldScale times the unscaled moveSpeed", () => {
    const harness = new CameraHarness({ moveSpeed: 18, accelerationTime: 0 });
    harness.controls.worldScale = 0.01;
    harness.hold(["KeyW"], 1);

    assert.equal(harness.controls.moveSpeed, 18);
    assert.ok(Math.abs((harness.offset.length() * 60) - 0.18) < 1e-9);
  });

  test("scales the pivot distance limits, pulling an engaged pivot at once", () => {
    const harness = CameraHarness.locked({ minPivotDistance: 1, maxPivotDistance: 200 });
    harness.controls.worldScale = 0.01;
    assert.ok(Math.abs(harness.pivotDistance - 2) < 1e-6);
    harness.scroll(1000, 300);
    assert.ok(Math.abs(harness.pivotDistance - 0.01) < 1e-6);
  });

  test("scales the pivot marker", () => {
    const harness = new CameraHarness({ focusMode: "lock", pivotMarkerSize: 0.5 });
    harness.controls.worldScale = 0.01;
    harness.controls.enterOrbitFocus({ x: 0, y: 0, z: -1 });
    const { x } = new THREE.Box3()
      .setFromObject(harness.markers[0])
      .getSize(new THREE.Vector3());

    assert.ok(Math.abs(x - 0.01) < 1e-9, `extent ${x} instead of 0.01`);
  });

  test("scales the nudge step, gliding by the same fraction of it", () => {
    const [full, small] = [1, 0.01].map((worldScale) => {
      const harness = new CameraHarness({ focusMode: "lock" });
      harness.controls.worldScale = worldScale;
      harness.controls.enterOrbitFocus({ x: 0, y: 0, z: -10 * worldScale });
      harness.press("KeyD", 8);
      const fraction = harness.pivot.x / worldScale;
      harness.advance(60);
      assert.equal(harness.pivot.x, worldScale);

      return fraction;
    });

    assert.ok(full < 1, "the nudge did not glide");
    assert.ok(Math.abs(full - small) < 1e-9, `${small} of the step instead of ${full}`);
  });

  test("scales the elastic trail scroll step and its maximum", () => {
    const harness = new CameraHarness({
      focusMode: "elastic",
      scrollSpeed: 2.5,
      maxPivotDistance: 20
    });
    harness.controls.worldScale = 0.1;
    harness.scroll(-1, 300);
    assert.ok(Math.abs(harness.pivotDistance - 0.25) < 1e-6);
    harness.scroll(-1000, 300);
    assert.ok(Math.abs(harness.pivotDistance - 2) < 1e-6);
  });

  test("rejects a scale that is not a finite number greater than 0", () => {
    const { controls } = new CameraHarness();
    for (const scale of [0, -1, Number.NaN, Infinity]) {
      assert.throws(() => {
        controls.worldScale = scale;
      }, RangeError);
    }
    assert.equal(controls.worldScale, 1);
  });
});
