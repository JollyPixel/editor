// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { CameraHarness } from "../../helpers/camera/orbitFlyHarness.ts";

function assertLook(
  { orientation }: CameraHarness,
  yaw: number,
  pitch: number,
  message?: string
): void {
  const euler = new THREE.Euler().setFromQuaternion(orientation, "YXZ");
  assert.ok(
    Math.abs(euler.y - yaw) < 1e-6 && Math.abs(euler.x - pitch) < 1e-6,
    `${message ?? "look"}: yaw ${euler.y}, pitch ${euler.x}`
  );
}

describe("OrbitFlyControls look", () => {
  test("turns or orbits on a middle drag or an Alt+left drag only", () => {
    for (const [button, codes, turns] of [
      ["middle", [], true],
      ["left", ["AltLeft"], true],
      ["left", [], false]
    ] as const) {
      const free = new CameraHarness();
      const facing = free.orientation.clone();
      free.hold([...codes], 1);
      free.drag(button);
      assert.equal(free.orientation.angleTo(facing) > 1e-3, turns, `${codes} ${button}`);

      const locked = CameraHarness.locked();
      locked.hold([...codes], 1);
      locked.drag(button);
      assert.equal(locked.offset.length() > 1e-3, turns);
      assert.ok(Math.abs(locked.pivotDistance - 10) < 1e-3, "distance to the pivot drifted");
      assert.ok(locked.angleTo(locked.pivot) < 1e-3, "the camera does not face the pivot");
    }
  });

  test("a swipe turns the controls, or orbits its pivot at the same distance", () => {
    const harness = new CameraHarness({ pitch: 0 });
    harness.swipe(-1, -1);
    assertLook(harness, -0.36, 0.36);
    assert.equal(harness.controls.moveSpeed, 18);

    const locked = CameraHarness.locked();
    locked.swipe(-1, 0, 30);
    assert.ok(Math.abs(locked.pivotDistance - 10) < 1e-3);
    assert.ok(locked.offset.length() > 1e-3, "the camera did not orbit");
  });

  test("leaves Ctrl+swipe to other scroll-driven interactions", () => {
    const harness = new CameraHarness({ pitch: 0 });
    harness.hold(["ControlLeft"], 0);
    harness.swipe(-1, -1);

    assertLook(harness, 0, 0);
  });

  test("applies the look settings, also when changed after construction", () => {
    const harness = new CameraHarness({ pitch: 0, invertY: true });
    harness.controls.touchpadLookSensitivity = 0.1;
    harness.swipe(-1, -1);
    assertLook(harness, -0.1, -0.1);

    harness.controls.invertY = false;
    harness.swipe(0, -1);
    assertLook(harness, -0.1, 0);
    harness.controls.mouseSensitivity = 0;
    harness.drag("middle");
    assertLook(harness, -0.1, 0);
  });

  test("a swipe pans in pan mode, a twentieth of moveSpeed per notch", () => {
    const harness = new CameraHarness({ pitch: 0, touchpadSwipe: "pan" });
    harness.swipe(-1, -1);

    assertLook(harness, 0, 0);
    assert.ok(harness.offset.y > 0, "the camera did not move up");
    assert.ok(Math.abs(harness.offset.length() - (18 * 0.05 * Math.SQRT2)) < 1e-6);
  });

  test("keys turn the camera at keyLookSpeed radians per second, never in a chord", () => {
    for (const [codes, yaw, pitch] of [
      [["KeyL"], -0.5, 0],
      [["KeyJ"], 0.5, 0],
      [["KeyI"], 0, 0.5],
      [["KeyK"], 0, -0.5],
      [["ControlLeft", "KeyJ"], 0, 0]
    ] as const) {
      const harness = new CameraHarness({ pitch: 0, keyLookSpeed: 0.5 });
      harness.hold([...codes], 60);

      assertLook(harness, yaw, pitch, codes.join("+"));
    }
  });
});
