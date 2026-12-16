// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  DrawStats,
  frameSettings
} from "./DrawStats.ts";

// CONSTANTS
const kPendingFrames = 8;
const kTimestampedUid = /:f\d+$/;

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
   * GPU milliseconds, `null` without timestamp queries.
   */
  readonly gpu: number | null;
}

export interface RenderPassFrame {
  readonly passes: readonly RenderPass[];
}

export interface TimestampSource {
  readonly tracksTimestamps: boolean;
  resolve(): Promise<void>;
  read(uid: string): number | null;
}

interface OpenPass {
  draws?: DrawStats;
  stats?: Record<string, string | number>;
  uid: string;
  name: string;
  kind: RenderPassKind;
  start: number;
  duration: number;
  childTime: number;
}

interface OpenFrame {
  timestamped: boolean;
  passes: OpenPass[];
  stack: OpenPass[];
}

export class PassInspector extends THREE.InspectorBase {
  #timestamps: TimestampSource;
  #onFrame: (frame: RenderPassFrame) => void;
  #now: () => number;
  #frame: OpenFrame | null = null;
  #pending: OpenFrame[] = [];
  #resolving = false;
  #source?: THREE.WebGPURenderer;
  #restore?: () => void;

  constructor(
    timestamps: TimestampSource,
    onFrame: (frame: RenderPassFrame) => void,
    now: () => number = () => performance.now(),
    source?: THREE.WebGPURenderer
  ) {
    super();
    this.#timestamps = timestamps;
    this.#onFrame = onFrame;
    this.#now = now;

    if (source?.info) {
      this.#source = source;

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
    this.#frame = { timestamped: false, passes: [], stack: [] };
  }

  override finish(): void {
    super.finish();
    const frame = this.#frame;
    this.#frame = null;
    if (frame === null || frame.passes.length === 0) {
      return;
    }

    if (this.#source) {
      const first = frame.passes[0];
      const settings = frameSettings(this.#source);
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

    if (!this.#timestamps.tracksTimestamps || !frame.timestamped) {
      this.#emit(frame, false);

      return;
    }

    this.#pending.push(frame);
    if (this.#pending.length > kPendingFrames) {
      for (const stale of this.#pending.splice(0, this.#pending.length - kPendingFrames)) {
        this.#emit(stale, false);
      }
    }
    void this.#resolve();
  }

  override beginRender(
    uid: string,
    scene: THREE.Scene,
    camera: THREE.Camera,
    target?: THREE.RenderTarget | null
  ): void {
    const name = scene.name || scene.type;
    this.#open(uid, camera.name === "" ? name : `${name} (${camera.name})`, "render");

    const pass = this.#frame?.stack.at(-1);
    if (pass && this.#source) {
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
    uid: string,
    computeNode: THREE.ComputeNode
  ): void {
    this.#open(uid, computeNode.name || "Compute", "compute");
  }

  override finishCompute(): void {
    this.#close();
  }

  override dispose(): void {
    this.#pending = [];
    this.#frame = null;
    this.#restore?.();
    super.dispose();
  }

  #open(
    uid: string,
    name: string,
    kind: RenderPassKind
  ): void {
    const frame = this.#frame;
    if (frame === null) {
      return;
    }

    frame.timestamped ||= kTimestampedUid.test(uid);
    const pass: OpenPass = {
      uid,
      name,
      kind,
      start: this.#now(),
      duration: 0,
      childTime: 0
    };
    frame.passes.push(pass);
    frame.stack.push(pass);
  }

  #close(): void {
    const pass = this.#frame?.stack.pop();
    if (pass === undefined) {
      return;
    }

    pass.duration = this.#now() - pass.start;
    const parent = this.#frame?.stack.at(-1);
    if (parent !== undefined) {
      parent.childTime += pass.duration;
    }
  }

  async #resolve(): Promise<void> {
    if (this.#resolving) {
      return;
    }

    this.#resolving = true;
    try {
      await this.#timestamps.resolve();
      const pending = this.#pending;
      this.#pending = [];
      for (const frame of pending) {
        if (frame.passes.every((pass) => this.#timestamps.read(pass.uid) !== null)) {
          this.#emit(frame, true);
        }
        else {
          this.#pending.push(frame);
        }
      }
    }
    catch {
      for (const frame of this.#pending.splice(0)) {
        this.#emit(frame, false);
      }
    }
    finally {
      this.#resolving = false;
    }
  }

  #emit(
    frame: OpenFrame,
    timed: boolean
  ): void {
    const missing = this.#timestamps.tracksTimestamps ? "missing" : "disabled";

    this.#onFrame({
      passes: frame.passes.map((pass) => {
        return {
          ...(pass.stats && {
            stats: {
              ...pass.stats,
              gpuStatus: timed ? "measured" : missing
            }
          }),
          name: pass.name,
          kind: pass.kind,
          start: pass.start,
          duration: pass.duration,
          selfTime: Math.max(0, pass.duration - pass.childTime),
          gpu: timed ? this.#timestamps.read(pass.uid) : null
        };
      })
    });
  }
}
