// Import Third-party Dependencies
import {
  isSceneFolder,
  isSceneInstance,
  isSceneTemplate,
  type SceneActorView,
  type SceneComponentView,
  type SceneFolderView,
  type SceneTreeReader
} from "@jolly-pixel/asset.scene/client";
import { Systems } from "@jolly-pixel/ecs";
import {
  resolveReparentMoves,
  type PeerMarks,
  type JollyReparentDetail,
  type TreeLock,
  type TreeNode
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { SceneAccess } from "../../access/SceneAccess.ts";
import {
  EMPTY_ACTOR_ICON,
  UNKNOWN_COMPONENT_MESSAGE,
  type AssetNaming,
  type SceneComponents
} from "../../components/SceneComponents.ts";
import type { ActorMove } from "../../editing/SceneActions.ts";
import type { SceneLiveView } from "../../editing/SceneEditing.ts";
import type { TemplateLibraries } from "../../scene/TemplateLibraries.ts";
import {
  actorAnchor,
  actorAnchorKey,
  type ActorAnchor
} from "../../state/AnchorPicks.ts";
import type { ComponentFocus } from "../../state/SelectionStore.ts";

// CONSTANTS
export const PREFAB_ICON = "actor-prefab";
export const FOLDER_ICON = "actor-folder";
export const TEMPLATE_ICON = "actor-template";
const kAnchorIcon = "actor-anchor";
const kMissingAnchor = "The anchor is gone from the asset; its actors sit at the parent's origin";
const kMissingTemplate = "The template is gone; the actor keeps only its own components and children";

type ActorAnchors = Pick<Systems.SceneAnchorsReader, "anchors">;
type LiveActors = ActorAnchors & Pick<SceneLiveView, "expandedActors" | "instanceComponents">;
type RowComponents = Pick<
  SceneComponents,
  "find" | "icon" | "summary" | "missingAsset"
>;

export interface RowSources {
  marks: PeerMarks<string>;
  components: RowComponents;
  naming: AssetNaming;
  loadable: Systems.LoadableAssets;
  live: LiveActors;
  access: Pick<SceneAccess, "can">;
  templates: Pick<TemplateLibraries, "status">;
  scope: string | null;
}

export interface ComponentMove {
  id: string;
  beforeId?: string;
}

export type HierarchyDrop =
  | { kind: "actors"; moves: ActorMove[]; }
  | { kind: "component"; move: ComponentMove; };

export type HierarchyRow =
  | { kind: "node"; id: string; folder: boolean; template: boolean; inner: boolean; locked: boolean; }
  | { kind: "component"; focus: ComponentFocus; inner: boolean; }
  | { kind: "anchor"; anchor: ActorAnchor; inner: boolean; };

type RowLocks = Pick<SceneTreeReader, "isLocked" | "holdsLock">;

interface NodeSection {
  components: TreeNode[];
  loose: TreeNode[];
  actors: TreeNode[];
  closed: boolean;
}

export class HierarchyRows {
  static readonly EMPTY = new HierarchyRows();

  static anchorRowId(
    row: ActorAnchor
  ): string {
    return `anchor:${actorAnchorKey(row)}`;
  }

  static componentRowId(
    componentId: string
  ): string {
    return `component:${componentId}`;
  }

  static read(
    tree: Pick<SceneTreeReader, "scopedNodes" | "canContain" | "isLocked" | "holdsLock">,
    sources: RowSources
  ): HierarchyRows {
    const rows = new HierarchyRows();
    for (const node of tree.scopedNodes(sources.scope)) {
      if (isSceneFolder(node)) {
        rows.#addFolder(tree, node, sources);
        continue;
      }

      rows.#add(tree, withInstanceComponents(node, sources), !tree.canContain(node.id), sources);
      if (isSceneInstance(node)) {
        for (const inner of sources.live.expandedActors(node.id)) {
          rows.#add(tree, inner, true, sources);
        }
      }
    }
    rows.#seal();

    return rows;
  }

  readonly roots: TreeNode[] = [];

  #nodes = new Map<string, TreeNode>();
  #parents = new Map<string, string>();
  #sections = new Map<string, NodeSection>();
  #rows = new Map<string, HierarchyRow>();

  row(
    id: string
  ): HierarchyRow | null {
    return this.#rows.get(id) ?? null;
  }

  ids(): IterableIterator<string> {
    return this.#nodes.keys();
  }

  * branchIds(): IterableIterator<string> {
    for (const [id, node] of this.#nodes) {
      if (node.children !== undefined) {
        yield id;
      }
    }
  }

  * ancestorIds(
    id: string
  ): IterableIterator<string> {
    for (
      let parentId = this.#parents.get(id);
      parentId !== undefined;
      parentId = this.#parents.get(parentId)
    ) {
      yield parentId;
    }
  }

  accepts(
    detail: JollyReparentDetail
  ): boolean {
    return this.#dragsComponent(detail) ?
      this.#componentMove(detail) !== null :
      this.#acceptsActors(detail);
  }

  drop(
    detail: JollyReparentDetail
  ): HierarchyDrop | null {
    if (this.#dragsComponent(detail)) {
      const move = this.#componentMove(detail);

      return move === null ? null : {
        kind: "component",
        move
      };
    }

    const moves = resolveReparentMoves({
      nodes: this.roots,
      ...detail,
      accept: (candidate) => this.#acceptsActors(candidate)
    }).map(({ id, parentId, beforeId }): ActorMove => {
      const row = parentId === null ? null : this.#anchor(parentId);

      return {
        id,
        parentId: row?.ownerId ?? parentId,
        ...row === null ? {} : { anchor: row.anchor },
        ...beforeId === undefined ? {} : { beforeId }
      };
    });

    return moves.length === 0 ? null : {
      kind: "actors",
      moves
    };
  }

  #dragsComponent(
    detail: JollyReparentDetail
  ): boolean {
    return detail.movedIds.some((id) => this.#rows.get(id)?.kind === "component");
  }

  #acceptsActors(
    detail: JollyReparentDetail
  ): boolean {
    const target = this.#rows.get(detail.targetId);
    const moved = detail.movedIds.map((id) => this.#rows.get(id));
    if (
      target?.inner === true ||
      target?.kind === "component" ||
      moved.some((row) => row?.kind !== "node" || row.inner || row.locked)
    ) {
      return false;
    }
    if (target?.kind === "anchor") {
      return detail.where === "inside" &&
        moved.every((row) => row?.kind === "node" && !row.folder);
    }
    if (target?.kind === "node" && target.template && detail.where !== "inside") {
      return false;
    }

    return detail.where !== "inside" ||
      this.#sections.get(detail.targetId)?.closed !== true;
  }

  #componentMove(
    detail: JollyReparentDetail
  ): ComponentMove | null {
    const { movedIds: [movedId, ...others], targetId, where } = detail;
    const moved = movedId === undefined ? null : this.#component(movedId);
    const target = this.#component(targetId);
    if (
      moved === null ||
      others.length > 0 ||
      target === null ||
      where === "inside" ||
      moved.ownerId !== target.ownerId ||
      moved.componentId === target.componentId ||
      this.#rows.get(targetId)?.inner === true
    ) {
      return null;
    }

    const order = this.#componentIds(moved.ownerId);
    const rest = order.filter((id) => id !== moved.componentId);
    const beforeId = where === "above" ?
      target.componentId :
      rest[rest.indexOf(target.componentId) + 1];
    if (beforeId === order[order.indexOf(moved.componentId) + 1]) {
      return null;
    }

    return beforeId === undefined ?
      { id: moved.componentId } :
      {
        id: moved.componentId,
        beforeId
      };
  }

  #componentIds(
    ownerId: string
  ): string[] {
    const nodes = this.#sections.get(ownerId)?.components ?? [];

    return nodes.flatMap(({ id }) => this.#component(id)?.componentId ?? []);
  }

  #component(
    id: string
  ): ComponentFocus | null {
    const row = this.#rows.get(id);

    return row?.kind === "component" ? row.focus : null;
  }

  #anchor(
    id: string
  ): ActorAnchor | null {
    const row = this.#rows.get(id);

    return row?.kind === "anchor" ? row.anchor : null;
  }

  #add(
    locks: RowLocks,
    actor: SceneActorView,
    closed: boolean,
    sources: RowSources
  ): void {
    const badges = sources.marks.badges(actor.id);
    const inner = isInner(actor.id);
    const lock = rowLock(locks, actor.id);
    const node: TreeNode = {
      id: actor.id,
      label: actor.name,
      icon: actorIcon(actor),
      visible: actor.visible,
      ...inner ? {} : { locked: lock },
      renamable: sources.access.can("hierarchy", actor.id),
      ...badges.length > 0 ? { badges } : {}
    };
    if (actor.template !== undefined && sources.templates.status(actor.template) === "missing") {
      node.warning = kMissingTemplate;
    }
    const missing = actor.components.filter(
      (component) => sources.components.missingAsset(
        component,
        sources.loadable
      ) !== null
    ).length;
    if (missing > 0) {
      node.warning ??= missing === 1 ?
        "A component's asset is gone; the game skips it." :
        `${missing} components have assets that are gone; the game skips them.`;
    }
    const components = actor.components.map(
      (component) => this.#componentNode(actor.id, component, sources)
    );
    numberTwins(components);
    const section: NodeSection = {
      components,
      loose: [],
      actors: [],
      closed
    };
    this.#nodes.set(actor.id, node);
    this.#sections.set(actor.id, section);
    this.#rows.set(actor.id, {
      kind: "node",
      id: actor.id,
      folder: false,
      template: isSceneTemplate(actor),
      inner,
      locked: lock !== false
    });
    for (const { component, anchor } of sources.live.anchors(actor.id)) {
      this.#anchorNode(actorAnchor(actor.id, { component, key: anchor.key }), anchor);
    }

    if (actor.anchor === undefined || actor.parentId === null) {
      this.#attach(node, actor.parentId);

      return;
    }

    const row = actorAnchor(actor.parentId, actor.anchor);
    const rowId = HierarchyRows.anchorRowId(row);
    const rowNode = this.#nodes.get(rowId) ?? this.#anchorNode(row, null);
    this.#parents.set(actor.id, rowId);
    (rowNode.children ??= []).push(node);
  }

  #addFolder(
    locks: RowLocks,
    folder: SceneFolderView,
    { marks, access }: Pick<RowSources, "marks" | "access">
  ): void {
    const badges = marks.badges(folder.id);
    const lock = rowLock(locks, folder.id);
    const node: TreeNode = {
      id: folder.id,
      label: folder.name,
      icon: FOLDER_ICON,
      visible: folder.visible,
      locked: lock,
      renamable: access.can("hierarchy", folder.id),
      ...badges.length > 0 ? { badges } : {}
    };
    this.#nodes.set(folder.id, node);
    this.#rows.set(folder.id, {
      kind: "node",
      id: folder.id,
      folder: true,
      template: false,
      inner: false,
      locked: lock !== false
    });
    this.#sections.set(folder.id, {
      components: [],
      loose: [],
      actors: [],
      closed: false
    });
    this.#attach(node, folder.parentId);
  }

  #attach(
    node: TreeNode,
    parentId: string | null
  ): void {
    const parent = parentId === null ? undefined : this.#sections.get(parentId);
    if (parentId === null || parent === undefined) {
      this.roots.push(node);

      return;
    }

    this.#parents.set(node.id, parentId);
    parent.actors.push(node);
  }

  #componentNode(
    ownerId: string,
    component: SceneComponentView,
    { components, naming, loadable }: RowSources
  ): TreeNode {
    const id = HierarchyRows.componentRowId(component.id);
    const { label, detail } = components.summary(component, naming);
    const warning = componentWarning(component, { components, loadable });
    const node: TreeNode = {
      id,
      label,
      icon: components.icon(component.type),
      renamable: false,
      ...detail === undefined ? {} : { detail },
      ...warning === null ? {} : { warning }
    };
    this.#nodes.set(id, node);
    this.#parents.set(id, ownerId);
    this.#rows.set(id, {
      kind: "component",
      focus: {
        ownerId,
        componentId: component.id
      },
      inner: isInner(component.id)
    });

    return node;
  }

  #anchorNode(
    row: ActorAnchor,
    found: Systems.ComponentAnchor | null
  ): TreeNode {
    const node = anchorNode(row, found);
    const componentRowId = HierarchyRows.componentRowId(row.anchor.component);
    const component = this.#nodes.get(componentRowId);
    this.#nodes.set(node.id, node);
    this.#rows.set(node.id, {
      kind: "anchor",
      anchor: row,
      inner: isInner(row.ownerId)
    });
    if (component === undefined) {
      this.#parents.set(node.id, row.ownerId);
      this.#sections.get(row.ownerId)?.loose.push(node);
    }
    else {
      this.#parents.set(node.id, componentRowId);
      (component.children ??= []).push(node);
    }

    return node;
  }

  #seal(): void {
    for (const [id, { components, loose, actors }] of this.#sections) {
      const children = [...components, ...loose, ...actors];
      const node = this.#nodes.get(id);
      if (node !== undefined && children.length > 0) {
        node.children = children;
      }
    }
  }
}

