// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MODEL_DEFAULTS } from "@jolly-pixel/backend.three";
import type { ChoiceRow } from "@jolly-pixel/asset.scene/contract";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { modelForm } from "#src/sceneComponents/modelForm.ts";

describe("modelForm", () => {
  test("offers no animation, every clip of the model and the chosen clip", () => {
    const model = {
      object: new THREE.Group(),
      animations: ["idle", "walk"].map((name) => new THREE.AnimationClip(name, 1, []))
    };

    for (const [animation, loaded, expected] of [
      ["", model, ["", "idle", "walk"]],
      ["walk", model, ["", "idle", "walk"]],
      ["walk", null, ["", "walk"]]
    ] as const) {
      const [row] = modelForm({ ...MODEL_DEFAULTS, animation }, loaded);
      assert.deepEqual(
        (row as ChoiceRow).options.map((option) => option.value),
        expected
      );
    }
  });
});
