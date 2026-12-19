// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import {
  randomId,
  withBefore
} from "@jolly-pixel/asset.common";
import {
  CommandDocument,
  type CommandChange,
  type HistoryKeys
} from "@jolly-pixel/history";

// Import Internal Dependencies
import { ModelTree, type ModelTreeReader } from "./ModelTree.ts";
import { BlockNode } from "./nodes/BlockNode.ts";
import { MaterialSurface } from "./materials/MaterialSurface.ts";
import {
  captureModelImage,
  invertModelCommand
} from "./command/modelCommands.ts";
import {
  restoreModelImages,
  type EntryOrder,
  type ModelImage,
  type ModelImages
} from "./command/modelImages.ts";
import { modelHistoryKeys } from "./history/modelHistoryKeys.ts";
import type { ReferenceImageJSON } from "./reference/ReferenceImage.ts";
import type {
  BlockShapeJSON,
  BlockTransformJSON,
  FolderNodeJSON,
  MaterialSurfaceJSON,
  MaterialSurfacePatchJSON,
  MirrorAxes,
  NodeTransformJSON,
  UVLayoutData,
  VoxelModelCommand,
  VoxelModelSnapshot
} from "./types.ts";

export type {
  EntryOrder,
  ModelImage,
  ModelImages
};

export type ModelChange = CommandChange<VoxelModelCommand, ModelImage>;

export interface AddFolderOptions {
  id?: string;
  name: string;
  parentId?: string | null;
  /**
   * The sibling to land before; last when omitted.
   */
  beforeId?: string;
}

export interface AddBlockOptions extends AddFolderOptions {
  transform?: BlockTransformJSON;
  shape?: BlockShapeJSON;
  flipAxes?: MirrorAxes;
  uv?: UVLayoutData;
  materialId?: string;
}

export interface AddMaterialOptions extends AddFolderOptions {
  surface?: MaterialSurfaceJSON;
}

export interface LinkAnimationSetOptions {
  /**
   * Makes the model the only user of the set.
   */
  own?: boolean;
}

export interface TransformBlockOptions {
  flipAxes?: MirrorAxes;
  /**
   * The UV net that follows the new size.
   */
  uv?: UVLayoutData;
}

export interface RemoveMaterialOptions {
  /**
   * Removes only the folder and lifts its entries into its place.
   */
  keepContents?: boolean;
}

export interface MoveOptions {
  transforms?: Iterable<NodeTransformJSON>;
  /**
   * The sibling to land before; last when omitted.
   */
  beforeId?: string;
}

export class ModelDocument extends CommandDocument<
  VoxelModelCommand,
  VoxelModelSnapshot,
  ModelImage
