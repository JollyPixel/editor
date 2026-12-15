// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { COMPACT_GIZMO_APPEARANCE } from "#src/index.ts";
import { createHarness } from "./harness.ts";

describe("rendering", () => {
  test("draws the compact axes together and keeps the planes and center separate", () => {
    const { controls } = createHarness({ appearance: COMPACT_GIZMO_APPEARANCE });
    const draws: string[] = [];

    controls.helper.traverseVisible((object) => {
      if (object instanceof THREE.Mesh && object.material.visible) {
        draws.push(object.name);
      }
    });

    assert.equal(draws.filter((name) => name === "transform-axes").length, 1);
    assert.equal(draws.filter((name) => name === "transform-handle-visual").length, 4);

    controls.dispose();
  });

  test("paints the hovered axis in camera order", () => {
    const harness = createHarness({ appearance: COMPACT_GIZMO_APPEARANCE });
    const axes = harness.controls.helper.getObjectByName("transform-axes");
    const color = new THREE.Color();

    assert.ok(axes instanceof THREE.InstancedMesh);
    assert.equal(axes.count, 3);

    axes.getColorAt(2, color);
    assert.equal(color.getHexString(), "6fb3ff");

    harness.send("pointermove", harness.pointOnHandle("x-positive"));
    harness.scene.updateMatrixWorld(true);

    axes.getColorAt(1, color);
    assert.equal(color.getHexString(), "ffd452");

    harness.controls.dispose();
  });

  test("hides the move axes when switching to rotation", () => {
    const { controls, scene } = createHarness();
    const axes = controls.helper.getObjectByName("transform-axes");
    assert.ok(axes?.visible);

    controls.mode = "rotate";
    scene.updateMatrixWorld(true);

    assert.equal(axes.visible, false);

    controls.dispose();
  });

  test("visible meshes join the transparent pass", () => {
    const harness = createHarness({
      appearance: {
        center: { outline: { opacity: 1 } },
        outline: { opacity: 1 }
      }
    });
    harness.controls.mode = "rotate";
    harness.controls.mode = "scale";

    const names = new Set<string>();
    const opaque: string[] = [];
    harness.controls.helper.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) {
        return;
      }
      const material = object.material as THREE.Material;
      if (!material.visible) {
        return;
      }
      names.add(object.name);
      if (!material.transparent) {
        opaque.push(`${object.parent?.name}/${object.name}`);
      }
    });

    assert.deepEqual([...names].sort(), [
      "transform-axes",
      "transform-handle-outline",
      "transform-handle-visual",
      "transform-silhouette"
    ]);
    assert.deepEqual(opaque, []);

    harness.controls.dispose();
  });
});
