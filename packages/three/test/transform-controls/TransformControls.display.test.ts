// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  assertClose,
  createHarness
} from "./harness.ts";

describe("display", () => {
  test("fades every handle until one is hovered or dragged", () => {
    const harness = createHarness({
      appearance: {
        idleOpacity: 0.4
      }
    });
    function opacity(
      key: string
    ): number {
      const visual = harness.handle(key).getObjectByName(
        "transform-handle-visual"
      ) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

      return visual.material.opacity;
    }
    const start = harness.pointOnHandle("x-positive");

    assertClose(opacity("y-positive"), 0.4);
    harness.send("pointermove", start);
    assertClose(opacity("y-positive"), 1);
    harness.send("pointerdown", start);
    harness.send("pointerup", start);
    harness.send("pointermove", new THREE.Vector3(-5, -5, -5));
    assertClose(opacity("y-positive"), 0.4);

    harness.controls.mode = "rotate";
    assertClose(opacity("y-positive"), 0.4);

    harness.controls.dispose();
  });

  test("shows only the dragged handle on request", () => {
    const harness = createHarness({
      appearance: {
        hideInactive: true
      }
    });
    const start = harness.pointOnHandle("x-positive");

    harness.send("pointerdown", start);
    assert.deepEqual(harness.visibleHandles(), ["translate-x-positive"]);
    harness.send("pointerup", start);
    assert.equal(harness.visibleHandles().length, 6);

    harness.controls.dispose();
  });

  test("rebuilds the handles when the appearance changes, ending the drag", () => {
    const harness = createHarness();
    const { controls } = harness;
    const ends: unknown[] = [];
    controls.addEventListener("end", (event) => ends.push(event));
    harness.send("pointerdown", harness.pointOnHandle("x-positive"));

    controls.appearance = {
      directions: "both",
      planes: false,
      size: 0.2
    };

    assert.equal(ends.length, 1);
    assert.equal(controls.dragging, false);
    assert.equal(controls.size, 0.2);
    assert.equal(controls.appearance.directions, "both");
    assert.deepEqual(harness.visibleHandles().sort(), [
      "translate-x-negative",
      "translate-x-positive",
      "translate-y-negative",
      "translate-y-positive",
      "translate-z-negative",
      "translate-z-positive"
    ]);
    harness.send("pointerdown", harness.pointOnHandle("x-negative"));
    assert.equal(controls.dragging, true);

    controls.dispose();
  });

  test("keeps the current handles when the new appearance is invalid", () => {
    const harness = createHarness();
    const handles = harness.visibleHandles();

    assert.throws(() => {
      harness.controls.appearance = { size: -1 };
    }, RangeError);
    assert.deepEqual(harness.visibleHandles(), handles);

    harness.controls.dispose();
  });

  test("keeps its size in pixels when the viewport is resized", () => {
    const harness = createHarness({ pixelSize: 50 });
    const { controls, element } = harness;
    let height = 500;
    Object.defineProperty(element, "clientHeight", { get: () => height });
    const scale = harness.gizmoScale();

    height = 1_000;
    assertClose(harness.gizmoScale(), scale / 2);

    controls.pixelSize = null;
    controls.size = 0.1;
    assertClose(harness.gizmoScale(), scale);
    assert.throws(() => {
      controls.pixelSize = 0;
    }, RangeError);

    controls.dispose();
  });

  test("resizes live and rejects a size that is not positive", () => {
    const harness = createHarness();
    const scale = harness.gizmoScale();

    harness.controls.size *= 2;
    assertClose(harness.gizmoScale(), scale * 2);
    assert.throws(() => {
      harness.controls.size = 0;
    }, RangeError);

    harness.controls.dispose();
  });
});
