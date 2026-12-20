// Import Internal Dependencies
import {
  overrideFields,
  overrideFieldValue,
  type OverrideGroup
} from "../changes/OverrideChange.ts";
import { SceneTransform } from "../SceneTransform.ts";
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import { isSceneFolder } from "../tree/sceneNodes.ts";
import type {
  SceneComponentView,
  SceneNodeView,
  SceneTransformField
} from "../types.ts";

type ValueReader = (tree: SceneTreeReader) => unknown;

export class SceneValueRef {
  static nodeName(
    id: string
  ): SceneValueRef {
    return new SceneValueRef(`name:${id}`, (tree) => tree.node(id)?.name);
  }

  static nodeVisibility(
    id: string
  ): SceneValueRef {
    return new SceneValueRef(`visible:${id}`, (tree) => tree.node(id)?.visible);
  }

  static actorLayers(
    id: string
  ): SceneValueRef {
    return new SceneValueRef(`layers:${id}`, (tree) => tree.actor(id)?.layers);
  }

  static nodeParent(
    id: string
  ): SceneValueRef {
    return new SceneValueRef(`parent:${id}`, (tree) => tree.node(id)?.parentId);
  }

  static actorComponents(
    id: string
  ): SceneValueRef {
    return new SceneValueRef(
      `components:${id}`,
      (tree) => tree.actor(id)?.components.map((component) => component.id)
    );
  }

  static transform(
    id: string,
    field: SceneTransformField
  ): SceneValueRef {
    return new SceneValueRef(
      `transform:${id}:${field}`,
      (tree) => tree.actor(id)?.transform[field]
    );
  }

  static componentField(
    id: string,
    field: string
  ): SceneValueRef {
    return new SceneValueRef(
      `component:${id}:${field}`,
      (tree) => tree.component(id)?.data[field]
    );
  }

  static componentAsset(
    id: string,
    slot: string
  ): SceneValueRef {
    return new SceneValueRef(
      `component-asset:${id}:${slot}`,
      (tree) => tree.component(id)?.assets[slot]
    );
  }

  static componentBinding(
    id: string,
    name: string
  ): SceneValueRef {
    return new SceneValueRef(
      `component-binding:${id}:${name}`,
      (tree) => tree.component(id)?.bindings?.[name]
    );
  }

  static connection(
    componentId: string,
    id: string
  ): SceneValueRef {
    return new SceneValueRef(
      `connection:${componentId}:${id}`,
      (tree) => tree.connection(componentId, id)
    );
  }

  static templateExported(
    id: string
  ): SceneValueRef {
    return new SceneValueRef(`exported:${id}`, (tree) => tree.template(id)?.exported);
  }

  static nodeRender(
    id: string
  ): SceneValueRef {
    return new SceneValueRef(`render:${id}`, (tree) => tree.node(id)?.render);
  }

  static nodeLock(
    id: string
  ): SceneValueRef {
    return new SceneValueRef(`lock:${id}`, (tree) => tree.holdsLock(id));
  }

  static environment(): SceneValueRef {
    return new SceneValueRef("environment", (tree) => tree.environment);
  }

  static override(
    id: string,
    group: OverrideGroup,
    path: string,
    field: string
  ): SceneValueRef {
    return new SceneValueRef(
      `override:${id}:${group}:${path}:${field}`,
      (tree) => overrideFieldValue(tree.actor(id)?.overrides, group, path, field)
    );
  }

  static subtree(
    id: string
  ): SceneValueRef {
    return new SceneValueRef(`subtree:${id}`, (tree) => tree.subtree(id));
  }

  readonly key: string;
  readonly #read: ValueReader;

  constructor(
    key: string,
    read: ValueReader
  ) {
    this.key = key;
    this.#read = read;
  }

  read(
    tree: SceneTreeReader
  ): unknown {
    return this.#read(tree);
  }
}

export function wholeNodeRefs(
  node: SceneNodeView
): SceneValueRef[] {
  if (isSceneFolder(node)) {
    return [
      SceneValueRef.nodeName(node.id),
      SceneValueRef.nodeVisibility(node.id),
      SceneValueRef.nodeParent(node.id),
      SceneValueRef.nodeLock(node.id)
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

export function removedRefs(
  id: string,
  nodes: readonly SceneNodeView[]
): SceneValueRef[] {
  return nodes.length === 0 ? nodeRefs(id) : nodes.flatMap(wholeNodeRefs);
}

export function nodeRefs(
  id: string
): SceneValueRef[] {
  return [
    SceneValueRef.nodeName(id),
    SceneValueRef.nodeVisibility(id),
    SceneValueRef.actorLayers(id),
    SceneValueRef.nodeParent(id),
    ...transformRefs(id),
    SceneValueRef.actorComponents(id),
    SceneValueRef.nodeLock(id)
  ];
}

export function componentRefs(
  component: SceneComponentView
): SceneValueRef[] {
  return [
    ...Object.keys(component.data).map(
      (field) => SceneValueRef.componentField(component.id, field)
    ),
    ...Object.keys(component.assets).map(
      (slot) => SceneValueRef.componentAsset(component.id, slot)
    ),
    ...Object.keys(component.bindings ?? {}).map(
      (name) => SceneValueRef.componentBinding(component.id, name)
    ),
    ...(component.connections ?? []).map(
      ({ id }) => SceneValueRef.connection(component.id, id)
    )
  ];
}

export function transformRefs(
  id: string
): SceneValueRef[] {
  return SceneTransform.FIELDS.map((field) => SceneValueRef.transform(id, field));
}
