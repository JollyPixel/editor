// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import {
  type ThreeRendererOptions,
  FrameRate,
  Runtime,
  type RuntimeCanvasTarget,
  type RuntimeOptions
} from "@jolly-pixel/backend.three";
import { inputLayers } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { suspendOnHover } from "./suspendOnHover.ts";
import { RuntimeWidgets } from "./RuntimeWidgets.ts";
import { EnergySaving } from "./EnergySaving.ts";
import {
  HOST_PARAMS,
  type HostParams
} from "../launch/HostParams.ts";
import { shellWindow } from "../shell/shellWindow.ts";

// CONSTANTS
const kPerformancePaneKey = "performance";

export interface EditorRuntimeCreateOptions extends RuntimeOptions {
  params?: HostParams;
  /**
   * Whether a shell such as the studio holds the page, in a tab or in its
   * own window.
   * @default true when the page has a shell
   */
  inShell?: boolean;
}

export interface PerformancePaneOptions {
  /**
   * The `jolly-dock-layout` the pane floats in and can dock into.
   */
  target?: HTMLElement;
  storageKey: string;
  logger: Systems.Logger;
}

export class EditorRuntime {
  static async create(
    canvas: RuntimeCanvasTarget,
    options: EditorRuntimeCreateOptions = {}
  ): Promise<EditorRuntime> {
    const {
      params = HOST_PARAMS.read(),
      renderOnDemand = true,
      inShell = shellWindow() !== null,
      renderer = {},
      frameRate = FrameRate.display(),
      ...runtimeOptions
    } = options;
    const render = params.render ?? (inShell ? "on-demand" : "continuous");
    const runtime = await Runtime.create(
      canvas,
      {
        suspendWhenHidden: true,
        ...runtimeOptions,
        frameRate: params.frameRate ?? frameRate,
        renderer: params.gpuTime ? trackTimestamps(renderer) : renderer,
        renderOnDemand: renderOnDemand && render === "on-demand"
      }
    );
    runtime.world.input.keyboard.addGuard(
      inputLayers
    );

    return new EditorRuntime(runtime, params);
  }

  readonly runtime: Runtime;
  readonly params: HostParams;
  readonly widgets: RuntimeWidgets;
  readonly energySaving: EnergySaving;

  get samples(): number | undefined {
    return this.params.samples;
  }

  constructor(
    runtime: Runtime,
    params: HostParams = HOST_PARAMS.read()
  ) {
    this.runtime = runtime;
    this.params = params;
    this.widgets = new RuntimeWidgets(runtime);
    this.energySaving = new EnergySaving(runtime.loop.scheduler);
  }

  async load(
    scene: Systems.Scene
  ): Promise<void> {
    if (this.runtime.running) {
      await this.runtime.world.sceneManager.loadScene(scene).done;
      await this.runtime.nextFrame();

      return;
    }

    await this.runtime.load({
      scene,
      skipLoadingScreen: true
    });
  }

  mountPerformancePane(
    options: PerformancePaneOptions
  ): () => void {
    const { target, storageKey, logger } = options;
    const unmount = new AbortController();

    logger.step(
      "metrics",
      () => this.runtime.metrics.mountPanel({
        target,
        floating: true,
        key: kPerformancePaneKey,
        title: "Performance",
        storageKey,
        hidden: this.widgets.startsHidden("metrics"),
        signal: unmount.signal
      })
    ).catch(() => undefined);

    return () => unmount.abort();
  }

  dispose(): void {
    this.energySaving.dispose();
    this.runtime.dispose();
  }

  suspendKeyboardOnHover(
    target: EventTarget,
    event: string
  ): () => void {
    return suspendOnHover(
      this.runtime.world.input.keyboard,
      target,
      event
    );
  }
}

function trackTimestamps(
  options: ThreeRendererOptions
): ThreeRendererOptions {
  return {
    ...options,
    webgpu: {
      ...options.webgpu,
      trackTimestamp: true
    }
  };
}
