// Import Third-party Dependencies
import type {
  SceneChange,
  SceneCommand
} from "@jolly-pixel/asset.scene/client";

export interface DraftTrackOptions<TEdit> {
  merge(
    pending: TEdit | undefined,
    edit: TEdit
  ): TEdit;
  preview(
    id: string,
    edit: TEdit | null
  ): void;
  write(
    id: string,
    edit: TEdit
  ): boolean;
  settled(
    command: SceneCommand
  ): string | null;
  changed(): void;
}

export type DraftChannel<TEdit> = Pick<
  DraftTrack<TEdit>,
  "edit" | "commit" | "discard" | "settles"
>;

export class DraftTrack<TEdit> {
  #options: DraftTrackOptions<TEdit>;
  #pending = new Map<string, TEdit>();

  constructor(
    options: DraftTrackOptions<TEdit>
  ) {
    this.#options = options;
  }

  pending(
    id: string
  ): TEdit | undefined {
    return this.#pending.get(id);
  }

  edit(
    id: string,
    edit: TEdit
  ): void {
    const merged = this.#options.merge(this.#pending.get(id), edit);
    this.#pending.set(id, merged);
    this.#options.preview(id, merged);
    this.#options.changed();
  }

  commit(
    id: string,
    edit: TEdit
  ): void {
    this.#pending.delete(id);
    if (!this.#options.write(id, edit)) {
      this.#options.preview(id, null);
    }
    this.#options.changed();
  }

  discard(
    id: string
  ): void {
    if (this.#pending.delete(id)) {
      this.#options.preview(id, null);
      this.#options.changed();
    }
  }

  settles(
    change: SceneChange,
    id: string
  ): boolean {
    return this.#options.settled(change.command) === id;
  }

  settle(
    change: SceneChange
  ): void {
    const id = this.#options.settled(change.command);
    if (id !== null) {
      this.#pending.delete(id);
    }
  }

  clear(): void {
    this.#pending.clear();
  }
}
