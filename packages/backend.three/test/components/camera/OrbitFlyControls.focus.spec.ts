// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { KeyBindings } from "@jolly-pixel/controls";

// Import Internal Dependencies
import { bindOrbitFocus } from "../../../src/components/index.ts";
import { OrbitFlyKeys } from "../../../src/components/camera/orbit-fly/OrbitFlyKeys.ts";
import { CameraHarness } from "../../helpers/camera/orbitFlyHarness.ts";

describe("OrbitFlyControls without focus", () => {
  test("scroll adjusts moveSpeed, in lock mode only before a pivot is engaged", () => {
    for (const focusMode of ["none", "lock"] as const) {
      const harness = new CameraHarness({ focusMode });
      harness.scroll(1);
      assert.equal(harness.offset.length(), 0);
      assert.ok(harness.controls.moveSpeed > 18, focusMode);
    }

    const locked = CameraHarness.locked();
    locked.scroll(1);
    assert.equal(locked.controls.moveSpeed, 18);
  });

  test("ignores enterOrbitFocus in mode none, and nudges without a pivot", () => {
    const harness = CameraHarness.locked({ focusMode: "none" });
    assert.equal(harness.controls.isOrbiting, false);

    const unlocked = new CameraHarness({ focusMode: "lock" });
    unlocked.press("KeyD");
    for (const { controls, offset } of [harness, unlocked]) {
      assert.equal(controls.orbitPivot, null);
      assert.equal(offset.length(), 0);
    }
  });
});

