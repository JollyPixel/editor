// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  PassInspector,
  type RenderPassFrame,
  type RenderPassKind
} from "./PassInspector.ts";
import {
  passCost,
  passKey
} from "./passCost.ts";
import { hasGpuTimer } from "../hasGpuTimer.ts";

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
  /**
   * Measures the GPU time of each pass when the device supports it.
   * @default false
   */
  gpuTime?: boolean;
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

export type RenderPassActiveListener = (
  active: boolean
) => void;

export class RenderPasses {
  readonly #renderer: THREE.WebGPURenderer;
  readonly #gpuTime: boolean;
  readonly #window: number;
  readonly #listeners = new Set<RenderPassListener>();
  readonly #activeListeners = new Set<RenderPassActiveListener>();
  #frames: RenderPassFrame[] = [];
  #retains = 0;
  #inspector: PassInspector | null = null;
  #previous: THREE.InspectorBase | null = null;

  constructor(
    renderer: THREE.WebGPURenderer,
    options: RenderPassesOptions = {}
  ) {
    this.#renderer = renderer;
    this.#gpuTime = options.gpuTime ?? false;
    this.#window = Math.max(1, Math.floor(options.window ?? kDefaultWindow));
  }

  get active(): boolean {
    return this.#inspector !== null;
  }

  get gpuTimed(): boolean {
    return this.#gpuTime && hasGpuTimer(this.#renderer);
  }

  retain(): () => void {
    this.#retains++;
    if (this.#inspector === null) {
      this.#previous = this.#renderer.inspector;
      this.#inspector = new PassInspector(
        this.#renderer,
        (frame) => this.#record(frame),
        { gpuTime: this.#gpuTime }
      );
      this.#renderer.inspector = this.#inspector;
      this.#notifyActive(true);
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

  subscribeActive(
    listener: RenderPassActiveListener
  ): () => void {
    this.#activeListeners.add(listener);

    return () => this.#activeListeners.delete(listener);
  }

  timings(): RenderPassTiming[] {
    const frames = this.#frames.length;
    const totals = new Map<string, PassTotal>();
    for (const frame of this.#frames) {
      for (const pass of frame.passes) {
        const key = passKey(pass);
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
      .toSorted((left, right) => passCost(right.cpu, right.gpu) - passCost(left.cpu, left.gpu));
  }

  dispose(): void {
    this.#retains = 0;
    this.#uninstall();
    this.#listeners.clear();
    this.#activeListeners.clear();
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
    this.#notifyActive(false);
  }

  #notifyActive(
    active: boolean
  ): void {
    for (const listener of this.#activeListeners) {
      listener(active);
    }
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
