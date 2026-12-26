// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  DrawStats,
  frameSettings
} from "./DrawStats.ts";
import { hasGpuTimer } from "../hasGpuTimer.ts";

// CONSTANTS
const kPendingFrames = 8;

export type RenderPassKind = "render" | "compute";

export interface RenderPass {
  readonly stats?: Readonly<Record<string, string | number>>;
  readonly name: string;
  readonly kind: RenderPassKind;
  /**
   * `performance.now()` time the pass began.
   */
  readonly start: number;
  /**
   * CPU milliseconds, nested passes included.
   */
  readonly duration: number;
  /**
   * CPU milliseconds, nested passes excluded.
   */
  readonly selfTime: number;
  /**
   * GPU milliseconds, nested passes excluded, `null` without timestamp queries.
   */
  readonly gpu: number | null;
}

export interface RenderPassFrame {
  readonly passes: readonly RenderPass[];
}

export interface PassInspectorOptions {
  /**
   * Measures the GPU time of each pass when the device supports it.
   * @default false
   */
  gpuTime?: boolean;
  /**
   * @default performance.now
   */
  now?: () => number;
}

interface OpenPass {
  draws?: DrawStats;
  stats?: Record<string, string | number>;
  name: string;
  kind: RenderPassKind;
  start: number;
  duration: number;
  childTime: number;
  timer: THREE.GPUTimer | null;
  gpuTimes: ReturnType<THREE.GPUTimer["end"]>[];
}

interface OpenFrame {
  passes: OpenPass[];
  stack: OpenPass[];
}

export class PassInspector extends THREE.InspectorBase {
  readonly gpuTimed: boolean;

  #onFrame: (frame: RenderPassFrame) => void;
  #now: () => number;
  #frame: OpenFrame | null = null;
  #pending = new Set<OpenFrame>();
  #gpuRequested: boolean;
  #source: THREE.WebGPURenderer;
  #observesDraws = false;
  #restore?: () => void;

