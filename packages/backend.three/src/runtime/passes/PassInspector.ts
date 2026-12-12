// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// CONSTANTS
const kPendingFrames = 8;
const kTimestampedUid = /:f\d+$/;

export type RenderPassKind = "render" | "compute";

export interface RenderPass {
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

  constructor(
    timestamps: TimestampSource,
    onFrame: (frame: RenderPassFrame) => void,
    now: () => number = () => performance.now()
  ) {
    super();
    this.#timestamps = timestamps;
    this.#onFrame = onFrame;
    this.#now = now;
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
    camera: THREE.Camera
  ): void {
    const name = scene.name || scene.type;
    this.#open(uid, camera.name === "" ? name : `${name} (${camera.name})`, "render");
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
    finally {
      this.#resolving = false;
    }
  }

  #emit(
    frame: OpenFrame,
    timed: boolean
  ): void {
    this.#onFrame({
      passes: frame.passes.map((pass) => {
        return {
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
