// Import Third-party Dependencies
import {
  KindMismatchError,
  resolveEntry,
  UnknownAssetError,
  type CatalogReader
} from "@jolly-pixel/golem.kit";
import {
  SCRIPT_COMPONENT_TYPE,
  SCRIPT_MODULE_ASSET
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  SCENE_ENVIRONMENT_KIND,
  SCENE_KIND,
  type SceneBindingJSON,
  type SceneComponentJSON,
  type SceneEnvironmentJSON,
  type SceneGameSignalJSON,
  type SceneNodeView,
  TemplateReference,
  type SceneTemplateReferenceJSON,
  type SceneTreeReader
} from "../network/client.ts";

export type AssetReference = NonNullable<SceneComponentJSON["assets"][string]>;

export type AssetRef = string | AssetReference | null;

export interface PropertyRef {
  actor: string;
  component?: string;
}

export interface GameSignalRef {
  script: string;
  name: string;
}

export interface TemplateRef {
  reference: SceneTemplateReferenceJSON;
  name: string;
}

export class SceneRefs {
  #tree: SceneTreeReader;
  #catalog: CatalogReader;

  constructor(
    tree: SceneTreeReader,
    catalog: CatalogReader
  ) {
    this.#tree = tree;
    this.#catalog = catalog;
  }

  actor(
    nameOrId: string
  ): string {
    return resolveEntry("actor", nameOrId, this.#tree.actors(), (actor) => this.#where(actor)).id;
  }

  reference(
    ref: PropertyRef
  ): SceneBindingJSON {
    const actor = this.actor(ref.actor);

    return ref.component === undefined ?
      { actor } :
      { component: this.#component(actor, ref.component) };
  }

  component(
    ref: Required<PropertyRef>
  ): string {
    return this.#component(this.actor(ref.actor), ref.component);
  }

  gameSignal(
    ref: GameSignalRef
  ): SceneGameSignalJSON {
    const script = this.#record(ref.script);
    if (script.kind !== SCRIPT_MODULE_ASSET.kind.value) {
      throw new KindMismatchError(script.id, script.kind, [SCRIPT_MODULE_ASSET.kind.value]);
    }

    return {
      script,
      name: ref.name
    };
  }

  #component(
    actorId: string,
    nameOrId: string
  ): string {
    const components = this.#tree.actor(actorId)?.components ?? [];

    return resolveEntry("component", nameOrId, components.map(
      ({ id: componentId, type, data }) => {
        return {
          id: componentId,
          name: type === SCRIPT_COMPONENT_TYPE && typeof data.behavior === "string" ? data.behavior : type
        };
      }
    )).id;
  }

  node(
    nameOrId: string
  ): string {
    return resolveEntry("actor or folder", nameOrId, this.#tree.nodes(), (node) => this.#where(node)).id;
  }

  template(
    nameOrId: string,
    sceneRef?: string
  ): TemplateRef {
    if (sceneRef === undefined) {
      const template = resolveEntry(
        "template",
        nameOrId,
        this.#tree.templates(),
        (node) => this.#where(node)
      );

      return {
        reference: { id: template.id },
        name: template.name
      };
    }

    const { id, kind } = this.#record(sceneRef);
    if (kind !== SCENE_KIND) {
      throw new KindMismatchError(id, kind, [SCENE_KIND]);
    }

    return {
      reference: new TemplateReference(nameOrId, id).toJSON(),
      name: nameOrId
    };
  }

  #where(
    node: SceneNodeView
  ): string {
    const parent = node.parentId === null ?
      undefined :
      this.#tree.node(node.parentId);

    return parent === undefined ?
      `${node.id} at the root` :
      `${node.id} under ${JSON.stringify(parent.name)}`;
  }

  asset(
    ref: AssetRef
  ): AssetReference | null {
    if (ref === null || typeof ref === "object") {
      return ref;
    }

    return this.#record(ref);
  }

  environment(
    ref: string | null
  ): SceneEnvironmentJSON {
    if (ref === null) {
      return null;
    }

    const { id, kind } = this.#record(ref);
    if (kind !== SCENE_ENVIRONMENT_KIND) {
      throw new KindMismatchError(id, kind, [SCENE_ENVIRONMENT_KIND]);
    }

    return {
      id,
      kind
    };
  }

  #record(
    ref: string
  ): AssetReference {
    const record = this.#catalog.record(ref) ??
      [...this.#catalog.records()].find(({ path }) => path === ref);
    if (record === undefined) {
      throw new UnknownAssetError(ref);
    }

    return {
      id: record.id,
      kind: record.kind
    };
  }
}
