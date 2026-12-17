// Import Third-party Dependencies
import type { Object3D } from "three";
import type { Systems } from "@jolly-pixel/ecs";
import type { SceneTreeReader } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { PrefabScenes } from "./PrefabScenes.ts";

export class SceneBatches {
  readonly #graph: Systems.World["sceneManager"]["graph"];
  readonly #instance: Systems.SceneInstance;
  readonly #prefabs: Pick<PrefabScenes, "prefab">;
  #tracked = new Set<Object3D>();

  constructor(
    world: Systems.World,
    instance: Systems.SceneInstance,
    prefabs: Pick<PrefabScenes, "prefab">
  ) {
    this.#graph = world.sceneManager.graph;
    this.#instance = instance;
    this.#prefabs = prefabs;
  }

  has(
    root: Object3D
  ): boolean {
    return this.#tracked.has(root);
  }

  sync(
    tree: SceneTreeReader
  ): void {
    const next = new Set<Object3D>();
    const enabled = new Map<string, boolean>();
    const visit = (id: string): boolean => {
      const known = enabled.get(id);
      if (known !== undefined) {
        return known;
      }

      const actor = this.#instance.actor(id);
      if (actor === null) {
        return false;
      }
      const local = tree.actor(id);
      const expanded = local === undefined ? this.#instance.expansion.actor(id) : undefined;
      const reference = (local ?? expanded)?.template;
      const source = reference?.scene === undefined ?
        tree :
        this.#prefabs.prefab(reference.scene.id)?.document.tree;
      const template = reference === undefined ? undefined : source?.template(reference.id);
      const hints = local === undefined ? expanded?.render : tree.localRenderHints(id);
      const parent = actor.parent === null ? null : this.#instance.actorId(actor.parent);
      const batch = template?.render?.batch ?? hints?.batch ?? (parent !== null && visit(parent));
      enabled.set(id, batch);
      if (batch) {
        next.add(actor.node.object3D);
      }

      return batch;
    };

    for (const { id } of tree.actors()) {
      visit(id);
      for (const child of this.#instance.expansion.actors(id)) {
        visit(child.id);
      }
    }

    for (const root of this.#tracked) {
      if (!next.has(root)) {
        this.#graph.batches.untrack(root);
      }
    }
    for (const root of next) {
      if (!this.#tracked.has(root)) {
        this.#graph.batches.track(root);
      }
    }
    this.#tracked = next;
  }

  clear(): void {
    for (const root of this.#tracked) {
      this.#graph.batches.untrack(root);
    }
    this.#tracked.clear();
  }
}
