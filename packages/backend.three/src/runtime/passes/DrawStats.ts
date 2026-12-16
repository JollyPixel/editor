// Import Third-party Dependencies
import * as THREE from "three/webgpu";

export class DrawStats {
  readonly values = {
    drawCalls: 0,
    voxelDrawCalls: 0,
    voxelIndirectDraws: 0,
    batchedDrawCalls: 0,
    instancedDrawCalls: 0,
    outputDrawCalls: 0,
    transparentDrawCalls: 0,
    shadowDrawCalls: 0,
    otherDrawCalls: 0,
    voxelVisibleChunks: 0,
    objects: 0,
    batches: 0
  };

  readonly #objects = new Set<number>();
  readonly #chunks = new Set<string>();
  readonly #batches = new Set<number>();
  readonly #shadow: boolean;

  constructor(
    shadow: boolean
  ) {
    this.#shadow = shadow;
  }

  record(
    object: THREE.Object3D
  ): void {
    const counts = this.values;

    counts.drawCalls++;
    this.#objects.add(object.id);
    counts.objects = this.#objects.size;

    if (this.#shadow) {
      counts.shadowDrawCalls++;
    }

    const chunk: unknown = object.userData.voxelChunk;
    if (typeof chunk === "string") {
      this.#chunks.add(chunk);
      counts.voxelVisibleChunks = this.#chunks.size;
      counts.voxelDrawCalls++;

      if (object instanceof THREE.Mesh && object.geometry.indirect !== null) {
        counts.voxelIndirectDraws++;
      }
    }
    else if (object.userData.frameOutput === true) {
      counts.outputDrawCalls++;
    }
    else if ("isBatchedMesh" in object && object.isBatchedMesh === true) {
      this.#batches.add(object.id);
      counts.batches = this.#batches.size;
      counts.batchedDrawCalls++;
    }
    else if ("isInstancedMesh" in object && object.isInstancedMesh === true) {
      counts.instancedDrawCalls++;
    }
    else {
      counts.otherDrawCalls++;
    }

    if (
      !this.#shadow &&
      "material" in object &&
      object.material instanceof THREE.Material &&
      object.material.transparent
    ) {
      counts.transparentDrawCalls++;
    }
  }
}

export function frameSettings(
  renderer: THREE.WebGPURenderer
): Record<string, string | number> {
  const { backend, domElement, info } = renderer;
  const parameters = "parameters" in backend ? backend.parameters : null;
  const settings: Record<string, string | number> = {
    gpuRequested: Number(
      parameters &&
      typeof parameters === "object" &&
      "trackTimestamp" in parameters &&
      parameters.trackTimestamp === true
    ),
    frame: info.frame,
    frameDrawCalls: info.render.drawCalls,
    backend: "isWebGPUBackend" in backend ? "WebGPU" : "WebGL",
    pixelRatio: renderer.getPixelRatio(),
    width: domElement.width,
    height: domElement.height,
    samples: renderer.samples
  };

  if ("_pipelines" in renderer) {
    const pipelines = renderer._pipelines;
    if (
      pipelines &&
      typeof pipelines === "object" &&
      "caches" in pipelines &&
      pipelines.caches instanceof Map
    ) {
      settings.pipelineCount = pipelines.caches.size;
    }
  }

  return settings;
}