> {
  readonly tree: ModelTreeReader;
  readonly historyKeys: HistoryKeys<VoxelModelCommand, ModelImage>;

  constructor() {
    const tree = new ModelTree();
    super({
      accepts: (command) => tree.accepts(command),
      placeable: (command) => tree.placeable(command),
      apply: (command) => tree.apply(command),
      load: (snapshot) => tree.load(snapshot),
      captureImage: (command) => captureModelImage(tree, command),
      invert: (command) => invertModelCommand(tree, command),
      restored: (images) => restoreModelImages(tree, images)
    });
    this.tree = tree;
    this.historyKeys = modelHistoryKeys(tree);
  }

  addBlock(
    options: AddBlockOptions
  ): string | null {
    const {
      beforeId,
      ...block
    } = options;
    const node = BlockNode.create(block);

    return this.#added(node.id, {
      action: "node-added",
      node,
      ...withBefore(beforeId)
    });
  }

  addFolder(
    options: AddFolderOptions
  ): string | null {
    const node = folderEntry(options);

    return this.#added(node.id, {
      action: "node-added",
      node,
      ...withBefore(options.beforeId)
    });
  }

  remove(
    id: string
  ): boolean {
    return this.commit({
      action: "node-removed",
      id
    });
  }

  rename(
    id: string,
    name: string
  ): boolean {
    return this.commit({
      action: "node-renamed",
      id,
      name
    });
  }

  move(
    id: string,
    parentId: string | null,
    options: MoveOptions = {}
  ): boolean {
    const {
      transforms = [],
      beforeId
    } = options;

    return this.commit({
      action: "node-moved",
      id,
      parentId,
      transforms: [...transforms],
      ...withBefore(beforeId)
    });
  }

  transform(
    id: string,
    transform: BlockTransformJSON,
    options: TransformBlockOptions = {}
  ): boolean {
    const { flipAxes, uv } = options;

    return this.commit({
      action: "node-transformed",
      id,
      transform,
      ...flipAxes === undefined ? {} : { flipAxes },
      ...uv === undefined ? {} : { uv }
    });
  }

  lock(
    id: string,
    locked: boolean
  ): boolean {
    return this.commit({
      action: "node-lock-changed",
      id,
      locked
    });
  }

  updateUv(
    id: string,
    uv: UVLayoutData
  ): boolean {
    return this.commit({
      action: "node-uv-changed",
      id,
      uv
    });
  }

  updateShape(
    id: string,
    shape: BlockShapeJSON,
    uv: UVLayoutData
  ): boolean {
    return this.commit({
      action: "node-shape-changed",
      id,
      shape,
      uv
    });
  }

  assignMaterial(
    id: string,
    materialId: string | null
  ): boolean {
    return this.commit({
      action: "node-material-changed",
      id,
      materialId
    });
  }

  addMaterial(
    options: AddMaterialOptions
  ): string | null {
    const { surface = MaterialSurface.create() } = options;
    const material = {
      ...folderEntry(options),
      kind: "material" as const,
      surface
    };

    return this.#added(material.id, {
      action: "material-added",
      material,
      ...withBefore(options.beforeId)
    });
  }

  addMaterialFolder(
    options: AddFolderOptions
  ): string | null {
    const folder = folderEntry(options);

    return this.#added(folder.id, {
      action: "material-folder-added",
      folder,
      ...withBefore(options.beforeId)
    });
  }

  moveMaterial(
    id: string,
    parentId: string | null,
    beforeId?: string
  ): boolean {
    return this.commit({
      action: "material-moved",
      id,
      parentId,
      ...withBefore(beforeId)
    });
  }

  removeMaterial(
    id: string,
    options: RemoveMaterialOptions = {}
  ): boolean {
    return this.commit({
      action: "material-removed",
      id,
      ...(options.keepContents === true ? { keepContents: true } : {})
    });
  }

  renameMaterial(
    id: string,
    name: string
  ): boolean {
    return this.commit({
      action: "material-renamed",
      id,
      name
    });
  }

  changeMaterial(
    id: string,
    surface: MaterialSurfacePatchJSON
  ): boolean {
    return this.commit({
      action: "material-changed",
      id,
      surface
    });
  }

  linkAnimationSet(
    reference: AssetReferenceData,
    options: LinkAnimationSetOptions = {}
  ): boolean {
    return this.commit({
      action: "animation-set-linked",
      link: {
        id: reference.id,
        kind: reference.kind,
        bindings: [],
        ...options.own ? { own: true } : {}
      }
    });
  }

  shareAnimationSet(
    id: string
  ): boolean {
    return this.commit({
      action: "animation-set-owned",
      id,
      own: false
    });
  }

  unlinkAnimationSet(
    id: string
  ): boolean {
    return this.commit({
      action: "animation-set-unlinked",
      id
    });
  }

  remapAnimationTrack(
    id: string,
    path: string,
    target: string | null
  ): boolean {
    return this.commit({
      action: "animation-binding-changed",
      id,
      path,
      target
    });
  }

  clearAnimationTrackRemap(
    id: string,
    path: string
  ): boolean {
    return this.commit({
      action: "animation-binding-cleared",
      id,
      path
    });
  }

  changeReferenceImage(
    image: ReferenceImageJSON | null
  ): boolean {
    return this.commit({
      action: "reference-image-changed",
      image
    });
  }

  #added(
    id: string,
    command: VoxelModelCommand
  ): string | null {
    return this.commit(command) ? id : null;
  }
}

function folderEntry(
  options: AddFolderOptions
): FolderNodeJSON {
  return {
    kind: "folder",
    id: options.id ?? randomId(),
    parentId: options.parentId ?? null,
    name: options.name
  };
}
