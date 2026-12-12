// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import type {
  Profiler,
  ProfilerOptions
} from "@jolly-pixel/runtime";
import { Emitter } from "@openally/emitt";

// CONSTANTS
const kDockSelector = "jolly-dock[key=\"profiler\"]";
const kFrameSelector = "jolly-pane[key=\"frame\"]";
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
    try {
      attachment.profiler = await logger.step(
        "profiler",
        () => this.#metrics.mountProfiler({
          target: frame,
          actions: group,
          onRecordingChange: () => this.emit("change"),
          signal: unmount.signal
        })
      );
    }
    catch {
      attachment.mounting = null;
    }
  }
}
