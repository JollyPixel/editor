// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  PassInspector,
  type RenderPassFrame,
  type RenderPassKind,
  type TimestampSource
} from "./PassInspector.ts";

// CONSTANTS
const kDefaultWindow = 60;

export interface RenderPassTiming {
  readonly name: string;
  readonly kind: RenderPassKind;
  /**
   * Average CPU milliseconds per frame, nested passes excluded.
   */
  readonly cpu: number;
  /**
   * Average GPU milliseconds per frame, `null` without timestamp queries.
   */
  readonly gpu: number | null;
  /**
   * Average runs per frame.
   */
  readonly count: number;
}

export interface RenderPassesOptions {
  /**
   * Frames `timings()` averages over.
   * @default 60
   */
  window?: number;
  timestamps?: TimestampSource;
}

interface PassTotal {
  name: string;
  kind: RenderPassKind;
  cpu: number;
  gpu: number | null;
  count: number;
}

export type RenderPassListener = (
  frame: RenderPassFrame
) => void;

export class RenderPasses {
  readonly #renderer: THREE.WebGPURenderer;
  readonly #timestamps: TimestampSource;
  readonly #window: number;
  readonly #listeners = new Set<RenderPassListener>();
  #frames: RenderPassFrame[] = [];
  #retains = 0;
  #inspector: PassInspector | null = null;
  #previous: THREE.InspectorBase | null = null;

  constructor(
    renderer: THREE.WebGPURenderer,
    options: RenderPassesOptions = {}
  ) {
    this.#renderer = renderer;
    this.#timestamps = options.timestamps ?? rendererTimestamps(renderer);
    this.#window = Math.max(1, Math.floor(options.window ?? kDefaultWindow));
  }

  get active(): boolean {
    return this.#inspector !== null;
  }

  get gpuTimed(): boolean {
    return this.#timestamps.tracksTimestamps;
  }

  retain(): () => void {
    this.#retains++;
    if (this.#inspector === null) {
      this.#previous = this.#renderer.inspector;
      this.#inspector = new PassInspector(
        this.#timestamps,
        (frame) => this.#record(frame)
      );
      this.#renderer.inspector = this.#inspector;
    }

    let released = false;

    return () => {
      if (!released) {
        released = true;
        this.#release();
      }
    };
  }

  subscribe(
    listener: RenderPassListener
  ): () => void {
    this.#listeners.add(listener);

    return () => this.#listeners.delete(listener);
  }

  timings(): RenderPassTiming[] {
    const frames = this.#frames.length;
    const totals = new Map<string, PassTotal>();
    for (const frame of this.#frames) {
      for (const pass of frame.passes) {
        const key = `${pass.kind}:${pass.name}`;
        const total: PassTotal = totals.get(key) ?? {
          name: pass.name,
          kind: pass.kind,
          cpu: 0,
          gpu: null,
          count: 0
        };
        total.cpu += pass.selfTime;
        total.count++;
        if (pass.gpu !== null) {
          total.gpu = (total.gpu ?? 0) + pass.gpu;
        }
        totals.set(key, total);
      }
    }

    return [...totals.values()]
      .map((total) => {
        return {
          name: total.name,
          kind: total.kind,
          cpu: total.cpu / frames,
          gpu: total.gpu === null ? null : total.gpu / frames,
          count: total.count / frames
        };
      })
      .toSorted((left, right) => cost(right) - cost(left));
  }

  dispose(): void {
    this.#retains = 0;
    this.#uninstall();
    this.#listeners.clear();
  }

  #release(): void {
    this.#retains = Math.max(0, this.#retains - 1);
    if (this.#retains === 0) {
      this.#uninstall();
    }
  }

  #uninstall(): void {
    if (this.#inspector === null) {
      return;
    }

    if (this.#renderer.inspector === this.#inspector) {
      this.#renderer.inspector = this.#previous ?? new THREE.InspectorBase();
    }
    this.#inspector.dispose();
    this.#inspector = null;
    this.#previous = null;
    this.#frames = [];
  }

  #record(
    frame: RenderPassFrame
  ): void {
    this.#frames.push(frame);
    if (this.#frames.length > this.#window) {
      this.#frames.splice(0, this.#frames.length - this.#window);
    }
    for (const listener of this.#listeners) {
      listener(frame);
    }
  }
}

function cost(
  timing: RenderPassTiming
): number {
  return Math.max(timing.cpu, timing.gpu ?? 0);
}

export function rendererTimestamps(
  renderer: THREE.WebGPURenderer
): TimestampSource {
  const backend: object = renderer.backend;

  return {
    get tracksTimestamps() {
      return "trackTimestamp" in backend && backend.trackTimestamp === true;
    },
    async resolve() {
      await renderer.resolveTimestampsAsync(THREE.TimestampQuery.RENDER);
      await renderer.resolveTimestampsAsync(THREE.TimestampQuery.COMPUTE);
    },
    read(uid) {
      if (
        !("hasTimestampQuery" in backend) ||
        typeof backend.hasTimestampQuery !== "function" ||
        !("getTimestamp" in backend) ||
        typeof backend.getTimestamp !== "function" ||
        backend.hasTimestampQuery(uid) !== true
      ) {
        return null;
      }

      const duration: unknown = backend.getTimestamp(uid);

      return typeof duration === "number" ? duration : null;
    }
  };
}
