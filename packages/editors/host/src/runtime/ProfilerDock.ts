// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import type {
  Profiler,
  ProfilerOptions
} from "@jolly-pixel/runtime";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { PassesPaneSource } from "./profilerPanes.ts";

// CONSTANTS
const kDockSelector = "jolly-dock[key=\"profiler\"]";
const kFrameSelector = "jolly-pane[key=\"frame\"]";
const kPassesSelector = "jolly-pane[key=\"passes\"]";
const kCaptureSelector = "jolly-pane[key=\"capture\"]";
const kGroupTag = "jolly-pane-group";

export type ProfilerDockState = "detached" | "blocked" | "hidden" | "shown";

export type MountedProfiler = Pick<Profiler, "recording">;

export interface ProfilerMount {
  mountProfiler(
    options: ProfilerOptions
  ): Promise<MountedProfiler>;
}

export interface ProfilerDockOptions {
  /**
   * Shows or hides the dock for `toggle()`, so the choice can be persisted.
   * @default sets `hidden`
   */
  show?: (visible: boolean) => void;
  /**
   * Fills a `jolly-pane[key="passes"]` of the group, refreshed on each flush.
   */
  passesPane?: PassesPaneSource;
}

export interface ProfilerDockAttachOptions {
  logger: Systems.Logger;
  /**
   * Where the page's `jolly-dock[key="profiler"]` is.
   * @default document
   */
  root?: ParentNode;
}

interface Attachment {
  dock: HTMLElement;
  group: HTMLElement;
  frame: HTMLElement;
  logger: Systems.Logger;
  unmount: AbortController;
  mounting: Promise<void> | null;
  profiler: MountedProfiler | null;
}

export class ProfilerDock extends Emitter<{ change: () => void; }> {
  #metrics: ProfilerMount;
  #show: (visible: boolean) => void;
  #passesPane: PassesPaneSource | null;
  #hidden = true;
  #blockedBy: string | null = null;
  #attachment: Attachment | null = null;

  constructor(
    metrics: ProfilerMount,
    options: ProfilerDockOptions = {}
  ) {
    super();
    this.#metrics = metrics;
    this.#show = options.show ?? ((visible) => {
      this.hidden = !visible;
    });
    this.#passesPane = options.passesPane ?? null;
  }

  get state(): ProfilerDockState {
    if (this.#attachment === null) {
      return "detached";
    }
    if (this.#blockedBy !== null) {
      return "blocked";
    }

    return this.#hidden ? "hidden" : "shown";
  }

  get hidden(): boolean {
    return this.#hidden;
  }

  set hidden(
    value: boolean
  ) {
    if (this.#hidden !== value) {
      this.#hidden = value;
      this.#sync();
    }
  }

  get recording(): boolean {
    return this.#attachment?.profiler?.recording ?? false;
  }

  get blockedBy(): string | null {
    return this.#blockedBy;
  }

  block(
    reason: string | null
  ): void {
    if (this.#blockedBy !== reason) {
      this.#blockedBy = reason;
      this.#sync();
    }
  }

  toggle(): void {
    const state = this.state;
    if (state === "hidden" || state === "shown") {
      this.#show(state === "hidden");
    }
  }

  attach(
    options: ProfilerDockAttachOptions
  ): () => void {
    const { logger, root = document } = options;
    const dock = root.querySelector<HTMLElement>(kDockSelector);
    const frame = dock?.querySelector<HTMLElement>(kFrameSelector) ?? null;
    const group = frame?.closest<HTMLElement>(kGroupTag) ?? null;
    if (dock === null || frame === null || group === null) {
      throw new Error(
        `The page has no ${kDockSelector} holding a ${kFrameSelector} in a ${kGroupTag}`
      );
    }

    this.#detach();
    const attachment: Attachment = {
      dock,
      group,
      frame,
      logger,
      unmount: new AbortController(),
      mounting: null,
      profiler: null
    };
    this.#attachment = attachment;
    this.#sync();

    return () => {
      if (this.#attachment === attachment) {
        this.#detach();
        this.emit("change");
      }
    };
  }

  #detach(): void {
    const attachment = this.#attachment;
    if (attachment !== null) {
      attachment.unmount.abort();
      attachment.dock.hidden = true;
      this.#attachment = null;
    }
  }

  #sync(): void {
    const attachment = this.#attachment;
    if (attachment !== null) {
      const shown = this.state === "shown";
      attachment.dock.hidden = !shown;
      if (shown) {
        attachment.mounting ??= this.#mount(attachment);
      }
    }
    this.emit("change");
  }

  async #mount(
    attachment: Attachment
  ): Promise<void> {
    const { group, frame, logger, unmount } = attachment;
    const failed = new AbortController();
    const signal = AbortSignal.any([unmount.signal, failed.signal]);
    try {
      const passesPane = this.#passesPane === null ?
        null :
        group.querySelector<HTMLElement>(kPassesSelector);
      const capturePane = group.querySelector<HTMLElement>(kCaptureSelector);
      const onCapture = passesPane === null && capturePane === null ?
        null :
        await this.#mountPanes(group, passesPane, capturePane, signal);
      attachment.profiler = await logger.step(
        "profiler",
        () => this.#metrics.mountProfiler({
          target: frame,
          actions: group,
          ...(onCapture === null ? {} : { onCapture }),
          onRecordingChange: () => this.emit("change"),
          signal
        })
      );
    }
    catch {
      failed.abort();
      attachment.mounting = null;
    }
  }

  async #mountPanes(
    group: HTMLElement,
    passesPane: HTMLElement | null,
    capturePane: HTMLElement | null,
    signal: AbortSignal
  ): Promise<ProfilerOptions["onCapture"] | null> {
    const panes = await import("./profilerPanes.ts");
    const source = this.#passesPane;
    if (source !== null && passesPane !== null) {
      panes.mountPassesPane(passesPane, group, { ...source, signal });
    }

    return capturePane === null ?
      null :
      panes.mountCapturePane(capturePane, group, signal);
  }
}
