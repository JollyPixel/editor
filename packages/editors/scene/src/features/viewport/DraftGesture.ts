// Import Third-party Dependencies
import type {
  SceneChange,
  SceneDocument
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { ViewportFlyControls } from "./ViewportFlyControls.ts";
import type { DraftChannel } from "../../state/DraftTrack.ts";

export interface DraftGestureOptions<TEdit> {
  flyControls: Pick<ViewportFlyControls, "enabled">;
  document: Pick<SceneDocument, "on" | "off">;
  channel: DraftChannel<TEdit>;
  onInterrupt: () => void;
}

export class DraftGesture<TEdit> {
  #options: DraftGestureOptions<TEdit>;
  #id: string | null = null;
  #value: TEdit | null = null;

  #onDocumentChange = (
    change: SceneChange
  ): void => {
    if (
      this.#id !== null &&
      change.origin !== "local" &&
      this.#options.channel.settles(change, this.#id)
    ) {
      this.#options.onInterrupt();
    }
  };

  #onReset = (): void => {
    if (this.#id !== null) {
      this.#options.onInterrupt();
    }
  };

  constructor(
    options: DraftGestureOptions<TEdit>
  ) {
    this.#options = options;
    options.document.on("change", this.#onDocumentChange);
    options.document.on("reset", this.#onReset);
  }

  get active(): boolean {
    return this.#id !== null;
  }

  begin(
    id: string
  ): void {
    this.#id = id;
    this.#value = null;
    this.#options.flyControls.enabled = false;
  }

  edit(
    value: TEdit
  ): void {
    if (this.#id !== null) {
      this.#value = value;
      this.#options.channel.edit(this.#id, value);
    }
  }

  end(): void {
    const value = this.#value;
    const id = this.#release();
    if (id === null) {
      return;
    }

    if (value === null) {
      this.#options.channel.discard(id);
    }
    else {
      this.#options.channel.commit(id, value);
    }
  }

  cancel(): void {
    const id = this.#release();
    if (id !== null) {
      this.#options.channel.discard(id);
    }
  }

  dispose(): void {
    this.#options.document.off("change", this.#onDocumentChange);
    this.#options.document.off("reset", this.#onReset);
  }

  #release(): string | null {
    const id = this.#id;
    this.#id = null;
    this.#value = null;
    if (id !== null) {
      this.#options.flyControls.enabled = true;
    }

    return id;
  }
}