describe("OrbitFlyControls lock focus", () => {
  test("keeps its facing when it locks on no point", () => {
    const harness = new CameraHarness({ focusMode: "lock", yaw: 0.7 });
    const facing = harness.orientation.clone();
    harness.controls.enterOrbitFocus();
    harness.advance();

    assert.equal(harness.controls.isOrbiting, true);
    assert.ok(harness.orientation.angleTo(facing) < 1e-6);
  });

  test("keeps the world alive while a nudge to the left glides", () => {
    const harness = CameraHarness.locked();
    harness.advance(60);
    assert.equal(harness.keepsAlive, false);
    harness.press("KeyA", 2);
    assert.equal(harness.keepsAlive, true);
    harness.advance(120);
    assert.equal(harness.keepsAlive, false);
    assert.deepEqual(harness.pivot.toArray(), [-1, 0, -10]);
  });

  test("faces the first point it is given and holds it until released", () => {
    const harness = CameraHarness.locked({}, { x: 5, y: 0, z: 0 });
    const { controls } = harness;
    assert.equal(controls.isOrbiting, true);
    assert.ok(harness.angleTo({ x: 5, y: 0, z: 0 }) < 1e-3);
    controls.enterOrbitFocus({ x: 20, y: 0, z: 0 });
    assert.deepEqual(harness.pivot.toArray(), [5, 0, 0]);
    harness.hold(["KeyD"], 20);
    harness.hold([], 0);
    assert.ok(harness.offset.length() < 1e-9, "the camera flew while locked");

    const facing = harness.orientation.clone();
    controls.exitOrbitFocus();
    assert.equal(controls.isOrbiting, false);
    assert.ok(harness.offset.length() < 1e-9);
    assert.ok(harness.orientation.angleTo(facing) < 1e-6);
    controls.enterOrbitFocus({ x: 20, y: 0, z: 0 });
    assert.deepEqual(harness.pivot.toArray(), [20, 0, 0]);
    controls.exitOrbitFocus();
    harness.hold(["KeyD"]);
    assert.ok(harness.offset.length() > 0, "the camera did not fly after release");
  });

  test("scroll clamps the pivot distance instead of releasing", () => {
    const harness = CameraHarness.locked({ minPivotDistance: 2, maxPivotDistance: 20 });
    for (const [amount, distance] of [[1000, 2], [-1000, 20]]) {
      harness.scroll(amount, 300);

      assert.ok(Math.abs(harness.pivotDistance - distance) < 1e-6);
      assert.equal(harness.controls.isOrbiting, true);
    }
    assert.throws(
      () => new CameraHarness({ focusMode: "lock", minPivotDistance: 0 }),
      RangeError
    );
  });

  test("a wheel notch zooms by the same ratio near and far from the pivot", () => {
    const [near, far] = [2, 100].map((distance) => {
      const harness = CameraHarness.locked({}, { x: 0, y: 0, z: -distance });
      harness.scroll(1, 300);

      return harness.pivotDistance / distance;
    });

    assert.ok(near < 1, "scrolling in did not move closer");
    assert.ok(Math.abs(near - far) < 1e-3, `near ${near} vs far ${far}`);
  });

  test("a key press nudges the pivot and camera by one unit", () => {
    const harness = CameraHarness.locked();
    for (const [code, expected] of [
      ["KeyD", [1, 0, -10]],
      ["KeyW", [1, 0, -11]],
      ["KeyS", [1, 0, -10]],
      ["Space", [1, 1, -10]],
      ["ShiftLeft", [1, 0, -10]]
    ] as const) {
      harness.press(code);

      assert.deepEqual(harness.pivot.toArray(), expected, code);
      assert.ok(Math.abs(harness.pivotDistance - 10) < 1e-6);
    }
    harness.hold(["ControlLeft"], 0);
    harness.press("KeyW");
    assert.deepEqual(harness.pivot.toArray(), [1, 0, -10]);
  });

  test("nudges with the rebound keys", () => {
    const harness = CameraHarness.locked({
      keys: new OrbitFlyKeys({ forward: ["KeyE"], down: ["KeyC"] })
    });
    ["KeyW", "KeyE", "KeyC"].forEach((code) => harness.press(code));

    assert.deepEqual(harness.pivot.toArray(), [0, -1, -11]);
  });

  test("shows one marker while orbiting, removed on destroy", () => {
    const harness = new CameraHarness({ focusMode: "lock" });
    const { controls } = harness;
    assert.equal(harness.markers.length, 0);
    controls.enterOrbitFocus({ x: 0, y: 0, z: -5 });
    const [marker] = harness.markers;
    assert.equal(marker.visible, true);
    controls.exitOrbitFocus();
    assert.equal(marker.visible, false);
    controls.enterOrbitFocus({ x: 0, y: 0, z: -8 });
    assert.equal(marker.visible, true);
    assert.deepEqual(harness.markers, [marker]);

    controls.actor.removeComponent(controls);
    controls.actor.world.sceneManager.endFrame();
    assert.deepEqual(harness.markers, []);
    assert.equal(harness.world.keepAlives.size, 0);
  });

  test("emits orbit and requests a frame when the pivot is engaged or released", () => {
    const { controls, world } = new CameraHarness({ focusMode: "lock" });
    const changes: boolean[] = [];
    controls.subscribe("orbit", (orbiting) => changes.push(orbiting));
    controls.exitOrbitFocus();
    assert.deepEqual(changes, []);

    const { mock } = world.invalidate;
    mock.resetCalls();
    controls.enterOrbitFocus({ x: 5, y: 0, z: 0 });
    controls.enterOrbitFocus({ x: 0, y: 0, z: 5 });
    controls.teleport({ position: { x: 0, y: 0, z: 0 }, quaternion: new THREE.Quaternion() });
    controls.enterOrbitFocus({ x: 5, y: 0, z: 0 });
    controls.exitOrbitFocus();
    assert.deepEqual(changes, [true, false, true, false]);
    assert.equal(mock.callCount(), 4);
  });
});

