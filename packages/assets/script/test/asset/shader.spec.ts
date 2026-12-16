// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { loadShader } from "@jolly-pixel/scripting/three";

// Import Internal Dependencies
import { SHADER_TEMPLATE } from "#src/asset/shader.ts";

describe("SHADER_TEMPLATE", () => {
  test("compiles to a standard material", async() => {
    const shader = await loadShader(SHADER_TEMPLATE, "shaders/Water.tsl.ts");

    assert.equal(shader.createMaterial().material.type, "MeshStandardNodeMaterial");
  });
});
