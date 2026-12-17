// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  positionGeometry,
  uniform,
  vec4
} from "three/tsl";

export interface RegionEraser {
  draw(color: THREE.Color | null): void;
  dispose(): void;
}

export class RegionClear implements RegionEraser {
  #renderer: THREE.WebGPURenderer;
  #clearColor = new THREE.Color();
  #color = uniform(new THREE.Vector4());
  #depth = uniform(1);
  #material = new THREE.NodeMaterial();
  #quad: THREE.QuadMesh;

  constructor(
    renderer: THREE.WebGPURenderer
  ) {
    this.#renderer = renderer;

    const material = this.#material;
    material.name = "RegionClear";
    material.blending = THREE.NoBlending;
    material.depthFunc = THREE.AlwaysDepth;
    material.vertexNode = vec4(positionGeometry.xy, 0, 1);
    material.fragmentNode = this.#color;
    material.depthNode = this.#depth;
    this.#quad = new THREE.QuadMesh(material);
    this.#quad.name = "Region clear";
  }

  draw(
    color: THREE.Color | null
  ): void {
    const renderer = this.#renderer;
    if (color === null) {
      const { r, g, b } = renderer.getClearColor(this.#clearColor);
      const a = renderer.getClearAlpha();
      this.#color.value.set(r * a, g * a, b * a, a);
    }
    else {
      this.#color.value.set(color.r, color.g, color.b, 1);
    }
    this.#depth.value = renderer.getClearDepth();

    renderer.render(this.#quad, this.#quad.camera);
  }

  dispose(): void {
    this.#material.dispose();
  }
}
