// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import {
  Transform,
  RenderHints,
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type {
  OrbitFlyCameraOptions
} from "../../../src/components/camera/orbit-fly/OrbitFlyCamera.ts";
import {
  ORBIT_FLY_DEFAULT_KEYS,
  OrbitFlyKeys
} from "../../../src/components/camera/orbit-fly/OrbitFlyKeys.ts";
import { CameraHarness } from "../../helpers/camera/orbitFlyHarness.ts";

describe("OrbitFlyKeys", () => {
  test("from drops unknown codes, keeps an empty list unbound and defaults the rest", () => {
    const { codes } = OrbitFlyKeys.from({
      ...ORBIT_FLY_DEFAULT_KEYS,
      forward: ["KeyE", "NotAKey"],
      back: []
    });

    assert.deepEqual([codes.forward, codes.back], [["KeyE"], []]);
    assert.deepEqual(new OrbitFlyKeys({ forward: ["KeyE"] }).codes.left, ["KeyA", "ArrowLeft"]);
  });
});

describe("OrbitFlyCamera movement", () => {
  test("flies along the held keys", () => {
    for (const [codes, axis, sign, keys] of [
      [["KeyW"], "z", -1],
      [["KeyW"], "y", 0],
      [["ShiftLeft"], "y", -1],
      [["KeyE"], "z", -1, { forward: ["KeyE"] }],
      [["KeyW"], "z", 0, { forward: ["KeyE"] }],
      [["ControlLeft", "KeyW"], "z", 0],
      [["MetaRight", "KeyD"], "x", 0],
      [["ControlLeft", "KeyW"], "y", -1, { down: ["ControlLeft"] }],
      [["ControlLeft", "KeyW"], "z", -1, { down: ["ControlLeft"] }]
    ] as const) {
      const harness = new CameraHarness({
        pitch: -0.5,
        keys: new OrbitFlyKeys(keys as ConstructorParameters<typeof OrbitFlyKeys>[0])
      });
      harness.hold([...codes]);

      assert.equal(Math.sign(harness.offset[axis]) + 0, sign, `${codes} on ${axis}`);
    }
  });

  test("follows keys assigned at runtime", () => {
    const harness = new CameraHarness();
    harness.camera.keys = new OrbitFlyKeys({ up: ["KeyR"] });
    harness.hold(["KeyR"]);

    assert.ok(harness.offset.y > 0);
  });

  test("ignores a down key held while disabled or in a chord until pressed anew", () => {
    for (const [down, chord] of [
      ["ShiftLeft", false],
      ["KeyC", false],
      ["ShiftLeft", true]
    ] as const) {
      const harness = new CameraHarness({ keys: new OrbitFlyKeys({ down: [down] }) });
      harness.camera.enabled = chord;
      harness.hold(chord ? ["ControlLeft", down] : [down]);
      assert.equal(harness.offset.y, 0);

      harness.camera.enabled = true;
      harness.hold([down]);
      assert.equal(harness.offset.y, 0, "the descent resumed");
      harness.hold([], 1);
      harness.hold([down]);
      assert.ok(harness.offset.y < 0, "the camera stayed latched");
    }
  });

  test("holds its local pose while idle under a parent actor", () => {
    const harness = new CameraHarness();
    const { graph } = harness.world.sceneManager;
    const parent = new Transform(graph.createNode({ render: RenderHints.NONE } as Actor));
    parent.local.position = { x: 10, y: 0, z: 0 };
    harness.actor.transform.attach(parent);
    harness.advance(3);

    assert.deepEqual(harness.offset.toArray(), [0, 0, 0]);
  });

  test("keeps frames alive while gliding or trailing, unless disabled", () => {
    const gliding = new CameraHarness();
    assert.equal(gliding.keepsAlive, false);
    gliding.hold(["KeyW"]);
    assert.equal(gliding.keepsAlive, true);
    gliding.hold([], 300);
    assert.equal(gliding.camera.moving, false);
    assert.equal(gliding.keepsAlive, false);

    const trailing = new CameraHarness({ focusMode: "elastic" });
    trailing.scroll(-2);
    assert.equal(trailing.keepsAlive, true);
    trailing.camera.enabled = false;
    assert.equal(trailing.keepsAlive, false);
    trailing.camera.enabled = true;
    trailing.advance(600);
    assert.equal(trailing.keepsAlive, false);
  });
});

describe("OrbitFlyCamera acceleration", () => {
  function speeds(
    options: OrbitFlyCameraOptions,
    frames: number
  ): number[] {
    const harness = new CameraHarness({ moveSpeed: 10, ...options });
    let before = 0;

    return Array.from({ length: frames }, () => {
      harness.hold(["KeyW"], 1);
      const distance = harness.offset.length();
      const speed = (distance - before) * 60;
      before = distance;

      return speed;
    });
  }

  test("builds acceleration up to moveSpeed, at once when accelerationTime is 0", () => {
    const ramp = speeds({}, 61);
    const [first, second] = ramp;
    const cruising = ramp[60];
    assert.ok(second - first > first, `speed rose by ${first} then ${second - first}`);
    assert.ok(Math.abs(cruising - 10) < 0.01, `cruising at ${cruising}`);

    const [immediate] = speeds({ accelerationTime: 0 }, 1);
    assert.ok(Math.abs(immediate - 10) < 1e-9, `first frame at ${immediate}`);
    const diagonal = new CameraHarness({ moveSpeed: 10, accelerationTime: 0 });
    diagonal.hold(["KeyW", "KeyD"], 60);
    assert.ok(Math.abs(diagonal.offset.length() - 10) < 1e-6);
  });

  test("glides further after release as brakingTime grows", () => {
    const drifts = [0, 0.1, 0.3].map((brakingTime) => {
      const harness = new CameraHarness({ brakingTime });
      harness.hold(["KeyW"], 60);
      const released = harness.position.clone();
      harness.hold([], 120);

      return harness.position.distanceTo(released);
    });

    assert.equal(drifts[0], 0);
    assert.ok(drifts[0] < drifts[1] && drifts[1] < drifts[2], `drifts were ${drifts}`);
  });

  test("covers the same distance at any frame rate", () => {
    const distances = [30, 60, 144].map((fps) => {
      const harness = new CameraHarness();
      harness.hold(["KeyW"], 0);
      harness.advance(fps / 2, 1 / fps);
      harness.hold([], 0);
      harness.advance(fps / 2, 1 / fps);

      return harness.offset.length();
    });

    assert.ok(
      distances.every((distance) => Math.abs(distance - distances[1]) < distances[1] * 0.01),
      `distances were ${distances}`
    );
  });
});

describe("OrbitFlyCamera options", () => {
  test("forwards the camera options over its own defaults", () => {
    const { settings } = new CameraHarness().camera;
    assert.deepEqual([settings.fov, settings.far], [60, 2000]);
    function postProcessing(): THREE.Node {
      return new THREE.Node();
    }
    const viewport = { x: 0, y: 0, width: 0.5, height: 1 };
    const { camera } = new CameraHarness({
      fov: 45,
      near: 0.5,
      far: 500,
      depth: 2,
      viewport,
      postProcessing
    });

    assert.partialDeepStrictEqual(camera.settings, { fov: 45, near: 0.5, far: 500 });
    assert.deepEqual([camera.depth, camera.viewport], [2, new Systems.Viewport(viewport)]);
    assert.equal(camera.postProcessing, postProcessing);
  });
});