  constructor(
    source: THREE.WebGPURenderer,
    onFrame: (frame: RenderPassFrame) => void,
    options: PassInspectorOptions = {}
  ) {
    super();
    const { gpuTime = false, now = () => performance.now() } = options;
    this.#source = source;
    this.#onFrame = onFrame;
    this.#now = now;
    this.#gpuRequested = gpuTime;
    this.gpuTimed = gpuTime && hasGpuTimer(source);

    if (source.info) {
      this.#observesDraws = true;

      const { info } = source;
      const original = info.update;
      const observe: typeof original = (
        object,
        count,
        instances
      ) => {
        original.call(info, object, count, instances);
        this.#frame?.stack.at(-1)?.draws?.record(object);
      };

      info.update = observe;
      this.#restore = () => {
        if (info.update === observe) {
          info.update = original;
        }
      };
    }
  }

  override begin(): void {
    super.begin();
    this.#frame = { passes: [], stack: [] };
  }

  override finish(): void {
    super.finish();
    const frame = this.#frame;
    this.#frame = null;
    if (frame === null || frame.passes.length === 0) {
      return;
    }

    if (this.#observesDraws) {
      const first = frame.passes[0];
      const settings = frameSettings(this.#source, this.#gpuRequested);
      const attributed = frame.passes.reduce(
        (sum, pass) => sum + (pass.draws?.values.drawCalls ?? 0),
        0
      );

      first.stats = {
        ...first.stats,
        ...settings,
        unattributedDrawCalls: this.#source.info.render.drawCalls - attributed
      };

      for (const pass of frame.passes) {
        pass.stats = {
          ...pass.stats,
          ...pass.draws?.values,
          frame: this.#source.info.frame
        };
        delete pass.draws;
      }
    }

    if (!this.gpuTimed) {
      this.#emit(frame);

      return;
    }

    this.#pending.add(frame);
    for (const stale of this.#pending) {
      if (this.#pending.size <= kPendingFrames) {
        break;
      }
      this.#pending.delete(stale);
      this.#emit(stale);
    }
    void this.#settle(frame);
  }

  override beginRender(
    _uid: string,
    scene: THREE.Scene,
    camera: THREE.Camera,
    target?: THREE.RenderTarget | null
  ): void {
    const name = scene.name || scene.type;
    this.#open(camera.name === "" ? name : `${name} (${camera.name})`, "render");

    const pass = this.#frame?.stack.at(-1);
    if (pass && this.#observesDraws) {
      const material = scene.overrideMaterial;
      const shadow = material !== null &&
        material !== undefined &&
        "isShadowPassMaterial" in material &&
        material.isShadowPassMaterial === true;

      pass.draws = new DrawStats(shadow);
      pass.stats = {
        camera: camera.name || camera.uuid,
        targetWidth: target?.width ?? this.#source.domElement.width,
        targetHeight: target?.height ?? this.#source.domElement.height,
        targetSamples: target?.samples ?? this.#source.samples
      };
    }
  }

  override finishRender(): void {
    this.#close();
  }

  override beginCompute(
    _uid: string,
    computeNode: THREE.ComputeNode
  ): void {
    this.#open(computeNode.name || "Compute", "compute");
  }

  override finishCompute(): void {
    this.#close();
  }

  override dispose(): void {
    this.#pending.clear();
    for (const pass of this.#frame?.stack ?? []) {
      this.#pauseTimer(pass);
    }
    this.#frame = null;
    this.#restore?.();
    super.dispose();
  }

  #open(
    name: string,
    kind: RenderPassKind
  ): void {
    const frame = this.#frame;
    if (frame === null) {
      return;
    }

    this.#pauseTimer(frame.stack.at(-1));
    const pass: OpenPass = {
      name,
      kind,
      start: this.#now(),
      duration: 0,
      childTime: 0,
      timer: null,
      gpuTimes: []
    };
    frame.passes.push(pass);
    frame.stack.push(pass);
    this.#startTimer(pass);
  }

  #close(): void {
    const pass = this.#frame?.stack.pop();
    if (pass === undefined) {
      return;
    }

    this.#pauseTimer(pass);
    pass.duration = this.#now() - pass.start;
    const parent = this.#frame?.stack.at(-1);
    if (parent !== undefined) {
      parent.childTime += pass.duration;
      this.#startTimer(parent);
    }
  }

  #startTimer(
    pass: OpenPass
  ): void {
    if (this.gpuTimed) {
      pass.timer = new THREE.GPUTimer(this.#source);
      pass.timer.begin();
    }
  }

  #pauseTimer(
    pass: OpenPass | undefined
  ): void {
    if (pass?.timer) {
      pass.gpuTimes.push(pass.timer.end().catch(() => null));
      pass.timer = null;
    }
  }

  async #settle(
    frame: OpenFrame
  ): Promise<void> {
    const gpuTimes = await Promise.all(
      frame.passes.map(async(pass) => {
        const segments = await Promise.all(pass.gpuTimes);

        return segments.reduce<number | null>(
          (sum, segment) => (sum === null || segment === null ? null : sum + segment.delta),
          0
        );
      })
    );
    if (!this.#pending.delete(frame)) {
      return;
    }

    this.#emit(
      frame,
      gpuTimes.every((time) => time !== null) ? gpuTimes : null
    );
  }

  #emit(
    frame: OpenFrame,
    gpuTimes: readonly number[] | null = null
  ): void {
    const missing = this.gpuTimed ? "missing" : "disabled";

    this.#onFrame({
      passes: frame.passes.map((pass, index) => {
        return {
          ...(pass.stats && {
            stats: {
              ...pass.stats,
              gpuStatus: gpuTimes === null ? missing : "measured"
            }
          }),
          name: pass.name,
          kind: pass.kind,
          start: pass.start,
          duration: pass.duration,
          selfTime: Math.max(0, pass.duration - pass.childTime),
          gpu: gpuTimes?.[index] ?? null
        };
      })
    });
  }
}
