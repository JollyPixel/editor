// Import Third-party Dependencies
import { randomId } from "@jolly-pixel/asset.common";
import { GolemAsset } from "@jolly-pixel/golem.kit";
import type { PeerMetadata } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  isSceneActor,
  SCENE_SELECTION_PRESENCE_KEY,
  sceneCommandTarget,
  type SceneCommand,
  type SceneComponentJSON,
  type SceneConnectionBodyJSON,
  type SceneEnvironmentJSON,
  type SceneNodeJSON,
  type SceneSnapshot,
  type SceneTreeReader,
  type SyncedSceneDocument
} from "../network/client.ts";
import { SceneComponentTypes } from "./SceneComponentTypes.ts";
import {
  actorList,
  componentJSON,
  type AddedActor
} from "./ActorSpec.ts";
import type {
  AddActorsInput,
  AddComponentsInput,
  AddTemplatesInput,
  ConnectSignalsInput,
  MoveActorsInput,
  PlaceInstancesInput,
  RemoveActorsInput,
  TransformActorsInput,
  UseEnvironmentInput
} from "./SceneInputs.ts";
import { SceneRefs } from "./SceneRefs.ts";

export interface AddedComponent {
  id: string;
  type: string;
}

export interface AddedConnection {
  id: string;
  componentId: string;
}

export class SceneAsset extends GolemAsset<
  SceneCommand,
  SyncedSceneDocument
