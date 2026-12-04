// Import Third-party Dependencies
import type { OrbitFlyCamera } from "@jolly-pixel/backend.three";
import type {
  ComponentChange,
  SceneChange,
  SceneDocument,
  SceneTransformPatch
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { SceneDraft } from "../../state/SceneDraft.ts";

export type TransformDraft = Pick<
  SceneDraft,
  "editTransform" | "commitTransform" | "discardTransform"
>;

export type ComponentDraft = Pick<
  SceneDraft,
  "editComponent" | "commitComponent" | "discardComponent"
>;

export interface DraftChannel<TEdit> {
  edit(id: string, value: TEdit): void;
  commit(id: string, value: TEdit): void;
  discard(id: string): void;
  touches(change: SceneChange, id: string): boolean;
}

export interface DraftGestureOptions<TEdit> {
  camera: Pick<OrbitFlyCamera, "enabled">;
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
      this.#options.channel.touches(change, this.#id)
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
    this.#options.camera.enabled = false;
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
      this.#options.camera.enabled = true;
    }

    return id;
  }
}

export function transformDrafts(
  draft: TransformDraft
): DraftChannel<SceneTransformPatch> {
  return {
    edit: (id, patch) => draft.editTransform(id, patch),
    commit: (id, patch) => draft.commitTransform(id, patch),
    discard: (id) => draft.discardTransform(id),
    touches: (change, id) => {
      const { command } = change;
      switch (command.action) {
        case "actor-transformed":
        case "actor-moved":
        case "actor-removed":
          return command.id === id;
        default:
          return false;
      }
    }
  };
}

export function componentDrafts(
  draft: ComponentDraft
): DraftChannel<ComponentChange> {
  return {
    edit: (id, change) => draft.editComponent(id, change),
    commit: (id, change) => draft.commitComponent(id, change),
    discard: (id) => draft.discardComponent(id),
    touches: (change, id) => {
      const { command } = change;
      switch (command.action) {
        case "component-changed":
        case "component-removed":
          return command.id === id;
        default:
          return false;
      }
    }
  };
}
