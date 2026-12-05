// Import Third-party Dependencies
import {
  SCENE_KIND,
  TemplateReference,
  type AssetReferenceJSON,
  type SceneDocument,
  type SceneTemplateReferenceJSON,
  type SceneTemplateView,
  type SceneTreeReader
} from "@jolly-pixel/asset.scene/client";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { PrefabScenes } from "./PrefabScenes.ts";

export type TemplateStatus = "found" | "missing" | "loading";

export interface TemplateEntry {
  readonly key: string;
  readonly reference: SceneTemplateReferenceJSON;
  readonly name: string;
  readonly exported: boolean;
}

export interface TemplateLibrary {
  readonly scene: AssetReferenceJSON;
  readonly loaded: boolean;
  readonly pinned: boolean;
  readonly templates: readonly TemplateEntry[];
}

export type TemplateLibrariesEvents = {
  change: () => void;
};

export interface TemplateLibrariesOptions {
  document: Pick<SceneDocument, "tree" | "subscribe">;
  prefabs: Pick<PrefabScenes, "prefab" | "loaded" | "pin" | "subscribe">;
}

export class TemplateLibraries extends Emitter<TemplateLibrariesEvents> {
  #document: Pick<SceneDocument, "tree" | "subscribe">;
  #prefabs: Pick<PrefabScenes, "prefab" | "loaded" | "pin" | "subscribe">;
  #pinned = new Set<string>();
  #unsubscribe: (() => void)[];

  constructor(
    options: TemplateLibrariesOptions
  ) {
    super();
    this.#document = options.document;
    this.#prefabs = options.prefabs;
    const changed = (): void => {
      this.emit("change");
    };
    this.#unsubscribe = [
      options.document.subscribe("change", changed),
      options.document.subscribe("reset", changed),
      options.prefabs.subscribe("change", changed)
    ];
  }

  local(): TemplateEntry[] {
    return Array.from(
      this.#document.tree.templates(),
      (template) => templateEntry(new TemplateReference(template.id), template)
    );
  }

  libraries(): TemplateLibrary[] {
    return [...this.#librarySceneIds()].map((sceneId) => {
      const tree = this.#prefabs.prefab(sceneId)?.document.tree;
      const scene = {
        id: sceneId,
        kind: SCENE_KIND
      };

      return {
        scene,
        loaded: this.#prefabs.loaded(sceneId),
        pinned: this.#pinned.has(sceneId),
        templates: tree === undefined ? [] : sharedTemplates(tree, sceneId)
      };
    });
  }

  find(
    reference: SceneTemplateReferenceJSON
  ): TemplateEntry | null {
    const template = this.#tree(reference)?.template(reference.id);

    return template === undefined ?
      null :
      templateEntry(TemplateReference.from(reference), template);
  }

  findByKey(
    key: string
  ): TemplateEntry | null {
    const entries = [
      ...this.local(),
      ...this.libraries().flatMap((library) => library.templates)
    ];

    return entries.find((entry) => entry.key === key) ?? null;
  }

  status(
    reference: SceneTemplateReferenceJSON
  ): TemplateStatus {
    if (this.find(reference) !== null) {
      return "found";
    }

    return reference.scene === undefined || this.#prefabs.loaded(reference.scene.id) ?
      "missing" :
      "loading";
  }

  add(
    sceneId: string
  ): void {
    if (!this.#pinned.has(sceneId)) {
      this.#pinned.add(sceneId);
      this.#prefabs.pin(this.#pinned);
      this.emit("change");
    }
  }

  remove(
    sceneId: string
  ): void {
    if (this.#pinned.delete(sceneId)) {
      this.#prefabs.pin(this.#pinned);
      this.emit("change");
    }
  }

  dispose(): void {
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
    this.#pinned.clear();
    this.#prefabs.pin(this.#pinned);
  }

  #tree(
    reference: SceneTemplateReferenceJSON
  ): Pick<SceneTreeReader, "template"> | null {
    return reference.scene === undefined ?
      this.#document.tree :
      this.#prefabs.prefab(reference.scene.id)?.document.tree ?? null;
  }

  #librarySceneIds(): Set<string> {
    const sceneIds = new Set(this.#pinned);
    for (const actor of this.#document.tree.actors()) {
      const scene = actor.template?.scene;
      if (scene !== undefined) {
        sceneIds.add(scene.id);
      }
    }

    return sceneIds;
  }
}

function sharedTemplates(
  tree: Pick<SceneTreeReader, "templates">,
  sceneId: string
): TemplateEntry[] {
  return Array.from(tree.templates())
    .filter((template) => template.exported === true)
    .map((template) => templateEntry(new TemplateReference(template.id, sceneId), template));
}

function templateEntry(
  reference: TemplateReference,
  template: Pick<SceneTemplateView, "name" | "exported">
): TemplateEntry {
  return {
    key: reference.key,
    reference: reference.toJSON(),
    name: template.name,
    exported: template.exported === true
  };
}
