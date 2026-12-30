// Import Third-party Dependencies
import {
  CaptureRecorder,
  StatsRecorder,
  type MetricSource
} from "@jolly-pixel/profiler";
import {
  FrameCadence,
  FrameRateGovernor,
  GameLoop,
  type FrameSchedulerOptions,
  type GameLoopOptions
} from "@jolly-pixel/loop";

// Import Internal Dependencies
import {
  startRuntime,
  type RuntimeCoreLoadOptions
} from "./startup/startRuntime.ts";
import type {
  RuntimeBackend,
  RuntimeWorld
} from "./contract/RuntimeBackend.ts";
import {
  SilentLogger,
  type RuntimeLogger
} from "./contract/RuntimeLogger.ts";
import { FrameRate } from "./loop/FrameRate.ts";
import { RuntimeMetrics } from "./metrics/RuntimeMetrics.ts";
import { EventLoopMetrics } from "./metrics/breakdown/EventLoopMetrics.ts";
import { recordTimingSpans } from "./metrics/breakdown/recordTimingSpans.ts";
import { attachRuntimeSession } from "./session/attachRuntimeSession.ts";
import {
  RuntimeSessionSettings,
  type RuntimeSessionOptions
} from "./session/RuntimeSessionSettings.ts";
import {
  OverlayLayer,
  type OverlayLayerOptions
} from "./overlay/OverlayLayer.ts";

// CONSTANTS
const kRenderOnDemandIdleDelay = 2000;

export type RuntimeLoopOptions = Omit<FrameSchedulerOptions, "maxFps"> &
  Pick<GameLoopOptions, "idleDelay">;

export interface RuntimeCoreOptions extends RuntimeSessionOptions {
  overlay?: OverlayLayerOptions;
  loop?: RuntimeLoopOptions;
  /**
   * @default FrameRate.adaptive()
   */
  frameRate?: FrameRate;
  /**
   * @default a logger that records nothing
   */
  logger?: RuntimeLogger;
  /**
   * Starts `runtime.captures` counting from page load.
   * @default false
   */
  bootCapture?: boolean;
}

export class RuntimeCore<
  TWorld extends RuntimeWorld = RuntimeWorld,
  TScene = unknown,
  TMetrics extends MetricSource = MetricSource
> {
  readonly world: TWorld;
  readonly loop: GameLoop;
  readonly governor: FrameRateGovernor | null;
  readonly cadence: FrameCadence;

  readonly canvas: HTMLCanvasElement;
  readonly overlay: OverlayLayer;
  readonly stats = new StatsRecorder();
  readonly captures = new CaptureRecorder(this.stats);
  readonly metrics: RuntimeMetrics<TMetrics>;

  #backend: RuntimeBackend<TWorld, TScene, TMetrics>;
  #eventLoop: EventLoopMetrics;
  #releaseTimingSpans: () => void;
  #sessionSettings: RuntimeSessionSettings;
  #logger: RuntimeLogger;
  #session: AbortController | null = null;
  #observing = false;

  constructor(
    canvas: HTMLCanvasElement,
    backend: RuntimeBackend<TWorld, TScene, TMetrics>,
    options: RuntimeCoreOptions = {}
  ) {
    this.canvas = canvas;
    this.world = backend.world;
    Reflect.set(globalThis, "game", this.world);
    this.#backend = backend;
    this.#logger = options.logger ?? new SilentLogger();
    this.#sessionSettings = new RuntimeSessionSettings(options);
    this.overlay = new OverlayLayer(canvas, options.overlay);
    const { frameRate = FrameRate.adaptive() } = options;

    this.loop = new GameLoop({
      source: backend.frameSource,
      idleDelay: kRenderOnDemandIdleDelay,
      ...options.loop,
      maxFps: frameRate.maxFps,
      keepAlive: this.renderOnDemand ?
        () => this.world.animating || this.world.input.wasActive :
        undefined
    });
    this.world.loop = this.loop;
    this.governor = frameRate.mode === "adaptive" ?
      new FrameRateGovernor(this.loop.scheduler) :
      null;
    this.cadence = new FrameCadence(this.loop.scheduler);
    this.loop.on("start", () => this.stats.skipGap());
    this.loop.on("wake", () => this.stats.skipGap());
    this.world.on("invalidate", () => this.loop.invalidate());

    this.metrics = new RuntimeMetrics(backend.metrics, {
      recorder: this.stats,
      captures: this.captures,
      overlay: this.overlay,
      loop: this.loop,
      cadence: this.cadence,
      keyboard: this.world.input.keyboard
    });
    this.#eventLoop = new EventLoopMetrics(this);
    this.#releaseTimingSpans = recordTimingSpans(this.captures);
    if (options.bootCapture) {
      this.captures.start({ origin: 0 });
    }
  }

  get running() {
    return this.#session !== null;
  }

  get renderOnDemand(): boolean {
    return this.#sessionSettings.renderOnDemand;
  }

  async load(
    options: RuntimeCoreLoadOptions<TScene> = {}
  ): Promise<void> {
    await startRuntime(
      this,
      this.#backend,
      this.#logger,
      options
    );
    this.#observing = true;
  }

  nextFrame(): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.world.once(
      "afterUpdate",
      () => resolve()
    );
    this.world.invalidate();

    return promise;
  }

  async frames(
    count: number
  ): Promise<void> {
    for (let index = 0; index < count; index++) {
      await this.nextFrame();
    }
  }

  async compiledFrame(): Promise<void> {
    await this.frames(2);
    while (this.#backend.pendingCompiles > 0) {
      await this.#backend.compiled();
      await this.nextFrame();
    }
  }

  start() {
    if (this.#session !== null) {
      return;
    }

    this.#session = new AbortController();
    attachRuntimeSession(
      this,
      this.#sessionSettings,
      this.#session.signal
    );
    this.#backend.start();
    this.loop.start({
      frame: (schedule) => {
        if (this.#observing) {
          this.governor?.observe(schedule);
        }
        this.stats.begin();
        const exit = this.world.tick(schedule);
        const cpuTime = this.stats.end();
        if (this.#observing) {
          this.cadence.observe(
            schedule,
            Math.max(cpuTime, this.#backend.gpuTime ?? 0)
          );
        }
        if (exit) {
          this.stop();
        }
      }
    });
  }

  stop() {
    const session = this.#session;
    if (session === null) {
      return;
    }

    this.#session = null;
    this.#backend.stop();
    this.loop.stop();
    session.abort();
  }

  dispose() {
    this.stop();
    this.metrics.dispose();
    this.#eventLoop.dispose();
    this.#releaseTimingSpans();
    this.captures.dispose();
    this.overlay.dispose();
    this.#backend.dispose();
    if (Reflect.get(globalThis, "game") === this.world) {
      Reflect.deleteProperty(globalThis, "game");
    }
  }
}
