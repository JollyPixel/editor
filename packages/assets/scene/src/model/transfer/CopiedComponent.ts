// Import Third-party Dependencies
import {
  InstancePath,
  type Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { ownedCopy } from "../ownedCopy.ts";
import { TemplateReference } from "../TemplateReference.ts";
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import { SceneIdRemap } from "../tree/subtreeCopy.ts";
import type {
  SceneActorView,
  SceneComponentJSON,
  SceneComponentView
} from "../types.ts";
import { linksWithin } from "./linksWithin.ts";

// CONSTANTS
export const COMPONENT_TRANSFER_KIND = "jolly-pixel/scene-component";

export type ComponentHolder = Pick<SceneActorView, "id" | "template">;

export interface PastedComponent {
  readonly component: SceneComponentJSON;
  readonly lostLinks: number;
}

export class CopiedComponent {
  static from(
    tree: Pick<SceneTreeReader, "component" | "componentOwner" | "actor">,
    id: string
  ): CopiedComponent | null {
    const component = tree.component(id);
    const owner = tree.actor(tree.componentOwner(id) ?? "");

    return component === undefined || owner === undefined ?
      null :
      new CopiedComponent(component, owner);
  }

  readonly #component: SceneComponentView;
  readonly #owner: ComponentHolder;

  constructor(
    component: SceneComponentView,
    owner: ComponentHolder
  ) {
    this.#component = ownedCopy<SceneComponentJSON>(component);
    this.#owner = {
      id: owner.id,
      ...owner.template === undefined ? {} : { template: structuredClone(owner.template) }
    };
  }

  pasteOnto(
    tree: SceneTreeReader,
    holder: ComponentHolder
  ): PastedComponent {
    const outside = linksWithin(tree, tree.findTemplateId(holder.id));
    const { copy, lostLinks } = new SceneIdRemap()
      .renewComponent(this.#component.id)
      .prunedComponent(
        this.#component,
        (target) => outside(this.#follow(target, holder))
      );

    return {
      component: copy,
      lostLinks
    };
  }

  toJSON() {
    return {
      kind: COMPONENT_TRANSFER_KIND,
      owner: this.#owner,
      component: this.#component
    };
  }

  #follow(
    target: Systems.BindingTarget,
    holder: ComponentHolder
  ): Systems.BindingTarget {
    const { id, template } = this.#owner;
    if (target.kind === "actor" && target.id === id) {
      return target.withId(holder.id);
    }

    const inner = InstancePath.parse(target.id);

    return inner?.instanceId === id &&
      template !== undefined &&
      TemplateReference.from(template).matches(holder.template) ?
      target.withId(InstancePath.join(holder.id, inner.path)) :
      target;
  }
}