describe("OrbitFlyControls elastic focus", () => {
  test("starts at its pivot, which enter and exit leave alone", () => {
    const position = { x: 3, y: 4, z: 5 };
    const harness = CameraHarness.locked({ focusMode: "elastic", position });
    harness.controls.exitOrbitFocus();

    assert.equal(harness.controls.isOrbiting, false);
    assert.deepEqual(harness.pivot.toArray(), [3, 4, 5]);
    assert.deepEqual(harness.position.toArray(), [3, 4, 5]);
  });

  test("flying moves the pivot with the camera", () => {
    const harness = new CameraHarness({ focusMode: "elastic" });
    harness.hold(["KeyD"], 20);

    assert.ok(harness.offset.length() > 0);
    assert.ok(harness.pivotDistance < 1e-9);
  });

  test("scrolling trails behind the pivot and back, showing the marker meanwhile", () => {
    const harness = new CameraHarness({ focusMode: "elastic", maxPivotDistance: 20 });
    const changes: boolean[] = [];
    harness.controls.subscribe("orbit", (orbiting) => changes.push(orbiting));
    assert.equal(harness.markers.length, 0);
    harness.scroll(-1000);
    assert.equal(harness.controls.isOrbiting, true);
    assert.equal(harness.markers[0].visible, true);
    harness.advance(300);
    assert.ok(Math.abs(harness.pivotDistance - 20) < 1e-3);

    const trailing = harness.position.clone();
    harness.drag("middle");
    assert.deepEqual(harness.pivot.toArray(), [0, 0, 0]);
    assert.ok(harness.position.distanceTo(trailing) > 1e-3, "the camera did not orbit");
    assert.ok(Math.abs(harness.pivotDistance - 20) < 1e-3);

    harness.scroll(1000, 300);
    assert.equal(harness.controls.isOrbiting, false);
    assert.equal(harness.markers[0].visible, false);
    assert.ok(harness.pivotDistance < 1e-6);
    assert.deepEqual(changes, [true, false]);
  });

  test("seeds the pivot or the trail distance from the options", () => {
    const seeded = new CameraHarness({
      focusMode: "elastic",
      position: { x: 0, y: 1, z: 5 },
      pivotPosition: { x: 0, y: 2, z: 0 }
    });
    assert.deepEqual(seeded.pivot.toArray(), [0, 2, 0]);
    assert.deepEqual(seeded.position.toArray(), [0, 1, 5]);

    const trailing = new CameraHarness({ focusMode: "elastic", initialTrailDistance: 12 });
    assert.equal(trailing.controls.isOrbiting, true);
    assert.equal(trailing.markers[0].visible, true);
    trailing.advance();
    assert.ok(Math.abs(trailing.pivotDistance - 12) < 1e-6);
  });

  test("never creates a marker when showPivotMarker is false", () => {
    for (const focusMode of ["lock", "elastic"] as const) {
      const harness = CameraHarness.locked({
        focusMode,
        initialTrailDistance: 12,
        showPivotMarker: false
      });
      harness.scroll(-10);
      assert.equal(harness.controls.isOrbiting, true);
      assert.equal(harness.markers.length, 0);
      harness.controls.exitOrbitFocus();
      harness.controls.actor.removeComponent(harness.controls);
      harness.controls.actor.world.sceneManager.endFrame();
      assert.equal(harness.markers.length, 0);
    }
  });
});

describe("bindOrbitFocus", () => {
  test("Escape leaves the pivot, or passes on while flying freely or released", () => {
    const { controls } = CameraHarness.locked();
    const keyboard = new KeyBindings();
    const release = bindOrbitFocus(controls, keyboard);
    function pressEscape(): boolean {
      return keyboard.dispatch(new KeyboardEvent("keydown", {
        code: "Escape",
        key: "Escape",
        cancelable: true
      }));
    }
    assert.equal(pressEscape(), true);
    assert.equal(controls.isOrbiting, false);
    assert.equal(pressEscape(), false);

    release();
    controls.enterOrbitFocus({ x: 5, y: 0, z: 0 });
    assert.equal(pressEscape(), false);
    assert.equal(controls.isOrbiting, true);
  });
});
