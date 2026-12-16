// Import Third-party Dependencies
import * as THREE from "three";
import { Renderer } from "three/webgpu";

// Import Internal Dependencies
import type { PulledChunkGeometry } from "./PulledChunkGeometry.ts";
import { rasterizedSide } from "./directionCulling.ts";

// CONSTANTS
const kIndirectFirstInstance = "indirect-first-instance";
const kQuadIndexCount = 6;
const kRecords: number[] = [];

export class PulledChunkMesh extends THREE.Mesh<
  PulledChunkGeometry,
  THREE.Material
> {
  #offsetStack: number[][] = [];
  #depth = 0;

  constructor(
    geometry: PulledChunkGeometry,
    material: THREE.Material
  ) {
    super(geometry, material);
    this.onBeforeRender = this.#drawFacingRecords;
    this.onAfterRender = this.#restoreOuterRecords;
  }

  override raycast(
    raycaster: THREE.Raycaster,
    intersects: THREE.Intersection[]
  ): void {
    this.geometry.raycastMesh(this, raycaster, intersects);
  }

  readonly #drawFacingRecords = (
    renderer: unknown,
    scene: THREE.Scene,
    camera: THREE.Camera,
    _geometry: unknown,
    material: THREE.Material
  ): void => {
    this.#offsetStack[this.#depth] ??= [];
    const offsets = this.#offsetStack[this.#depth];
    this.#depth++;
    if (!drawsIndirect(renderer)) {
      this.geometry.indirect = null;

      return;
    }

    this.geometry.selectFacing(
      camera,
      this.matrixWorld,
      rasterizedSide(scene, material, renderer.shadowMap.type),
      kRecords,
      material.transparent
    );

    this.geometry.drawRecords(kRecords, offsets);
    for (const record of kRecords) {
      renderer.info.update(
        this,
        kQuadIndexCount,
        this.geometry.ranges.faces(record)
      );
    }
  };

  readonly #restoreOuterRecords = (): void => {
    this.#depth--;
    if (this.#depth > 0) {
      this.geometry.indirectOffset = this.#offsetStack[this.#depth - 1];
    }
  };
}

function drawsIndirect(
  renderer: unknown
): renderer is Renderer {
  return renderer instanceof Renderer &&
    "isWebGPUBackend" in renderer.backend &&
    renderer.hasFeature(kIndirectFirstInstance);
}
