// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import type * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  shaderFields,
  type ShadedMaterial,
  type Shader,
  type ShaderUniformValues
} from "../../../assets/Shader.ts";
import { FieldSlot } from "./FieldSlot.ts";
import type { MeshResources } from "./MeshResources.ts";

export interface FieldShadingOptions {
  shader: Shader;
  uniforms: ShaderUniformValues;
  fields: Systems.ScalarFieldReader;
  resources: MeshResources;
}

export class FieldShading implements ShadedMaterial {
  #shading: ShadedMaterial;
  #authored: ShaderUniformValues;
  #fields: Systems.ScalarFieldReader;
  #slots: FieldSlot[];

  constructor(
    options: FieldShadingOptions
  ) {
    const { shader, uniforms, fields, resources } = options;
    this.#shading = shader.createMaterial(uniforms);
    this.#authored = {
      ...shader.uniforms,
      ...uniforms
    };
    this.#fields = fields;
    this.#slots = shaderFields(shader).map(
      (input) => new FieldSlot(input, resources)
    );
  }

  get material(): THREE.Material {
    return this.#shading.material;
  }

  get animated(): boolean {
    return this.#shading.animated;
  }

  assign(
    values: ShaderUniformValues
  ): void {
    this.#authored = {
      ...this.#authored,
      ...values
    };
    this.#shading.assign(Object.assign(
      { ...values },
      ...this.#slots.map(({ uniforms }) => uniforms)
    ));
  }

  attach(
    mesh: THREE.Mesh
  ): void {
    if (this.#slots.length > 0) {
      mesh.onBeforeRender = () => this.#follow(mesh.matrixWorld);
    }
  }

  dispose(): void {
    for (const slot of this.#slots) {
      slot.release();
    }
  }

  #follow(
    surface: THREE.Matrix4
  ): void {
    for (const slot of this.#slots) {
      const { texture, u, v } = slot.input;
      if (slot.follow(this.#fields.field(texture), surface)) {
        this.#shading.assign(slot.uniforms ?? {
          [texture]: this.#authored[texture],
          [u]: this.#authored[u],
          [v]: this.#authored[v]
        });
      }
    }
  }
}
