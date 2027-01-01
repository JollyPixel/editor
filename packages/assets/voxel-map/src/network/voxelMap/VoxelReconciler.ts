// Import Third-party Dependencies
import type { CommandReconciler } from "@jolly-pixel/network/client";
import {
  VOXEL_ABSENT,
  isVoxelObjectLayerCommand,
  type VoxelCommand,
  VoxelPatchBuilder,
  type PackedVoxel,
  type VoxelCoord,
  type VoxelDocument,
  type VoxelEditRecorder,
  type VoxelLayer,
  type VoxelLayerUpdate,
  type VoxelObjectLayerCommand
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type { VoxelMapNetworkCommand } from "./types.ts";
import {
  isVoxelCellCommand,
  narrowVoxelCellCommand,
  voxelCellKeys,
  voxelCellPositions,
  type VoxelCellCommand
} from "./VoxelCommandKeys.ts";

interface CellImage {
  readonly layerId: string;
  readonly position: VoxelCoord;
  readonly before: PackedVoxel;
  readonly beforePartner: PackedVoxel;
}

interface LayerImage {
  readonly name: string;
  readonly visible: boolean;
  readonly anchor: boolean;
  readonly compositing: VoxelLayer["compositing"];
  readonly properties: Record<string, unknown>;
  readonly rank: string;
  readonly position: VoxelCoord;
}

type ObjectReorder = Extract<VoxelObjectLayerCommand, { action: "object-reordered"; }>;

type VoxelInverse =
  | { readonly kind: "object-order"; readonly command: ObjectReorder; }
  | { readonly kind: "cells"; readonly cells: readonly CellImage[]; }
  | { readonly kind: "rank"; readonly layerId: string; readonly rank: string; }
  | {
    readonly kind: "options";
    readonly layerId: string;
    readonly options: VoxelLayerUpdate;
  }
  | {
    readonly kind: "position";
    readonly layerId: string;
    readonly position: VoxelCoord;
  }
  | { readonly kind: "remove"; readonly layerId: string; }
  | { readonly kind: "chunk-size"; readonly chunkSize: number; }
  | { readonly kind: "none"; };

interface WorldImage {
  readonly chunkSize: number;
  objectIds(layerName: string): readonly string[] | undefined;
  layer(layerId: string): LayerImage | undefined;
}

export class VoxelReconciler implements CommandReconciler<VoxelMapNetworkCommand> {
  #document: VoxelDocument;
  #inverses = new WeakMap<VoxelMapNetworkCommand, VoxelInverse>();
  #recorded: CellImage[] = [];
  #image: WorldImage;
  #recorder: VoxelEditRecorder = {
    record: (changes) => {
      for (const { layerId, position, before, beforePartner } of changes) {
        this.#recorded.push({
          layerId,
          position,
          before,
          beforePartner
        });
      }
    }
  };

  constructor(
    document: VoxelDocument
  ) {
    this.#document = document;
    this.#image = captureWorldImage(document);
    document.world.addRecorder(
      this.#recorder,
      { includeUnrecorded: true }
    );
  }

  keys(
    command: VoxelMapNetworkCommand
  ): readonly string[] | null {
    return isVoxelCellCommand(command)
      ? voxelCellKeys(command)
      : null;
  }

  narrow(
    command: VoxelMapNetworkCommand,
    keep: readonly number[]
  ): VoxelMapNetworkCommand | null {
    return isVoxelCellCommand(command) ?
      narrowVoxelCellCommand(command, keep) :
      null;
  }

  capture(
    command: VoxelMapNetworkCommand
  ): void {
    const inverse = isVoxelCellCommand(command) ||
      command.action === "layer-transformed" ?
      { kind: "cells" as const, cells: this.#recorded } :
      structuralInverse(command, this.#image);
    this.#remember(command, inverse);
  }

  observe(
    command?: VoxelCommand
  ): void {
    const objectIds = command === undefined || isVoxelObjectLayerCommand(command) ?
      captureObjectIds(this.#document) :
      this.#image.objectIds;

    this.#recorded = [];
    this.#image = captureWorldImage(this.#document, objectIds);
  }

  revert(
    pending: readonly VoxelMapNetworkCommand[]
  ): boolean {
    const inverses = pending.flatMap((command) => {
      const inverse = this.#inverses.get(command);

      return inverse === undefined ? [] : [inverse];
    });
    if (inverses.length < pending.length) {
      return false;
    }

    for (const inverse of inverses.reverse()) {
      this.#undo(inverse);
    }

    return true;
  }

  replay(
    command: VoxelMapNetworkCommand
  ): boolean {
    if (command.action === "world-replace") {
      this.#remember(command, { kind: "none" });

      return true;
    }

    const inverse = isVoxelCellCommand(command) ?
      { kind: "cells" as const, cells: this.#cellImages(command) } :
      structuralInverse(command, {
        chunkSize: this.#document.chunkSize,
        objectIds: (name) => this.#document.world.objectLayers.get(name)?.objects.map(
          (object) => object.id
        ),
        layer: (layerId) => {
          const layer = this.#document.world.findLayerById(layerId);

          return layer === undefined ? undefined : captureLayerImage(layer);
        }
      });
    const applied = this.#document.applyCommand(
      command,
      { origin: "replay" }
    );
    this.#remember(command, applied ? inverse : null);

    return applied;
  }

  dispose(): void {
    this.#document.world.removeRecorder(this.#recorder);
  }

  #remember(
    command: VoxelMapNetworkCommand,
    inverse: VoxelInverse | null
  ): void {
    if (inverse === null) {
      this.#inverses.delete(command);
    }
    else {
      this.#inverses.set(command, inverse);
    }
  }

  #cellImages(
    command: VoxelCellCommand
  ): CellImage[] {
    const layer = this.#document.world.findLayerById(command.layerId);

    return voxelCellPositions(command).map((position) => {
      return {
        layerId: command.layerId,
        position,
        before: layer?.packedAt(position) ?? VOXEL_ABSENT,
        beforePartner: layer?.partnerAt(position) ?? VOXEL_ABSENT
      };
    });
  }

  #undo(
    inverse: VoxelInverse
  ): void {
    const origin = { origin: "replay" } as const;
    switch (inverse.kind) {
      case "cells":
        this.#restoreCells(inverse.cells);
        break;
      case "object-order":
        this.#document.applyCommand(inverse.command, origin);
        break;
      case "rank":
        this.#document.applyCommand({
          action: "layer-moved",
          layerId: inverse.layerId,
          metadata: { rank: inverse.rank }
        }, origin);
        break;
      case "options":
        this.#document.applyCommand({
          action: "updated",
          layerId: inverse.layerId,
          metadata: { options: inverse.options }
        }, origin);
        break;
      case "position":
        this.#document.applyCommand({
          action: "position-updated",
          layerId: inverse.layerId,
          metadata: { position: inverse.position }
        }, origin);
        break;
      case "remove":
        this.#document.applyCommand({
          action: "removed",
          layerId: inverse.layerId,
          metadata: {}
        }, origin);
        break;
      case "chunk-size":
        this.#document.applyCommand({
          action: "world-rechunked",
          chunkSize: inverse.chunkSize
        }, origin);
        break;
      default:
        break;
    }
  }

  #restoreCells(
    images: readonly CellImage[]
  ): void {
    const patches = new Map<string, VoxelPatchBuilder>();
    for (let index = images.length - 1; index >= 0; index--) {
      const { layerId, position, before, beforePartner } = images[index];
      let patch = patches.get(layerId);
      if (patch === undefined) {
        patch = new VoxelPatchBuilder();
        patches.set(layerId, patch);
      }
      patch.push(position, before, beforePartner);
    }

    for (const [layerId, patch] of patches) {
      this.#document.applyCommand({
        action: "voxels-patched",
        layerId,
        metadata: patch.toPatch()
      }, { origin: "replay" });
    }
  }
}

