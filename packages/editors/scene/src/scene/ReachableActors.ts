// Import Third-party Dependencies
import {
  isSceneActor,
  type SceneActorView
} from "@jolly-pixel/asset.scene/client";
import type { JollyOption } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { SceneEditing } from "../editing/SceneEditing.ts";
import {
  expandedNodes,
  withInstanceComponents
} from "./expandedNodes.ts";

export type ReachableActorsSource = Pick<SceneEditing, "document" | "isolation" | "live">;

export class ReachableActor {
  readonly actor: SceneActorView;
  readonly instance: SceneActorView | null;

  constructor(
    actor: SceneActorView,
    instance: SceneActorView | null
  ) {
    this.actor = actor;
    this.instance = instance;
  }

  get label(): string {
    return this.instance === null ?
      this.actor.name :
      `${this.instance.name} / ${this.actor.name}`;
  }
}

export class ReachableActors {
  #source: ReachableActorsSource;
  #actors: readonly ReachableActor[] | null = null;
  #owners: ReadonlyMap<string, ReachableActor> | null = null;

  constructor(
    source: ReachableActorsSource
  ) {
    this.#source = source;
  }

  list(): readonly ReachableActor[] {
    if (this.#actors === null) {
      const { document, isolation, live } = this.#source;
      this.#actors = Array.from(
        expandedNodes(document.tree, live, isolation.templateId)
      ).flatMap(({ node, instance }) => (
        isSceneActor(node) ? [new ReachableActor(withInstanceComponents(node, live), instance)] : []
      ));
    }

    return this.#actors;
  }

  find(
    id: string
  ): ReachableActor | null {
    return this.list().find(({ actor }) => actor.id === id) ?? null;
  }

  owner(
    componentId: string
  ): ReachableActor | null {
    this.#owners ??= new Map(this.list().flatMap(
      (reached) => reached.actor.components.map(({ id }) => [id, reached] as const)
    ));

    return this.#owners.get(componentId) ?? null;
  }

  options(): JollyOption<string>[] {
    return this.list().map(({ actor, instance }) => {
      return {
        value: actor.id,
        label: actor.name,
        ...instance === null ? {} : { group: instance.name }
      };
    });
  }
}