> {
  #refs = new SceneRefs(this.tree, this.studio.catalog);
  #components = SceneComponentTypes.parse(this.studio.kindPackages);

  get tree(): SceneTreeReader {
    return this.synced.document.tree;
  }

  read(): SceneSnapshot {
    return this.tree.toJSON();
  }

  async addActors(
    input: AddActorsInput
  ): Promise<AddedActor[]> {
    const parentId = this.#parent(input.parentId ?? null);

    return this.#addNodes(input.actors.map(
      (spec) => actorList(spec, parentId, this.#refs)
    ));
  }

  async addTemplates(
    input: AddTemplatesInput
  ): Promise<AddedActor[]> {
    return this.#addNodes(input.templates.map((spec) => {
      const [root, ...content] = actorList({
        name: spec.name,
        components: spec.components,
        children: spec.children
      }, null, this.#refs);

      return [
        {
          kind: "template",
          id: root.id,
          name: root.name,
          parentId: null,
          visible: true,
          transform: root.transform,
          components: root.components,
          ...spec.exported === true ? { exported: true } : {}
        },
        ...content
      ];
    }));
  }

  async placeInstances(
    input: PlaceInstancesInput
  ): Promise<AddedActor[]> {
    const parentId = this.#parent(input.parentId ?? null);
    const { reference, name } = this.#refs.template(input.template, input.scene);

    return this.#addNodes(input.instances.map((spec) => {
      const [actor] = actorList({
        name: spec.name ?? name,
        visible: spec.visible,
        transform: spec.transform
      }, parentId, this.#refs);

      return [{
        ...actor,
        template: structuredClone(reference)
      }];
    }));
  }

  async transformActors(
    input: TransformActorsInput
  ): Promise<void> {
    await this.applyInBatches(input.changes.map((change): SceneCommand => {
      return {
        action: "actor-transformed",
        id: this.#refs.actor(change.actor),
        transform: change.transform
      };
    }));
  }

  async moveActors(
    input: MoveActorsInput
  ): Promise<void> {
    const parentId = this.#parent(input.parent);
    const beforeId = input.before === undefined ?
      undefined :
      this.#refs.actor(input.before);
    await this.applyInBatches(input.actors.map((actor): SceneCommand => {
      const id = this.#refs.actor(actor);
      const moved = this.tree.actor(id);
      if (moved === undefined) {
        throw new Error(`SceneAsset: actor "${id}" does not exist.`);
      }

      return {
        action: "node-moved",
        id,
        parentId,
        transform: moved.transform,
        ...beforeId === undefined ? {} : { beforeId }
      };
    }));
  }

  async removeActors(
    input: RemoveActorsInput
  ): Promise<void> {
    const ids = input.actors.map((actor) => this.#refs.actor(actor));
    await this.applyInBatches(
      this.tree.topmostIds(ids).map((id): SceneCommand => {
        return {
          action: "node-removed",
          id
        };
      })
    );
  }

  async addComponents(
    input: AddComponentsInput
  ): Promise<AddedComponent[]> {
    const { actor } = input;
    const actorId = this.#refs.actor(actor);
    if (!this.tree.canHoldComponents(actorId)) {
      throw new TypeError(
        `Actor ${JSON.stringify(actor)} is a prefab instance: it cannot ` +
        "take components."
      );
    }

    const components = input.components.map(
      (spec) => componentJSON(spec, this.#refs)
    );
    await this.applyInBatches(components.map((component): SceneCommand => {
      return {
        action: "component-added",
        actorId,
        component
      };
    }));

    return components.map(({ id, type }) => {
      return {
        id,
        type
      };
    });
  }

  async connectSignals(
    input: ConnectSignalsInput
  ): Promise<AddedConnection[]> {
    const added = input.connections.map((spec) => {
      return {
        componentId: this.#refs.component(spec.component),
        connection: {
          ...this.#connection(spec),
          id: randomId()
        }
      };
    });
    await this.applyInBatches(added.map((connected): SceneCommand => {
      return {
        action: "connection-added",
        ...connected
      };
    }));

    return added.map(({ componentId, connection }) => {
      return {
        id: connection.id,
        componentId
      };
    });
  }

  async useEnvironment(
    input: UseEnvironmentInput
  ): Promise<SceneEnvironmentJSON> {
    const environment = this.#refs.environment(input.environment);
    await this.apply([{
      action: "environment-changed",
      environment
    }]);

    return environment;
  }

  protected override guard(
    commands: readonly SceneCommand[]
  ): void {
    const added = new Map<string, string>();
    const findType = (id: string) => added.get(id) ?? this.tree.component(id)?.type;
    const check = (component: SceneComponentJSON) => {
      this.#components.assertValid(component.type, component.assets);
      this.#components.assertBindings(component.type, component.bindings);
      added.set(component.id, component.type);
    };
    for (const command of commands) {
      switch (command.action) {
        case "node-added":
          command.nodes
            .filter(isSceneActor)
            .forEach(({ components }) => components.forEach(check));
          break;
        case "component-added":
          check(command.component);
          break;
        case "component-assets-changed": {
          const type = findType(command.id);
          if (type !== undefined) {
            this.#components.assertValid(type, command.assets);
          }
          break;
        }
        case "component-bindings-changed": {
          const type = findType(command.id);
          if (type !== undefined) {
            this.#components.assertBindings(type, command.bindings);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  protected focus(
    commands: readonly SceneCommand[]
  ): PeerMetadata | null {
    for (const command of commands.toReversed()) {
      const nodeId = sceneCommandTarget(this.tree, command)?.nodeId ?? null;
      if (nodeId !== null && this.tree.has(nodeId)) {
        return { [SCENE_SELECTION_PRESENCE_KEY]: nodeId };
      }
    }

    return null;
  }

  async #addNodes(
    lists: readonly SceneNodeJSON[][]
  ): Promise<AddedActor[]> {
    await this.applyInBatches(lists.map((nodes): SceneCommand => {
      return {
        action: "node-added",
        nodes
      };
    }));

    return lists.flat().map(({ id, name }) => {
      return {
        id,
        name
      };
    });
  }

  #connection(
    spec: ConnectSignalsInput["connections"][number]
  ): SceneConnectionBodyJSON {
    const options = spec.once === undefined ? {} : { once: spec.once };
    if ("emit" in spec) {
      return {
        signal: spec.signal,
        emit: this.#refs.gameSignal(spec.emit),
        ...options
      };
    }

    const receiver = "target" in spec ?
      {
        target: this.#refs.component(spec.target),
        method: spec.method
      } :
      {
        actor: this.#refs.actor(spec.actor),
        action: spec.action
      };

    return "on" in spec ?
      {
        on: this.#refs.gameSignal(spec.on),
        ...receiver,
        ...options
      } :
      {
        signal: spec.signal,
        ...receiver,
        ...options
      };
  }

  #parent(
    nameOrId: string | null
  ): string | null {
    const parentId = nameOrId === null ? null : this.#refs.node(nameOrId);
    if (!this.tree.canContain(parentId)) {
      throw new TypeError(
        `Actor ${JSON.stringify(nameOrId)} is a prefab instance: it cannot ` +
        "hold children."
      );
    }

    return parentId;
  }
}
