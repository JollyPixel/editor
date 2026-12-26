// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  describeShaderUniform,
  isShaderUniformValue,
  shaderUniformFromJSON
} from "../../src/assets/Shader.ts";

describe("Shader uniforms", () => {
  test("describe each kind of value and read it back from its JSON", () => {
    for (const [value, fallback, kind, json] of [
      [2, 1, "number", 2],
      [new THREE.Color("#ff8800"), new THREE.Color(), "color", "#ff8800"],
      [new THREE.Vector2(1, 2), new THREE.Vector2(), "vector2", { x: 1, y: 2 }],
      [new THREE.Vector3(1, 2, 3), new THREE.Vector3(), "vector3", { x: 1, y: 2, z: 3 }],
      [new THREE.Vector4(1, 2, 3, 4), new THREE.Vector4(), "vector4", { x: 1, y: 2, z: 3, w: 4 }]
    ] as const) {
      assert.ok(isShaderUniformValue(value), kind);
      assert.deepEqual(describeShaderUniform(value), { kind, json });
      assert.deepEqual(shaderUniformFromJSON(fallback, json), value);
      assert.deepEqual(shaderUniformFromJSON(fallback, "invalid"), fallback);
    }
    assert.deepEqual(describeShaderUniform(new THREE.Texture()), { kind: "texture" });
    assert.equal(isShaderUniformValue("#ff8800"), false);
  });

  test("keep the fallback component a stored vector lacks, without changing it", () => {
    const fallback = new THREE.Vector2(5, 6);

    assert.deepEqual(shaderUniformFromJSON(fallback, { x: 1, y: "2" }), new THREE.Vector2(1, 6));
    assert.deepEqual(fallback, new THREE.Vector2(5, 6));
  });
});
