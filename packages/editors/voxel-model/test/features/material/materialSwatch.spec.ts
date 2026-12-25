// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MaterialSurface } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { materialSwatch } from "#src/features/material/materialSwatch.ts";

test("materialSwatch shows a material's tint with its opacity as alpha, and rings a glowing one", () => {
  const window = { color: "#dff4ff", opacity: 0.45, emissive: "#ff0000" };
  function swatch(
    emissiveIntensity: number
  ) {
    return materialSwatch({
      name: "Window",
      surface: MaterialSurface.create({ ...window, emissiveIntensity })
    });
  }

  assert.deepEqual(materialSwatch(null), { title: "Add material" });
  assert.deepEqual(swatch(0), { title: "Material: Window", color: "#dff4ff73" });
  assert.equal(swatch(0.6).ring, "#ff0000");
});