function structuralInverse(
  command: VoxelMapNetworkCommand,
  before: WorldImage
): VoxelInverse | null {
  switch (command.action) {
    case "world-replace":
      return { kind: "none" };
    case "world-rechunked":
      return {
        kind: "chunk-size",
        chunkSize: before.chunkSize
      };
    case "added":
      return {
        kind: "remove",
        layerId: command.layerId
      };
    case "cloned":
      return {
        kind: "remove",
        layerId: command.metadata.cloneId
      };
    case "object-reordered": {
      const { layerName, metadata: { objectId } } = command;
      const ids = before.objectIds(layerName) ?? [];
      const index = ids.indexOf(objectId);
      if (index === -1 || ids.length < 2) {
        return null;
      }

      return {
        kind: "object-order",
        command: {
          action: "object-reordered",
          layerName,
          metadata: {
            objectId,
            targetId: index === 0 ? ids[1] : ids[index - 1],
            where: index === 0 ? "before" : "after"
          }
        }
      };
    }
    case "layer-moved":
    case "updated":
    case "position-updated": {
      const image = before.layer(command.layerId);
      if (image === undefined) {
        return null;
      }
      if (command.action === "layer-moved") {
        return {
          kind: "rank",
          layerId: command.layerId,
          rank: image.rank
        };
      }
      if (command.action === "position-updated") {
        return {
          kind: "position",
          layerId: command.layerId,
          position: image.position
        };
      }

      return {
        kind: "options",
        layerId: command.layerId,
        options: previousOptions(
          command.metadata.options,
          image
        )
      };
    }
    default:
      return null;
  }
}

function previousOptions(
  options: VoxelLayerUpdate,
  image: LayerImage
): VoxelLayerUpdate {
  const previous: VoxelLayerUpdate = {};
  if (options.name !== undefined) {
    previous.name = image.name;
  }
  if (options.visible !== undefined) {
    previous.visible = image.visible;
  }
  if (options.anchor !== undefined) {
    previous.anchor = image.anchor;
  }
  if (options.compositing !== undefined) {
    previous.compositing = image.compositing;
  }
  if (options.properties !== undefined) {
    previous.properties = structuredClone(image.properties);
  }

  return previous;
}

function captureLayerImage(
  layer: VoxelLayer
): LayerImage {
  return {
    name: layer.name,
    visible: layer.visible,
    anchor: layer.anchor,
    compositing: layer.compositing,
    properties: structuredClone(layer.properties),
    rank: layer.rank,
    position: { ...layer.position }
  };
}

function captureWorldImage(
  document: VoxelDocument,
  objectIds = captureObjectIds(document)
): WorldImage {
  const layers = new Map(
    document.world.layers().map(
      (layer) => [layer.id, captureLayerImage(layer)]
    )
  );

  return {
    chunkSize: document.chunkSize,
    objectIds,
    layer: (layerId) => layers.get(layerId)
  };
}

function captureObjectIds(
  document: VoxelDocument
): WorldImage["objectIds"] {
  const objectIds = new Map(
    Array.from(document.world.objectLayers, (layer) => [
      layer.name,
      layer.objects.map((object) => object.id)
    ] as const)
  );

  return (name) => objectIds.get(name);
}
