// Import Internal Dependencies
import { ownedCopy } from "../ownedCopy.ts";
import { TemplateReference } from "../TemplateReference.ts";
import {
  SceneTree,
  type SceneTreeReader
} from "../tree/SceneTree.ts";
import {
  isPlainActor,
  isSceneActor,
  isSceneFolder,
  isSceneTemplate
} from "../tree/sceneNodes.ts";
import {
  freeName,
  SceneIdRemap
} from "../tree/subtreeCopy.ts";
import type {
  AssetReferenceJSON,
  SceneNodeJSON,
  SceneNodeView,
  SceneTransformJSON,
  SceneTransformView
} from "../types.ts";
import { linksWithin } from "./linksWithin.ts";

// CONSTANTS
export const NODES_TRANSFER_KIND = "jolly-pixel/scene-nodes";

export interface PasteTarget {
  readonly tree: SceneTreeReader;
  readonly sceneId: string;
  readonly parentId: string | null;
  canInclude(
    scene: AssetReferenceJSON
  ): boolean;
  toLocal(
    world: SceneTransformView
  ): SceneTransformJSON;
}

export interface PastedNodes {
  readonly templates: SceneNodeJSON[][];
  readonly subtrees: SceneNodeJSON[][];
  readonly lostLinks: number;
  readonly skippedInstances: number;
}

interface PlaceableNodes {
  readonly nodes: readonly SceneNodeView[];
  readonly skipped: number;
}

export class CopiedNodes {
  static from(
    tree: SceneTreeReader,
    ids: Iterable<string>,
    worldTransform: (actorId: string) => SceneTransformJSON
  ): CopiedNodes | null {
    const nodes = tree
      .topmostIds([...ids].filter((id) => tree.template(id) === undefined))
      .flatMap((id) => CopiedNodes.#detached(tree, id, worldTransform));

    return nodes.length === 0 ?
      null :
      new CopiedNodes([
        ...CopiedNodes.#usedTemplates(
          nodes,
          (id) => (tree.template(id) === undefined ? null : { nodes: tree.subtree(id) })
        ).flatMap((template) => template.nodes),
        ...nodes
      ]);
  }

