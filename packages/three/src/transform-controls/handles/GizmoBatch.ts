// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { GizmoElement } from "./GizmoElement.ts";
import type { GizmoPart } from "./GizmoPart.ts";
import { createGizmoMaterial } from "./gizmoMaterial.ts";
import { mergeGizmoParts } from "./mergeGizmoParts.ts";

export interface GizmoBatchOptions {
  elements: Iterable<GizmoElement>;
  depthTest: boolean;
  renderOrder: number;
}

interface PartSlot {
  element: GizmoElement;
  part: GizmoPart;
  triangles: readonly number[];
  tint: THREE.Vector4;
  clip: THREE.Vector4;
}

export class GizmoBatch extends THREE.Mesh<
  THREE.BufferGeometry,
  THREE.MeshBasicNodeMaterial
> {
  readonly #slots: PartSlot[];
  readonly #index: THREE.BufferAttribute;
  #drawn: PartSlot[] = [];

  constructor(
    options: GizmoBatchOptions
  ) {
    const { elements, depthTest, renderOrder } = options;
    const slots: PartSlot[] = [];
    let vertexCount = 0;
    let indexCount = 0;
    for (const element of elements) {
      for (const part of element.parts) {
        const triangles = part.trianglesFrom(vertexCount);
        slots.push({
          element,
          part,
          triangles,
          tint: new THREE.Vector4(),
          clip: new THREE.Vector4()
        });
        vertexCount += part.vertexCount;
        indexCount += triangles.length;
      }
    }

    super(
      mergeGizmoParts(slots.map(({ part }) => part)),
      createGizmoMaterial({
        transforms: slots.map(({ element }) => element.matrix),
        tints: slots.map(({ tint }) => tint),
        clips: slots.map(({ clip }) => clip),
        depthTest
      })
    );

    this.#slots = slots;
    this.#index = new THREE.BufferAttribute(new Uint32Array(indexCount), 1);
    this.geometry.setIndex(this.#index);
    this.name = "transform-gizmo-batch";
    this.renderOrder = renderOrder;
    this.frustumCulled = false;
  }

  sync(): void {
    const drawn = this.#slots.filter(({ element }) => element.visible);
    for (const { part, tint, clip } of drawn) {
      const { r, g, b } = part.color;
      tint.set(r, g, b, part.opacity);
      if (part.clip !== null) {
        const { x, y, z } = part.clip.eye;
        clip.set(x, y, z, part.clip.margin);
      }
    }

    drawn.sort((a, b) => a.part.order - b.part.order);
    if (
      drawn.length !== this.#drawn.length ||
      drawn.some((slot, index) => slot !== this.#drawn[index])
    ) {
      this.#drawn = drawn;
      this.#writeIndex();
    }
    this.visible = drawn.length > 0;
  }

  override raycast(): void {
    return;
  }

  override dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }

  #writeIndex(): void {
    let count = 0;
    for (const { triangles } of this.#drawn) {
      this.#index.array.set(triangles, count);
      count += triangles.length;
    }
    this.geometry.setDrawRange(0, count);
    this.#index.needsUpdate = true;
  }
}
