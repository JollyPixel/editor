// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  FRAME_METRIC_GROUP,
  type MetricDefinition,
  type MetricSource
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import { hasGpuTimer } from "./hasGpuTimer.ts";

// CONSTANTS
const kDrawGroup = "Draw";
const kMemoryGroup = "Memory";
const kResourcesGroup = "Resources";

export interface RendererMetricsOptions {
  /**
   * `true` adds every metric to the cycling `jolly-stats` tile, `false` none.
   * @default only `calls`
   */
  tile?: boolean;
  /**
   * Adds the `gpuTime` metric when the device supports it.
   * @default false
   */
  gpuTime?: boolean;
}

export interface RendererFrameStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

type MetricTraits = Pick<
  MetricDefinition,
  "unit" | "better" | "tile"
>;

export class RendererMetrics implements MetricSource {
  readonly metrics: readonly MetricDefinition[];

  #renderer: THREE.WebGPURenderer;
  #captured = false;
  #capturedDrawCalls = 0;
  #capturedTriangles = 0;
  #tracksGpuTime: boolean;
  #gpuTime = 0;
  #gpuTimer: THREE.GPUTimer | null = null;

  constructor(
    renderer: THREE.WebGPURenderer,
    options: RendererMetricsOptions = {}
  ) {
    this.#renderer = renderer;
    this.#tracksGpuTime = options.gpuTime === true && hasGpuTimer(renderer);

    const traits: MetricTraits = {
      unit: "count",
      better: "lower",
      tile: options.tile ?? false
    };
    const gpuTime: MetricDefinition[] = this.#tracksGpuTime ?
      [
        {
          ...traits,
          id: "gpuTime",
          label: "GPU",
          unit: "ms",
          group: FRAME_METRIC_GROUP,
          view: "chart",
          palette: {
            ink: "var(--jolly-stats-gpu, light-dark(#5b3fc4, #a48cff))"
          },
          sample: () => this.#gpuTime
        }
      ] :
      [];
    this.metrics = [
      ...gpuTime,
      {
        ...traits,
        id: "calls",
        label: "Draw calls",
        group: kDrawGroup,
        tile: options.tile ?? true,
        sample: () => this.#drawCalls
      },
      {
        ...traits,
        id: "renderedTriangles",
        label: "Triangles",
        group: kDrawGroup,
        sample: () => this.#triangles
      },
      {
        ...traits,
        id: "geometryMemory",
        label: "Geometry",
        unit: "bytes",
        group: kMemoryGroup,
        view: "value",
        sample: () => {
          const { attributesSize, indexAttributesSize } = renderer.info.memory;

          return attributesSize + indexAttributesSize;
        }
      },
      {
        ...traits,
        id: "textureMemory",
        label: "Textures",
        unit: "bytes",
        group: kMemoryGroup,
        view: "value",
        sample: () => renderer.info.memory.texturesSize
      },
      {
        ...traits,
        id: "geometries",
        label: "Geometries",
        group: kResourcesGroup,
        view: "value",
        sample: () => renderer.info.memory.geometries
      },
      {
        ...traits,
        id: "textures",
        label: "Textures",
        group: kResourcesGroup,
        view: "value",
        sample: () => renderer.info.memory.textures
      },
      {
        ...traits,
        id: "programs",
        label: "Shader programs",
        group: kResourcesGroup,
        view: "value",
        sample: () => renderer.info.memory.programs
      }
    ];
  }

  get frame(): RendererFrameStats {
    const { memory } = this.#renderer.info;

    return {
      drawCalls: this.#drawCalls,
      triangles: this.#triangles,
      geometries: memory.geometries,
      textures: memory.textures
    };
  }

  get #drawCalls(): number {
    return this.#captured ?
      this.#capturedDrawCalls :
      this.#renderer.info.render.drawCalls;
  }

  get #triangles(): number {
    return this.#captured ?
      this.#capturedTriangles :
      this.#renderer.info.render.triangles;
  }

  get gpuTime(): number | null {
    return this.#tracksGpuTime ? this.#gpuTime : null;
  }

  beginFrame(): void {
    if (!this.#tracksGpuTime) {
      return;
    }

    void this.#gpuTimer?.end();
    this.#gpuTimer = new THREE.GPUTimer(this.#renderer);
    this.#gpuTimer.begin();
  }

  captureFrame(): void {
    const { render } = this.#renderer.info;

    this.#captured = true;
    this.#capturedDrawCalls = render.drawCalls;
    this.#capturedTriangles = render.triangles;

    const timer = this.#gpuTimer;
    this.#gpuTimer = null;
    if (timer !== null) {
      void this.#readGpuTime(timer);
    }
  }

  async #readGpuTime(
    timer: THREE.GPUTimer
  ): Promise<void> {
    const time = await timer.end();
    if (time !== null) {
      this.#gpuTime = time.delta;
    }
  }
}