  static #detached(
    tree: SceneTreeReader,
    rootId: string,
    worldTransform: (actorId: string) => SceneTransformJSON
  ): SceneNodeJSON[] {
    const placed = tree.actorParentId(rootId) === null ?
      new Set<string>() :
      CopiedNodes.#outerActors(tree, rootId);

    return ownedCopy<SceneNodeJSON[]>(tree.subtree(rootId)).map((node) => {
      if (isSceneTemplate(node)) {
        return node;
      }

      const parentId = node.id === rootId ? null : node.parentId;
      if (isSceneFolder(node)) {
        return {
          ...node,
          parentId
        };
      }

      const { anchor, ...actor } = node;

      return {
        ...actor,
        parentId,
        ...placed.has(node.id) ? { transform: worldTransform(node.id) } : {},
        ...anchor === undefined || parentId === null ? {} : { anchor }
      };
    });
  }

  static #usedTemplates<TTemplate extends Pick<PlaceableNodes, "nodes">>(
    nodes: readonly SceneNodeView[],
    find: (id: string) => TTemplate | null
  ): TTemplate[] {
    const found = new Map<string, TTemplate>();
    const pending = [...nodes];
    for (const node of pending) {
      const reference = isSceneActor(node) ? node.template : undefined;
      if (reference === undefined || reference.scene !== undefined || found.has(reference.id)) {
        continue;
      }

      const template = find(reference.id);
      if (template !== null) {
        found.set(reference.id, template);
        pending.push(...template.nodes);
      }
    }

    return [...found.values()];
  }

  static #outerActors(
    tree: SceneTreeReader,
    id: string
  ): Set<string> {
    return new Set(tree.actor(id) === undefined ?
      Array.from(tree.childActors(id), (actor) => actor.id) :
      [id]);
  }

  static #localized(
    node: SceneNodeView,
    sceneId: string
  ): SceneNodeView {
    return isPlainActor(node) && node.template?.scene?.id === sceneId ?
      {
        ...node,
        template: { id: node.template.id }
      } :
      node;
  }

  static #canPlace(
    node: SceneNodeView,
    templateId: string | null,
    target: PasteTarget
  ): boolean {
    if (!isSceneActor(node)) {
      return true;
    }

    const { prefab, template } = node;
    const scene = prefab ?? template?.scene;

    return (scene === undefined || target.canInclude(scene)) && (
      templateId === null ||
      !new TemplateReference(templateId).matches(template)
    );
  }

  readonly #tree = new SceneTree();

  constructor(
    nodes: readonly SceneNodeView[]
  ) {
    this.#tree.load({
      environment: null,
      nodes: ownedCopy<SceneNodeJSON[]>(nodes)
    });
  }

  pasteInto(
    target: PasteTarget
  ): PastedNodes {
    const { tree, parentId } = target;
    const templateId = tree.findTemplateId(parentId);
    const placeable = this.#rootIds().map((id) => this.#placeable(id, templateId, target));
    const sources = placeable.map(({ nodes }) => nodes).filter((nodes) => nodes.length > 0);
    const templates = CopiedNodes.#usedTemplates(
      sources.flat(),
      (id) => (tree.has(id) || this.#tree.template(id) === undefined ?
        null :
        this.#placeable(id, id, target))
    );

    const templateCopies = templates.map(
      ({ nodes }) => SceneIdRemap.keeping(nodes).prunedNodes(nodes, () => null)
    );
    const remap = SceneIdRemap.renewing(sources.flat());
    const outside = linksWithin(tree, templateId);
    const copies = sources.map(
      (nodes) => remap.prunedNodes(this.#localTransforms(nodes, target), outside)
    );

    return {
      templates: templateCopies.map(({ copy }) => copy),
      subtrees: this.#rooted(copies.map(({ copy }) => copy), target),
      lostLinks: [...templateCopies, ...copies].reduce((total, { lostLinks }) => total + lostLinks, 0),
      skippedInstances: [...placeable, ...templates].reduce((total, { skipped }) => total + skipped, 0)
    };
  }

  toJSON() {
    return {
      kind: NODES_TRANSFER_KIND,
      nodes: this.#tree.toJSON().nodes
    };
  }

  #rootIds(): string[] {
    return Array.from(this.#tree.scopedNodes(null))
      .filter(({ parentId }) => parentId === null)
      .map(({ id }) => id);
  }

  #placeable(
    rootId: string,
    templateId: string | null,
    target: PasteTarget
  ): PlaceableNodes {
    const left = new Set<string>();
    const nodes: SceneNodeView[] = [];
    let skipped = 0;
    for (const source of this.#tree.subtree(rootId)) {
      const node = CopiedNodes.#localized(source, target.sceneId);
      if (node.parentId !== null && left.has(node.parentId)) {
        left.add(node.id);
      }
      else if (CopiedNodes.#canPlace(node, templateId, target)) {
        nodes.push(node);
      }
      else {
        left.add(node.id);
        skipped++;
      }
    }

    return {
      nodes,
      skipped
    };
  }

  #localTransforms(
    nodes: readonly SceneNodeView[],
    target: PasteTarget
  ): readonly SceneNodeView[] {
    if (target.tree.nearestActor(target.parentId) === null) {
      return nodes;
    }

    const placed = CopiedNodes.#outerActors(this.#tree, nodes[0].id);

    return nodes.map((node) => (isPlainActor(node) && placed.has(node.id) ?
      {
        ...node,
        transform: target.toLocal(node.transform)
      } :
      node));
  }

  #rooted(
    subtrees: readonly SceneNodeJSON[][],
    { tree, parentId }: PasteTarget
  ): SceneNodeJSON[][] {
    const siblingNames = tree.childNames(parentId);

    return subtrees.map(([root, ...content]) => {
      if (isSceneTemplate(root)) {
        return [root, ...content];
      }

      const name = freeName(root.name, siblingNames);
      siblingNames.add(name);

      return [
        {
          ...root,
          name,
          parentId
        },
        ...content
      ];
    });
  }
}
