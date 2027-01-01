// Import Third-party Dependencies
import type {
  SceneBindingJSON,
  SceneComponentView
} from "@jolly-pixel/asset.scene/client";
import type { ReferenceRow } from "@jolly-pixel/asset.scene/contract";
import { Systems } from "@jolly-pixel/ecs";
import type { JollyOption } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { SceneEditing } from "../../editing/SceneEditing.ts";
import { ReachableActors } from "../../scene/ReachableActors.ts";

export type ReferenceTargetsSource = Pick<
  SceneEditing,
  | "document"
  | "isolation"
  | "live"
  | "components"
  | "assetSlots"
  | "assets"
>;

export class ReferenceTargets {
  #source: ReferenceTargetsSource;
  #reachable: ReachableActors;
  #classNames = new Map<string, readonly string[]>();

  constructor(
    source: ReferenceTargetsSource
  ) {
    this.#source = source;
    this.#reachable = new ReachableActors(source);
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
      ...component === undefined ? this.#reachable.options() : this.#components(component)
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

  * #components(
    className: string
  ): IterableIterator<JollyOption<string>> {
    const { components, assetSlots } = this.#source;
    for (const reached of this.#reachable.list()) {
      for (const entry of reached.actor.components) {
        if (this.#findClassNames(entry).includes(className)) {
          yield {
            value: entry.id,
            label: components.summary(entry, assetSlots).label,
            group: reached.label
          };
        }
      }
    }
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
