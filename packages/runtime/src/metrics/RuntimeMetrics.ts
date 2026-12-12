// Import Third-party Dependencies
import type {
  CaptureRecorder,
  MetricSource
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type { RuntimeKeyboard } from "../contract/RuntimeBackend.ts";
import type {
  Profiler,
  ProfilerOptions
} from "./Profiler.ts";
import type {
  ProfilerDrawer,
  ProfilerDrawerOptions
} from "./ProfilerDrawer.ts";
import type {
  PerformanceStatsHost,
  PerformanceStatsHud,
  PerformanceStatsOption,
  PerformanceStatsPlacement
} from "./PerformanceStatsHud.ts";

export interface RuntimeMetricsHost extends PerformanceStatsHost {
  readonly keyboard: RuntimeKeyboard;
  readonly captures: CaptureRecorder;
}

export class RuntimeMetrics<
  TMetrics extends MetricSource = MetricSource
> {
  readonly renderer: TMetrics;

  #host: RuntimeMetricsHost;
  #hud: PerformanceStatsHud | null = null;
  #profiler: Profiler | null = null;

  constructor(
    renderer: TMetrics,
    host: RuntimeMetricsHost
  ) {
    this.renderer = renderer;
    this.#host = host;
    host.recorder.addSource(renderer);
  }

  get hud(): PerformanceStatsHud | null {
    return this.#hud;
  }

  get profiler(): Profiler | null {
    return this.#profiler;
  }

  async mount(
    option: PerformanceStatsOption = true
  ): Promise<void> {
    const {
      mount = true,
      profiler = false,
      ...placement
    } = option === true ? {} : option;

    await Promise.all([
      mount ? this.mountHud(placement) : null,
      profiler ? this.mountProfilerDrawer(profiler === true ? {} : profiler) : null
    ]);
  }

  async mountHud(
    placement: PerformanceStatsPlacement = {}
  ): Promise<PerformanceStatsHud> {
    const { PerformanceStatsHud } = await import("./PerformanceStatsHud.ts");

    const hud = new PerformanceStatsHud(this.#host, placement);
    this.#hud?.dispose();
    this.#hud = hud;

    return hud;
  }

  async mountProfiler(
    options: ProfilerOptions
  ): Promise<Profiler> {
    const { Profiler } = await import("./Profiler.ts");

    return this.#adopt(
      new Profiler(this.#host.recorder, this.#host.captures, options),
      options.signal
    );
  }

  async mountProfilerDrawer(
    options: ProfilerDrawerOptions = {}
  ): Promise<ProfilerDrawer> {
    const { ProfilerDrawer } = await import("./ProfilerDrawer.ts");

    return this.#adopt(
      new ProfilerDrawer(this.#host.recorder, this.#host.captures, this.#host.keyboard, options),
      options.signal
    );
  }

  dispose(): void {
    this.#hud?.dispose();
    this.#hud = null;
    this.#profiler?.dispose();
    this.#profiler = null;
  }

  #adopt<TProfiler extends Profiler>(
    profiler: TProfiler,
    signal: AbortSignal | undefined
  ): TProfiler {
    if (signal?.aborted) {
      profiler.dispose();

      return profiler;
    }

    this.#profiler?.dispose();
    this.#profiler = profiler;
    signal?.addEventListener(
      "abort",
      () => this.#unmount(profiler),
      { once: true }
    );

    return profiler;
  }

  #unmount(
    profiler: Profiler
  ): void {
    profiler.dispose();
    if (this.#profiler === profiler) {
      this.#profiler = null;
    }
  }
}
