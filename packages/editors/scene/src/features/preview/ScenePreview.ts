// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { SCENE_PREFERENCES } from "../../preferences.ts";

export type ScenePreviewEvents = {
  change: () => void;
  restart: (actorIds: readonly string[] | null) => void;
};

export class ScenePreview extends Emitter<ScenePreviewEvents> {
  #preferences: Pick<Preferences, "values" | "update" | "watch">;
  #running: boolean;
  #paused = false;
  #held = new Set<string>();
  #unwatch: () => void;

  constructor(
    preferences: Pick<Preferences, "values" | "update" | "watch">
  ) {
    super();
    this.#preferences = preferences;
    this.#running = preferences.values(SCENE_PREFERENCES).preview;
    this.#unwatch = preferences.watch(SCENE_PREFERENCES, ({ preview }) => {
      if (preview !== this.#running) {
        this.#running = preview;
        this.#paused = false;
        this.emit("restart", null);
        this.emit("change");
      }
    });
  }

  get running(): boolean {
    return this.#running;
  }

  get paused(): boolean {
    return this.#paused;
  }

  get playing(): boolean {
    return this.#running && !this.#paused;
  }

  previews(
    actorId: string
  ): boolean {
    return this.#running && !this.#held.has(actorId);
  }

  play(): void {
    if (!this.#running) {
      this.#preferences.update(SCENE_PREFERENCES, {
        preview: true
      });
    }
    else if (this.#paused) {
      this.#paused = false;
      this.emit("change");
    }
  }

  pause(): void {
    if (this.playing) {
      this.#paused = true;
      this.emit("change");
    }
  }

  stop(): void {
    if (this.#running) {
      this.#preferences.update(SCENE_PREFERENCES, {
        preview: false
      });
    }
  }

  hold(
    actorIds: Iterable<string>
  ): void {
    const held = new Set(actorIds);
    const changed = [
      ...[...held].filter((id) => !this.#held.has(id)),
      ...[...this.#held].filter((id) => !held.has(id))
    ];
    this.#held = held;
    if (this.#running && changed.length > 0) {
      this.emit("restart", changed);
    }
  }

  dispose(): void {
    this.#unwatch();
  }
}
