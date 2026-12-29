// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import {
  FrameRate,
  Runtime,
  type RuntimeCanvasTarget,
  type RuntimeOptions
} from "@jolly-pixel/backend.three";
import type { Preferences } from "@jolly-pixel/preferences";
import { inputLayers } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { captureFrames } from "./captureFrames.ts";
import { snapshotEditor } from "./snapshotEditor.ts";
import { suspendOnHover } from "./suspendOnHover.ts";
import { RuntimeWidgets } from "./RuntimeWidgets.ts";
import { EnergySaving } from "./EnergySaving.ts";
import { ProfilerDock } from "./ProfilerDock.ts";
import {
  HOST_PARAMS,
  type HostParams
} from "../launch/HostParams.ts";
import type {
  ProfileCaptureRequest,
  SnapshotRequest
} from "../shell/protocol.ts";
import type { RuntimeOptions as ProjectRuntimeOptions } from "../shell/ShellProject.ts";
import { shellWindow } from "../shell/shellWindow.ts";

export interface EditorRuntimeCreateOptions extends RuntimeOptions {
  params?: HostParams;
  /**
   * Whether a shell such as the studio holds the page, in a tab or in its
   * own window.
   * @default true when the page has a shell
   */
  inShell?: boolean;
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
      focusCanvas = "viewport",
      ...runtimeOptions
    } = options;
    const render = params.render ?? (inShell ? "on-demand" : "continuous");
    const runtime = await Runtime.create(
      canvas,
      {
        suspendWhenHidden: true,
        ...runtimeOptions,
        focusCanvas,
        frameRate: params.frameRate ?? frameRate,
        renderer: params.gpuTime ?
          {
            ...renderer,
            gpuTime: true
          } :
          renderer,
        bootCapture: params.bootCapture,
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
  readonly profiler: ProfilerDock;

  get samples(): number | undefined {
    return this.params.samples;
  }

  constructor(
    runtime: Runtime,
    params: HostParams = HOST_PARAMS.read()
  ) {
    this.runtime = runtime;
    this.params = params;
    this.profiler = new ProfilerDock(runtime.metrics, {
      show: (visible) => this.widgets.show("profiler", visible),
      passesPane: {
        passes: runtime.passes,
        flushes: runtime.stats
      }
    });
    this.widgets = new RuntimeWidgets({
      get viewHelper() {
        return runtime.viewHelper;
      },
      metrics: runtime.metrics,
      profiler: this.profiler
    });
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

  follow(
    preferences: Preferences
  ): void {
    this.widgets.follow(preferences);
    this.energySaving.follow(preferences);
  }

  applyOptions(
    options: ProjectRuntimeOptions
  ): void {
    const { world } = this.runtime;
    world.context.runtimeOptions = options;
    world.invalidate();
  }

  capture(
    request: ProfileCaptureRequest
  ): Promise<unknown> {
    return captureFrames(this.runtime, request);
  }

  snapshot(
    request: SnapshotRequest
  ): Promise<Uint8Array<ArrayBuffer>> {
    return snapshotEditor(this.runtime, request);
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
