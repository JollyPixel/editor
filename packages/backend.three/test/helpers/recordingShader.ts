// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type {
  Shader,
  ShaderUniformValues
} from "../../src/assets/Shader.ts";

export function recordingShader(
  uniforms: ShaderUniformValues = {},
  animated = false
) {
  const created: ShaderUniformValues[] = [];
  const assigned: ShaderUniformValues[] = [];
  const material = new THREE.MeshBasicMaterial();
  const shader: Shader = {
    uniforms,
    createMaterial: (values = {}) => {
      created.push(values);

      return {
        material,
        animated,
        assign: (next) => assigned.push(next)
      };
    }
  };

  return { shader, created, assigned, material };
}
