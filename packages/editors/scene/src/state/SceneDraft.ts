// Import Third-party Dependencies
import {
  ComponentChange,
  sceneCommandTarget,
  type SceneActorView,
  type SceneCommandAction,
  type SceneDocument,
  type SceneTransformJSON,
  type SceneTransformPatch
} from "@jolly-pixel/asset.scene/client";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { ComponentEntry } from "../components/ComponentInspection.ts";
import type { ActorWrites } from "../editing/ActorWrites.ts";
import type { SceneBinding } from "../scene/SceneBinding.ts";
import { DraftTrack } from "./DraftTrack.ts";

// CONSTANTS
const kTransformSettlers: ReadonlySet<SceneCommandAction> = new Set([
  "actor-transformed",
  "node-moved",
  "node-removed",
  "actor-overridden"
]);
const kComponentSettlers: ReadonlySet<SceneCommandAction> = new Set([
  "component-changed",
  "component-removed",
  "component-overridden"
]);

export type SceneDraftView = Pick<
  SceneBinding,
  "previewTransform" | "previewComponent"
>;

export interface SceneDraftOptions {
  document: SceneDocument;
  view: SceneDraftView;
  writes: Pick<ActorWrites, "transform" | "changeComponent">;
}

export type SceneDraftEvents = {
  change: () => void;
};

export class SceneDraft extends Emitter<SceneDraftEvents> {
  readonly transforms: DraftTrack<SceneTransformPatch>;
  readonly components: DraftTrack<ComponentChange>;

  #unsubscribe: (() => void)[];

  constructor(
    options: SceneDraftOptions
  ) {
    super();
    const { document, view, writes } = options;
    const changed = (): void => {
      this.emit("change");
    };
    this.transforms = new DraftTrack({
      merge: (pending, patch) => {
        return {
          ...pending,
          ...patch
        };
      },
      preview: (id, patch) => view.previewTransform(id, patch ?? {}),
      write: (id, patch) => writes.transform(id, patch),
      settled: (command) => (kTransformSettlers.has(command.action) ?
        sceneCommandTarget(document.tree, command)?.nodeId ?? null :
        null),
      changed
    });
    this.components = new DraftTrack({
      merge: (_pending, change) => change,
      preview: (id, change) => view.previewComponent(id, change ?? ComponentChange.NONE),
      write: (id, change) => writes.changeComponent(id, change),
      settled: (command) => (kComponentSettlers.has(command.action) ?
        sceneCommandTarget(document.tree, command)?.componentId ?? null :
        null),
      changed
    });
    this.#unsubscribe = [
      document.subscribe("change", (change) => {
        this.transforms.settle(change);
        this.components.settle(change);
      }),
      document.subscribe("reset", () => {
        this.transforms.clear();
        this.components.clear();
      })
    ];
  }

  transform(
    actor: SceneActorView
  ): SceneTransformJSON {
    return {
      ...actor.transform,
      ...this.transforms.pending(actor.id)
    };
  }

  component(
    entry: ComponentEntry
  ): ComponentEntry {
    const change = this.components.pending(entry.id);

    return change === undefined ? entry : {
      ...entry,
      data: change.applyTo(entry.data)
    };
  }

  dispose(): void {
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
  }
}
