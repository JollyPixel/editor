// Import Third-party Dependencies
import {
  type Actor,
  Systems
} from "@jolly-pixel/ecs";
import type * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  shaderFields,
  type ShadedMaterial,
  type Shader,
  type ShaderUniformValues
} from "../../../assets/Shader.ts";
import { FieldSlot } from "./FieldSlot.ts";

export interface ShadingOptions {
  shader: Shader;
  /**
   * A missing uniform keeps its declared default.
   * @default {}
   */
  uniforms?: ShaderUniformValues;
  /**
   * @default ComponentBindings.NONE
   */
  fields?: Systems.ScalarFieldReader;
}

export class Shading {
  readonly shader: Shader;

  #shaded: ShadedMaterial;
  #uniforms: ShaderUniformValues;
  #fields: Systems.ScalarFieldReader;
  #slots: FieldSlot[];
  #sleep: (() => void) | null;

  constructor(
    actor: Actor<any>,
    options: ShadingOptions
  ) {
    const {
      shader,
      uniforms = {},
      fields = Systems.ComponentBindings.NONE
    } = options;
    const { world } = actor;

    this.shader = shader;
    this.#shaded = shader.createMaterial(uniforms);
    this.#uniforms = {
      ...shader.uniforms,
      ...uniforms
    };
    this.#fields = fields;
    this.#slots = shaderFields(shader).map(
      (input) => new FieldSlot(input, world.sceneManager.graph.fieldTextures)
    );
    this.#sleep = this.#shaded.animated ?
      world.keepAlive(() => true) :
      null;
  }

  get material(): THREE.Material {
    return this.#shaded.material;
  }

  get uniforms(): ShaderUniformValues {
    return this.#uniforms;
  }

  assign(
    values: ShaderUniformValues
  ): void {
    this.#uniforms = {
      ...this.#uniforms,
      ...values
    };
    this.#shaded.assign(Object.assign(
      { ...values },
      ...this.#slots.map(({ uniforms }) => uniforms)
    ));
  }

  followFields(
    mesh: THREE.Mesh
  ): void {
    if (this.#slots.length > 0) {
      mesh.onBeforeRender = () => this.#follow(mesh.matrixWorld);
    }
  }

  dispose(): void {
    this.#sleep?.();
    this.#sleep = null;
    for (const slot of this.#slots) {
      slot.release();
    }
    this.#shaded.material.dispose();
  }

  #follow(
    surface: THREE.Matrix4
  ): void {
    for (const slot of this.#slots) {
      const { texture, u, v } = slot.input;
      if (slot.follow(this.#fields.field(texture), surface)) {
        this.#shaded.assign(slot.uniforms ?? {
          [texture]: this.#uniforms[texture],
          [u]: this.#uniforms[u],
          [v]: this.#uniforms[v]
        });
      }
    }
  }
}
