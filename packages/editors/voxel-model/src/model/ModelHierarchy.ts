// Import Third-party Dependencies
import type { Vec2 } from "@jolly-pixel/pixel-draw.renderer";
import {
  BlockFlip,
  BlockShape,
  BlockTransform,
  BlockNet,
  type AddFolderOptions,
  type BlockShapeJSON,
  type BlockTransformJSON,
  type MirrorAxes,
  type ModelDocument,
  type ModelNodeJSON,
  type NodeTransformJSON
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  buildHierarchyNodes,
  type HierarchyNode
} from "./hierarchyNodes.ts";
import { blockNameTakenMessage } from "./nodeNames.ts";
import type { ModelAccessSource } from "../access/ModelAccess.ts";

export interface BlockPoses {
  under(
    uuid: string,
    parentUuid: string | null
  ): BlockTransformJSON;
  mirror(
    uuids: Iterable<string>,
    axes: MirrorAxes
  ): NodeTransformJSON[];
  centeredOn(
    uuid: string,
    shape: BlockShapeJSON
  ): BlockTransformJSON;
}

export interface HierarchyRecorder {
  record<T>(label: string | null, edit: () => T): T;
}

export interface BlockLocks {
  lockedBy(uuid: string): object | null;
}

export interface ModelHierarchyOptions {
  document: ModelDocument;
  edits: HierarchyRecorder;
  textureSize(): Vec2;
  poses: BlockPoses;
  access: ModelAccessSource;
  locks: BlockLocks;
}

export interface DuplicateOptions {
  name: string;
  includeChildren: boolean;
  mirrorAxes: MirrorAxes;
}

export interface NodeMove {
  id: string;
  parentId: string | null;
  beforeId?: string;
}

export interface RemoveOptions {
  withChildren: boolean;
}

export class ModelHierarchy {
  #document: ModelDocument;
  #edits: HierarchyRecorder;
  #textureSize: () => Vec2;
  #poses: BlockPoses;
  #access: ModelAccessSource;
  #locks: BlockLocks;

  constructor(
    options: ModelHierarchyOptions
  ) {
    this.#document = options.document;
    this.#edits = options.edits;
    this.#textureSize = options.textureSize;
    this.#poses = options.poses;
    this.#access = options.access;
    this.#locks = options.locks;
  }

  get editable(): boolean {
    return this.#access.current.has("hierarchy");
  }

  canTransform(
    id: string
  ): boolean {
    return this.#access.current.has("transforms") &&
      this.#document.tree.nodes.block(id) !== undefined &&
      !this.isLocked(id) &&
      this.#locks.lockedBy(id) === null;
  }

  isLocked(
    id: string
  ): boolean {
    return this.#document.tree.nodes.isLocked(id);
  }

  canRemove(
    id: string,
    options: RemoveOptions
  ): boolean {
    const { nodes } = this.#document.tree;

    return this.editable &&
      nodes.has(id) &&
      !this.isLocked(id) &&
      !(options.withChildren && nodes.subtreeFrom(id).some((node) => nodes.holdsLock(node.id)));
  }

  lock(
    id: string,
    locked: boolean
  ): boolean {
    const { nodes } = this.#document.tree;
    if (
      !nodes.has(id) ||
      !this.editable ||
      nodes.holdsLock(id) === locked
    ) {
      return false;
    }

    return this.#edits.record(null, () => this.#document.lock(id, locked));
  }

  nodes(): HierarchyNode[] {
    return buildHierarchyNodes(this.#document.tree);
  }

  isFolder(
    id: string
  ): boolean {
    return this.#document.tree.nodes.get(id)?.kind === "folder";
  }

  blockNameError(
    name: string,
    parentId: string | null,
    exceptId?: string
  ): string | null {
    const { tree } = this.#document;

    return tree.nodes.blockNamesUnder(parentId, exceptId).has(name) ?
      blockNameTakenMessage(tree, parentId, name.trim()) :
      null;
  }

  renameError(
    id: string,
    name: string
  ): string | null {
    const node = this.#document.tree.nodes.get(id);

    return node?.kind === "block" ?
      this.blockNameError(name, node.parentId, id) :
      null;
  }

  createBlock(
    name: string,
    parentId: string | null,
    shape: BlockShapeJSON = BlockShape.box
  ): string | null {
    if (!this.editable) {
      return null;
    }
    const space = BlockNet.spaceAround(this.#textureSize(), this.#document.tree.nodes.blocks());

    return this.#document.addBlock({
      name,
      parentId,
      transform: BlockTransform.centered(shape),
      shape,
      uv: BlockNet.next(space, shape)
    });
  }

