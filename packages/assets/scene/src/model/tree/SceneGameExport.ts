// Import Internal Dependencies
import { ownedCopy } from "../ownedCopy.ts";
import { SceneTransform } from "../SceneTransform.ts";
import type {
  SceneActorJSON,
  SceneActorView,
  SceneComponentJSON,
  SceneRenderHintsJSON,
  SceneTemplateGameJSON,
  SceneTemplateView
} from "../types.ts";
import type { SceneTreeReader } from "./SceneTree.ts";
import {
  isSceneActor,
  isSceneTemplate
} from "./sceneNodes.ts";

export class SceneGameExport {
  readonly #tree: SceneTreeReader;

  constructor(
    tree: SceneTreeReader
  ) {
    this.#tree = tree;
  }

  actor(
    id: string
  ): SceneActorJSON | undefined {
    const actor = this.#tree.actor(id);

    return actor === undefined || this.#tree.findTemplateId(id) !== null ?
      undefined :
      this.#actor(actor);
  }

  actors(): SceneActorJSON[] {
    return Array.from(this.#tree.scopedActors(null), (actor) => this.#actor(actor));
  }

  templateActor(
    id: string
  ): SceneActorJSON | undefined {
    const actor = this.#tree.actor(id);
    if (actor === undefined || this.#tree.findTemplateId(id) === null) {
      return undefined;
    }

    return isSceneTemplate(actor) ?
      {
        ...this.#actor(actor),
        transform: SceneTransform.create()
      } :
      this.#actor(actor);
  }

  template(
    id: string
  ): SceneTemplateGameJSON | undefined {
    const template = this.#tree.template(id);

    return template === undefined ? undefined : this.#template(template);
  }

  templates(): SceneTemplateGameJSON[] {
    return Array.from(this.#tree.templates(), (template) => this.#template(template));
  }

  #template(
    template: SceneTemplateView
  ): SceneTemplateGameJSON {
    const actors = this.#tree.subtree(template.id)
      .slice(1)
      .filter(isSceneActor)
      .map((actor) => {
        const file = this.#actor(actor);

        return file.parentId === template.id ? { ...file, parentId: null } : file;
      });

    return {
      id: template.id,
      name: template.name,
      components: ownedCopy<SceneComponentJSON[]>(template.components),
      actors,
      ...template.render === undefined ? {} : { render: ownedCopy<SceneRenderHintsJSON>(template.render) }
    };
  }

  #actor(
    actor: SceneActorView
  ): SceneActorJSON {
    const {
      kind: _kind,
      exported: _exported,
      render: _render,
      locked: _locked,
      ...rest
    } = ownedCopy<SceneActorJSON>(actor);
    const render = isSceneTemplate(actor) ? undefined : this.#tree.localRenderHints(actor.id);

    return {
      ...rest,
      parentId: this.#tree.actorParentId(actor.id),
      ...render === undefined ? {} : { render }
    };
  }
}
