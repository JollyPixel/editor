// Import Internal Dependencies
import { overrideFields } from "../changes/OverrideChange.ts";
import { sceneWriteRefs } from "./SceneCommandKeys.ts";
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import {
  isSceneFolder,
  nodeComponents
} from "../tree/sceneNodes.ts";
import { SceneTransform } from "../changes/SceneTransform.ts";
import { SceneValueRef } from "./SceneValueRef.ts";
import type {
  SceneCommand,
  SceneComponentView,
  SceneEnvironmentView,
  SceneNodeView
} from "../../network/types.ts";

type FootprintTree = Pick<
  SceneTreeReader,
  "node" | "subtree" | "componentOwner" | "environment"
>;

export class SceneFootprint {
  static capture(
    tree: FootprintTree,
    command: SceneCommand
  ): SceneFootprint {
    switch (command.action) {
      case "node-added":
        return new SceneFootprint(
          command,
          [],
          command.nodes.slice(0, 1).map(({ parentId }) => parentId)
        );
      case "node-removed":
        return new SceneFootprint(command, tree.subtree(command.id));
      case "node-moved":
        return SceneFootprint.#node(command, tree.node(command.id), [command.parentId]);
      case "node-renamed":
      case "node-visibility":
      case "actor-transformed":
      case "actor-overridden":
      case "component-overridden":
        return SceneFootprint.#node(command, tree.node(command.id));
      case "component-added":
      case "component-removed":
      case "component-moved":
        return SceneFootprint.#node(command, tree.node(command.actorId), [command.actorId]);
      case "connection-added":
      case "connection-removed": {
        const ownerId = tree.componentOwner(command.componentId);

        return ownerId === undefined ?
          SceneFootprint.unknown(command) :
          SceneFootprint.#node(command, tree.node(ownerId), [ownerId]);
      }
      case "component-changed":
      case "component-assets-changed": {
        const ownerId = tree.componentOwner(command.id);

        return ownerId === undefined ?
          SceneFootprint.unknown(command) :
          SceneFootprint.#node(command, tree.node(ownerId), [ownerId]);
      }
      case "environment-changed":
        return new SceneFootprint(command, [], [], tree.environment);
    }
  }

  static unknown(
    command: SceneCommand
  ): SceneFootprint {
    return new SceneFootprint(command);
  }

  static #node(
    command: SceneCommand,
    node: SceneNodeView | undefined,
    touched: readonly (string | null)[] = []
  ): SceneFootprint {
    return new SceneFootprint(command, node === undefined ? [] : [node], touched);
  }

  readonly nodes: readonly SceneNodeView[];
  readonly environment: SceneEnvironmentView | undefined;
  readonly #command: SceneCommand;
  readonly #containers: readonly (string | null)[];

  constructor(
    command: SceneCommand,
    nodes: readonly SceneNodeView[] = [],
    touched: readonly (string | null)[] = [],
    environment?: SceneEnvironmentView
  ) {
    this.nodes = nodes;
    this.environment = environment;
    this.#command = command;
    this.#containers = [
      ...nodes.map(({ parentId }) => parentId),
      ...touched
    ];
  }

  conflictRefs(): SceneValueRef[] {
    const command = this.#command;
    switch (command.action) {
      case "node-removed":
        return this.nodes.length === 0 ?
          nodeRefs(command.id) :
          this.nodes.flatMap(wholeNodeRefs);
      case "node-moved":
        return [
          SceneValueRef.nodeParent(command.id),
          ...command.transform === undefined ? [] : transformRefs(command.id)
        ];
      case "component-added":
      case "component-moved":
        return [SceneValueRef.actorComponents(command.actorId)];
      case "component-removed":
        return [
          SceneValueRef.actorComponents(command.actorId),
          ...this.nodes
            .flatMap(nodeComponents)
            .filter(({ id }) => id === command.id)
            .flatMap(componentRefs)
        ];
      case "node-added":
        return [];
      case "node-renamed":
      case "node-visibility":
      case "actor-transformed":
      case "component-changed":
      case "component-assets-changed":
      case "connection-added":
      case "connection-removed":
      case "actor-overridden":
      case "component-overridden":
      case "environment-changed":
        return sceneWriteRefs(command) ?? [];
    }
  }

  writtenRefs(
    tree: Pick<SceneTreeReader, "ancestorIds">
  ): SceneValueRef[] {
    const containers = this.#containers
      .flatMap((id) => (id === null ? [] : [id, ...tree.ancestorIds(id)]))
      .map((id) => SceneValueRef.subtree(id));

    return [
      ...this.conflictRefs(),
      ...createdRefs(this.#command),
      ...containers
    ];
  }

  guardRefs(): SceneValueRef[] {
    const command = this.#command;

    return command.action === "node-removed" ?
      [...this.conflictRefs(), SceneValueRef.subtree(command.id)] :
      this.conflictRefs();
  }
}

function createdRefs(
  command: SceneCommand
): SceneValueRef[] {
  switch (command.action) {
    case "node-added":
      return command.nodes.flatMap(wholeNodeRefs);
    case "component-added":
      return componentRefs(command.component);
    default:
      return [];
  }
}

function wholeNodeRefs(
  node: SceneNodeView
): SceneValueRef[] {
  if (isSceneFolder(node)) {
    return [
      SceneValueRef.nodeName(node.id),
      SceneValueRef.nodeVisibility(node.id),
      SceneValueRef.nodeParent(node.id)
    ];
  }

  return [
    ...nodeRefs(node.id),
    ...node.components.flatMap(componentRefs),
    ...overrideFields(node.overrides).map(
      ({ group, path, field }) => SceneValueRef.override(node.id, group, path, field)
    )
  ];
}

function nodeRefs(
  id: string
): SceneValueRef[] {
  return [
    SceneValueRef.nodeName(id),
    SceneValueRef.nodeVisibility(id),
    SceneValueRef.nodeParent(id),
    ...transformRefs(id),
    SceneValueRef.actorComponents(id)
  ];
}

function componentRefs(
  component: SceneComponentView
): SceneValueRef[] {
  return [
    ...Object.keys(component.data).map(
      (field) => SceneValueRef.componentField(component.id, field)
    ),
    ...Object.keys(component.assets).map(
      (slot) => SceneValueRef.componentAsset(component.id, slot)
    ),
    ...(component.connections ?? []).map(
      ({ id }) => SceneValueRef.connection(component.id, id)
    )
  ];
}

function transformRefs(
  id: string
): SceneValueRef[] {
  return SceneTransform.FIELDS.map((field) => SceneValueRef.transform(id, field));
}
