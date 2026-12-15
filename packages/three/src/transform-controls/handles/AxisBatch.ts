// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { AxisHandle } from "./AxisHandle.ts";

export class AxisBatch extends THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicNodeMaterial> {
  readonly #handles: AxisHandle[];

  constructor(
    handles: AxisHandle[]
  ) {
    const { geometry, material } = handles[0].visual;
    super(geometry, material.clone(), handles.length);

    this.#handles = [...handles];
    this.name = "transform-axes";
    this.frustumCulled = false;
    this.material.color.set(0xffffff);

    for (const handle of handles) {
      handle.visual.visible = false;
    }

    this.sync();
  }

  sync(): void {
    this.#handles.sort((a, b) => a.visual.renderOrder - b.visual.renderOrder || a.id - b.id);
    this.count = 0;

    for (const handle of this.#handles) {
      if (!handle.visible) {
        continue;
      }

      handle.updateMatrix();
      this.setMatrixAt(this.count, handle.matrix);
      this.setColorAt(this.count, handle.visual.material.color);
      this.material.opacity = handle.visual.material.opacity;
      this.renderOrder = handle.visual.renderOrder;
      this.count++;
    }

    this.visible = this.count > 0;
    this.instanceMatrix.needsUpdate = true;
    if (this.instanceColor !== null) {
      this.instanceColor.needsUpdate = true;
    }
  }

  override dispose(): this {
    this.material.dispose();
    super.dispose();

    return this;
  }
}
