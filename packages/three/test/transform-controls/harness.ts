// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  TransformControls,
  type TransformControlsOptions,
  type TransformMode
} from "#src/index.ts";
import { GizmoBatch } from "#src/transform-controls/handles/GizmoBatch.ts";
import { GizmoElement } from "#src/transform-controls/handles/GizmoElement.ts";
import { GizmoHandle } from "#src/transform-controls/handles/GizmoHandle.ts";
import { PART_ATTRIBUTE } from "#src/transform-controls/handles/gizmoMaterial.ts";
import type { GizmoPart } from "#src/transform-controls/handles/GizmoPart.ts";
import {
  createPointerTarget,
  pointerAt
} from "../fixtures/pointer.ts";

// CONSTANTS
export const QUARTER_TURN = Math.PI / 2;
export const UP = new THREE.Vector3(0, 1, 0);

interface SendOptions {
  altKey?: boolean;
  button?: number;
  pointerId?: number;
}

export interface ControlsHarness {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  element: HTMLElement;
  target: THREE.Object3D;
  controls: TransformControls;
  handle(key: string, mode?: TransformMode): GizmoHandle;
  batches(): GizmoBatch[];
  drawnParts(): GizmoPart[];
  pointOnHandle(key: string, mode?: TransformMode): THREE.Vector3;
  pointOnRing(key: string): THREE.Vector3;
  gizmoScale(): number;
  visibleHandles(): string[];
  lookFrom(
    x: number,
    y: number,
    z: number
  ): void;
  send(
    type: "pointerdown" | "pointermove" | "pointerup",
    point: THREE.Vector3,
    options?: SendOptions
  ): void;
  drag(
    from: THREE.Vector3,
    to: THREE.Vector3,
    options?: SendOptions
  ): void;
}

export function createHarness(
  options: TransformControlsOptions = {}
): ControlsHarness {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(5, 4, 7);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);

  const element = createPointerTarget();
  const target = new THREE.Object3D();
  const controls = new TransformControls(camera, element, options);
  scene.add(target, controls.helper);
  controls.attach(target);
  scene.updateMatrixWorld(true);

  const harness: ControlsHarness = {
    scene,
    camera,
    element,
    target,
    controls,
    handle(
      key,
      mode = controls.mode
    ): GizmoHandle {
      const name = key === "center"
        ? "transform-handle-center"
        : `transform-handle-${mode}-${key}`;
      const found = controls.helper.getObjectByName(name);
      assert.ok(found instanceof GizmoHandle, `missing ${name}`);

      return found;
    },
    batches(): GizmoBatch[] {
      scene.updateMatrixWorld(true);

      return controls.helper.children.filter(
        (child): child is GizmoBatch => child instanceof GizmoBatch &&
          child.visible
      );
    },
    drawnParts(): GizmoPart[] {
      const [{ geometry }] = harness.batches();
      const parts = controls.helper.children
        .filter((child) => child instanceof GizmoElement)
        .filter(({ modes }) => modes.includes(controls.mode))
        .flatMap((element) => element.parts);
      const index = geometry.getIndex();
      assert.ok(index);
      const slots = geometry.getAttribute(PART_ATTRIBUTE);
      const drawn = new Set<GizmoPart>();
      for (let at = 0; at < geometry.drawRange.count; at++) {
        drawn.add(parts[slots.getX(index.getX(at))]);
      }

      return [...drawn];
    },
    pointOnHandle(
      key,
      mode
    ): THREE.Vector3 {
      scene.updateMatrixWorld(true);
      const picker = harness.handle(key, mode).getObjectByName(
        "transform-handle-picker"
      ) as THREE.Mesh<THREE.BufferGeometry> | undefined;
      assert.ok(picker, `missing ${key} picker`);
      picker.geometry.computeBoundingBox();
      assert.ok(picker.geometry.boundingBox);
      const center = picker.geometry.boundingBox.getCenter(
        new THREE.Vector3()
      );

      return picker.localToWorld(center);
    },
    pointOnRing(
      key
    ): THREE.Vector3 {
      scene.updateMatrixWorld(true);
      const radius = key === "view" ? 1.25 : 1;

      return harness
        .handle(key, "rotate")
        .localToWorld(new THREE.Vector3(radius, 0, 0));
    },
    gizmoScale(): number {
      scene.updateMatrixWorld(true);

      return controls.helper.matrixWorld.getMaxScaleOnAxis();
    },
    visibleHandles(): string[] {
      scene.updateMatrixWorld(true);

      return controls.helper.children
        .filter(
          (child) => child.visible &&
            child.name.startsWith("transform-handle-")
        )
        .map((child) => child.name.replace("transform-handle-", ""));
    },
    lookFrom(
      x,
      y,
      z
    ): void {
      camera.position.set(x, y, z);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld(true);
      scene.updateMatrixWorld(true);
    },
    send(
      type,
      point,
      eventOptions = {}
    ): void {
      element.dispatchEvent(pointerAt({
        camera,
        element,
        target: point,
        type,
        pointerId: eventOptions.pointerId,
        button: eventOptions.button,
        altKey: eventOptions.altKey
      }));
    },
    drag(
      from,
      to,
      eventOptions
    ): void {
      harness.send("pointerdown", from, eventOptions);
      harness.send("pointermove", to, eventOptions);
    }
  };

  return harness;
}

export function rotatedAround(
  point: THREE.Vector3,
  center: THREE.Vector3,
  angle: number
): THREE.Vector3 {
  return point
    .clone()
    .sub(center)
    .applyAxisAngle(UP, angle)
    .add(center);
}

export function assertClose(
  actual: number | null,
  expected: number,
  message = "value"
): void {
  assert.ok(actual !== null, `${message}: expected ${expected}, received null`);
  assert.ok(
    Math.abs(actual - expected) < 1e-6,
    `${message}: expected ${expected}, received ${actual}`
  );
}

export function assertVector(
  actual: THREE.Vector3,
  expected: [number, number, number],
  message = "vector"
): void {
  expected.forEach((value, index) => {
    assert.ok(
      Math.abs(actual.getComponent(index) - value) < 1e-6,
      `${message}: expected [${expected}], received [${actual.toArray()}]`
    );
  });
}

export function assertQuaternion(
  actual: THREE.Quaternion,
  expected: THREE.Quaternion,
  message = "quaternion"
): void {
  const received = `${message}: expected [${expected.toArray()}], ` +
    `received [${actual.toArray()}]`;

  assert.ok(Math.abs(actual.length() - 1) < 1e-6, received);
  assert.ok(Math.abs(actual.dot(expected)) > 1 - 1e-9, received);
}

export function pressEscape(): void {
  document.dispatchEvent(
    new window.KeyboardEvent("keydown", { key: "Escape" })
  );
}