  reshape(
    id: string,
    shape: BlockShapeJSON
  ): boolean {
    const { tree } = this.#document;
    const block = tree.nodes.block(id);
    if (
      !this.canTransform(id) ||
      block === undefined ||
      BlockShape.same(block.shape, shape)
    ) {
      return false;
    }

    const others = BlockNet.spaceAround(this.#textureSize(), tree.nodes.blocks(), id);
    const { transform, flipAxes } = block;
    const pivot = BlockTransform.isCentered(transform, block.shape, flipAxes) &&
      !BlockTransform.isCentered(transform, shape, flipAxes) ?
      this.#poses.centeredOn(id, shape) :
      null;

    return this.#edits.record(`Set shape of ${block.name}`, () => {
      const reshaped = this.#document.updateShape(
        id,
        shape,
        BlockNet.reshaped(block.uv, block.shape, shape, others)
      );
      if (reshaped && pivot !== null) {
        this.#document.transform(id, pivot);
      }

      return reshaped;
    });
  }

  transform(
    id: string,
    transform: BlockTransformJSON
  ): boolean {
    const { nodes } = this.#document.tree;
    const block = nodes.block(id);
    if (block === undefined || !this.canTransform(id)) {
      return false;
    }

    const uv = BlockNet.resized(
      block.uv,
      block.transform.size,
      transform.size,
      BlockNet.spaceAround(this.#textureSize(), nodes.blocks(), id)
    );

    return this.#edits.record(null, () => this.#document.transform(
      id,
      transform,
      uv === block.uv ? {} : { uv }
    ));
  }

  canCenterPivot(
    id: string
  ): boolean {
    const block = this.#document.tree.nodes.block(id);

    return this.canTransform(id) &&
      block !== undefined &&
      !BlockTransform.isCentered(block.transform, block.shape, block.flipAxes);
  }

  centerPivot(
    id: string
  ): boolean {
    const block = this.#document.tree.nodes.block(id);
    if (block === undefined || !this.canCenterPivot(id)) {
      return false;
    }

    return this.#edits.record(`Center pivot of ${block.name}`, () => this.#document.transform(
      id,
      this.#poses.centeredOn(id, block.shape)
    ));
  }

  createFolder(
    name: string,
    parentId: string | null
  ): string | null {
    if (!this.editable) {
      return null;
    }

    return this.#document.addFolder({
      name,
      parentId
    });
  }

  rename(
    id: string,
    name: string
  ): void {
    if (this.editable) {
      this.#edits.record(null, () => this.#document.rename(id, name));
    }
  }

  move(
    id: string,
    parentId: string | null,
    beforeId?: string
  ): void {
    if (this.editable && !this.isLocked(id)) {
      this.#relocate(id, parentId, beforeId);
    }
  }

  #relocate(
    id: string,
    parentId: string | null,
    beforeId?: string
  ): void {
    const { tree } = this.#document;
    const parentUuid = tree.nodes.findEnclosingBlock(parentId);
    const transforms = this.#blocksCarriedBy(id)
      .filter((uuid) => tree.nodes.findTransformParent(uuid) !== parentUuid)
      .map((uuid) => {
        return {
          id: uuid,
          transform: this.#poses.under(uuid, parentUuid)
        };
      });

    this.#edits.record(null, () => this.#document.move(id, parentId, {
      transforms,
      beforeId
    }));
  }

  moveAll(
    moves: readonly NodeMove[]
  ): void {
    if (!this.editable) {
      return;
    }

    const movable = moves.filter(({ id }) => !this.isLocked(id));
    const label = movable.length > 1 ? `Move ${movable.length} nodes` : null;
    this.#edits.record(label, () => {
      for (const { id, parentId, beforeId } of movable) {
        this.#relocate(id, parentId, beforeId);
      }
    });
  }

  duplicate(
    sourceId: string,
    options: DuplicateOptions
  ): string | null {
    const source = this.#document.tree.nodes.get(sourceId);
    const { mirrorAxes } = options;
    if (
      source === undefined ||
      !this.editable ||
      (BlockFlip.isMirrored(mirrorAxes) && !this.#access.current.has("transforms"))
    ) {
      return null;
    }

    return this.#edits.record(`Duplicate ${source.name}`, () => {
      const duplicatedUuids: string[] = [];
      const duplicateId = this.#duplicateNode(
        source,
        {
          name: options.name,
          parentId: source.parentId,
          beforeId: this.#document.tree.nodes.findNextSibling(source.id)
        },
        options,
        duplicatedUuids
      );

      if (
        duplicateId !== null &&
        BlockFlip.isMirrored(mirrorAxes)
      ) {
        for (const { id, transform } of this.#poses.mirror(duplicatedUuids, mirrorAxes)) {
          this.#document.transform(id, transform);
        }
      }

      return duplicateId;
    });
  }

  remove(
    id: string,
    options: RemoveOptions
  ): boolean {
    const { tree } = this.#document;
    const node = tree.nodes.get(id);
    if (node === undefined || !this.canRemove(id, options)) {
      return false;
    }

    return this.#edits.record(`Delete ${node.name}`, () => {
      if (!options.withChildren) {
        for (const child of tree.nodes.listChildren(id)) {
          this.#relocate(child.id, node.parentId, id);
        }
      }

      return this.#document.remove(id);
    });
  }

  #blocksCarriedBy(
    id: string
  ): string[] {
    const { tree } = this.#document;
    const node = tree.nodes.get(id);
    if (node === undefined) {
      return [];
    }
    if (node.kind === "block") {
      return [node.id];
    }

    return tree.nodes.listChildren(id).flatMap(
      (child) => this.#blocksCarriedBy(child.id)
    );
  }

  #duplicateNode(
    node: ModelNodeJSON,
    copy: AddFolderOptions,
    options: Omit<DuplicateOptions, "name">,
    duplicatedUuids: string[]
  ): string | null {
    const children = options.includeChildren ?
      this.#document.tree.nodes.listChildren(node.id) :
      [];
    const duplicateId = node.kind === "folder" ?
      this.#document.addFolder(copy) :
      this.#document.addBlock({
        ...copy,
        name: this.#document.tree.nodes.blockNamesUnder(copy.parentId ?? null).free(copy.name),
        transform: node.transform,
        shape: node.shape,
        flipAxes: BlockFlip.combine(node.flipAxes, options.mirrorAxes),
        uv: node.uv,
        materialId: node.materialId
      });
    if (duplicateId === null) {
      return null;
    }

    if (node.kind === "block") {
      duplicatedUuids.push(duplicateId);
    }
    for (const child of children) {
      this.#duplicateNode(
        child,
        {
          name: child.name,
          parentId: duplicateId
        },
        options,
        duplicatedUuids
      );
    }

    return duplicateId;
  }
}
