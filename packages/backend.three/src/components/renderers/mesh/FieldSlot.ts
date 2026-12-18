// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type {
  ShaderField,
  ShaderUniformValues
} from "../../../assets/Shader.ts";
import type { ResourceLease } from "../../../rendering/resources/SharedResources.ts";
import type { MeshResources } from "./MeshResources.ts";

// CONSTANTS
const kWorldToSource = new THREE.Matrix4();
const kOrigin = new THREE.Vector3();

export class FieldSlot {
  readonly input: ShaderField;

  #resources: MeshResources;
  #field: Systems.ScalarField | null = null;
  #texture: ResourceLease<THREE.DataTexture> | null = null;
  #worldToSource = new THREE.Matrix4();
  #uniforms: ShaderUniformValues | null = null;

  constructor(
    input: ShaderField,
    resources: MeshResources
  ) {
    this.input = input;
    this.#resources = resources;
  }

  get uniforms(): ShaderUniformValues | null {
    return this.#uniforms;
  }

  follow(
    bound: Systems.ScalarFieldOutput | null,
    surface: THREE.Matrix4
  ): boolean {
    if (bound === null) {
      return this.release();
    }

    const { source, output } = bound;
    const { matrixWorld } = source.actor.node.object3D;
    if (matrixWorld.determinant() === 0) {
      return this.release();
    }

    kWorldToSource.copy(matrixWorld).invert();
    kOrigin.setFromMatrixPosition(surface).applyMatrix4(kWorldToSource);
    const field = source.fieldAt(kOrigin.y, output);
    if (field === null) {
      return this.release();
    }
    if (field === this.#field && this.#worldToSource.equals(kWorldToSource)) {
      return false;
    }

    this.#worldToSource.copy(kWorldToSource);
    this.#uniforms = this.#project(field);

    return true;
  }

  release(): boolean {
    const wasBound = this.#uniforms !== null;
    this.#texture?.release();
    this.#texture = null;
    this.#field = null;
    this.#uniforms = null;

    return wasBound;
  }

  #project(
    field: Systems.ScalarField
  ): ShaderUniformValues {
    if (this.#texture === null || field !== this.#field) {
      const previous = this.#texture;
      this.#texture = this.#resources.fieldTexture(field);
      this.#field = field;
      previous?.release();
    }

    const { texture, u, v } = this.input;
    const { elements } = this.#worldToSource;

    return {
      [texture]: this.#texture.value,
      [u]: new THREE.Vector4(
        elements[0],
        elements[4],
        elements[8],
        elements[12] - field.originX
      ).divideScalar(field.sizeX),
      [v]: new THREE.Vector4(
        elements[2],
        elements[6],
        elements[10],
        elements[14] - field.originZ
      ).divideScalar(field.sizeZ)
    };
  }
}