function rowLock(
  locks: RowLocks,
  id: string
): TreeLock {
  if (locks.holdsLock(id)) {
    return true;
  }

  return locks.isLocked(id) ? "inherited" : false;
}

function numberTwins(
  nodes: readonly TreeNode[]
): void {
  const twins = Map.groupBy(
    nodes,
    ({ label, detail = "" }) => `${label}\u0000${detail}`
  );
  for (const group of twins.values()) {
    if (group.length < 2) {
      continue;
    }

    for (const [index, node] of group.entries()) {
      const rank = `#${index + 1}`;
      node.detail = node.detail === undefined ? rank : `${node.detail} ${rank}`;
    }
  }
}

function componentWarning(
  component: SceneComponentView,
  sources: Pick<RowSources, "components" | "loadable">
): string | null {
  if (sources.components.find(component.type) === undefined) {
    return UNKNOWN_COMPONENT_MESSAGE;
  }

  const slot = sources.components.missingAsset(component, sources.loadable);

  return slot === null ?
    null :
    `Its "${slot}" asset is gone or of another kind. ` +
    "Pick another one in the inspector; the game skips this component.";
}

function anchorNode(
  row: ActorAnchor,
  found: Systems.ComponentAnchor | null
): TreeNode {
  const id = HierarchyRows.anchorRowId(row);

  return found === null ?
    {
      id,
      label: "Missing anchor",
      icon: kAnchorIcon,
      renamable: false,
      warning: kMissingAnchor
    } :
    {
      id,
      label: found.label,
      icon: kAnchorIcon,
      detail: found.kind,
      renamable: false
    };
}

function withInstanceComponents(
  actor: SceneActorView,
  { live }: Pick<RowSources, "live">
): SceneActorView {
  if (actor.template === undefined) {
    return actor;
  }

  return {
    ...actor,
    components: [...live.instanceComponents(actor.id), ...actor.components]
  };
}

function actorIcon(
  actor: SceneActorView
): string {
  if (actor.prefab !== undefined) {
    return PREFAB_ICON;
  }

  return actor.template !== undefined || isSceneTemplate(actor) ? TEMPLATE_ICON : EMPTY_ACTOR_ICON;
}

function isInner(
  ownerId: string
): boolean {
  return Systems.InstancePath.parse(ownerId) !== null;
}
