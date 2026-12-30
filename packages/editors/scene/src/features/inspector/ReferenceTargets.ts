// Import Third-party Dependencies
import {
  isSceneActor,
  type SceneActorView,
  type SceneBindingJSON,
  type SceneComponentView
} from "@jolly-pixel/asset.scene/client";
import type { ReferenceRow } from "@jolly-pixel/asset.scene/contract";
import { Systems } from "@jolly-pixel/ecs";
import type { JollyOption } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import {
  expandedNodes,
  withInstanceComponents
} from "../../scene/expandedNodes.ts";

export type ReferenceTargetsSource = Pick<
  SceneEditing,
  | "document"
  | "isolation"
  | "live"
  | "components"
  | "assetSlots"
  | "assets"
>;

interface ReachableActor {
  actor: SceneActorView;
  instance: SceneActorView | null;
}

export class ReferenceTargets {
  #source: ReferenceTargetsSource;
  #reachable: readonly ReachableActor[] | null = null;
  #classNames = new Map<string, readonly string[]>();

  constructor(
    source: ReferenceTargetsSource
  ) {
    this.#source = source;
  }

  options(
    { component }: Pick<ReferenceRow, "component">,
    current: SceneBindingJSON | null
  ): JollyOption<string>[] {
    const options: JollyOption<string>[] = [
      {
        value: "",
        label: "None"
      },
      ...component === undefined ? this.#actors() : this.#components(component)
    ];
    if (current === null) {
      return options;
    }

    const target = Systems.BindingTarget.from(current);
    if (!options.some(({ value }) => value === target.id)) {
      options.push({
        value: target.id,
        label: this.#unofferedLabel(target, component)
      });
    }

    return options;
  }

  * #actors(): IterableIterator<JollyOption<string>> {
    for (const { actor, instance } of this.#reach()) {
      yield {
        value: actor.id,
        label: actor.name,
        ...instance === null ? {} : { group: instance.name }
      };
    }
  }

  * #components(
    className: string
  ): IterableIterator<JollyOption<string>> {
    const { components, assetSlots } = this.#source;
    for (const { actor, instance } of this.#reach()) {
      for (const entry of actor.components) {
        if (this.#findClassNames(entry).includes(className)) {
          yield {
            value: entry.id,
            label: components.summary(entry, assetSlots).label,
            group: instance === null ? actor.name : `${instance.name} / ${actor.name}`
          };
        }
      }
    }
  }

  #reach(): readonly ReachableActor[] {
    if (this.#reachable === null) {
      const { document, isolation, live } = this.#source;
      this.#reachable = Array.from(
        expandedNodes(document.tree, live, isolation.templateId)
      ).flatMap(({ node, instance }) => (isSceneActor(node) ? [
        {
          actor: withInstanceComponents(node, live),
          instance
        }
      ] : []));
    }

    return this.#reachable;
  }

  #findClassNames(
    entry: SceneComponentView
  ): readonly string[] {
    const { components, assets } = this.#source;
    let names = this.#classNames.get(entry.id);
    if (names === undefined) {
      names = components.classNames(entry, assets);
      this.#classNames.set(entry.id, names);
    }

    return names;
  }

  #unofferedLabel(
    target: Systems.BindingTarget,
    className: string | undefined
  ): string {
    const { live, components, assetSlots } = this.#source;
    if (target.kind === "actor") {
      const actor = live.actorEntry(target.id);
      if (actor === null) {
        return "Missing";
      }

      return className === undefined ?
        `${actor.name} (out of scope)` :
        `${actor.name} (needs ${className})`;
    }

    const entry = live.componentEntry(target.id);
    if (entry === null) {
      return "Missing";
    }

    const { label } = components.summary(entry, assetSlots);
    if (className === undefined) {
      return `${label} (needs an actor)`;
    }

    return this.#findClassNames(entry).includes(className) ?
      `${label} (out of scope)` :
      `${label} (needs ${className})`;
  }
}
