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

export type ProfilerDockState = "detached" | "blocked" | "hidden" | "shown";

export interface ProfilerMount {
  mountProfiler(
    options: ProfilerOptions
  ): Promise<Profiler>;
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
  frame: HTMLElement;
  logger: Systems.Logger;
  unmount: AbortController;
  mounting: Promise<void> | null;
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
    if (dock === null || frame === null) {
      throw new Error(`The page has no ${kDockSelector} holding a ${kFrameSelector}`);
    }

    this.#detach();
    const attachment: Attachment = {
      dock,
      frame,
      logger,
      unmount: new AbortController(),
      mounting: null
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
    const { frame, logger, unmount } = attachment;
    try {
      await logger.step(
        "profiler",
        () => this.#metrics.mountProfiler({
          target: frame,
          signal: unmount.signal
        })
      );
    }
    catch {
      attachment.mounting = null;
    }
  }
}
