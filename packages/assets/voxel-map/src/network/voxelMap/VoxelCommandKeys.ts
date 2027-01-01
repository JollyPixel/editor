// Import Third-party Dependencies
import {
  pickVoxelPatch,
  voxelPatchPositions,
  type VoxelCoord,
  type VoxelLayerCommand
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type { VoxelMapNetworkCommand } from "./types.ts";

type KeyedCommand = VoxelLayerCommand | VoxelMapNetworkCommand;

export type VoxelCellCommand = Extract<
  KeyedCommand,
  { action: "voxels-patched"; }
>;

export function voxelKey(
  layerId: string,
  position: { x: number; y: number; z: number; }
): string {
  const { x, y, z } = position;

  return `${layerId}:${x},${y},${z}`;
}

export function isVoxelCellCommand<TCommand extends KeyedCommand>(
  command: TCommand
): command is Extract<TCommand, VoxelCellCommand> {
  return command.action === "voxels-patched";
}

export function voxelCellPositions(
  command: VoxelCellCommand
): VoxelCoord[] {
  return Array.from(voxelPatchPositions(command.metadata));
}

export function voxelCellKeys(
  command: VoxelCellCommand
): string[] {
  return voxelCellPositions(command).map(
    (position) => voxelKey(command.layerId, position)
  );
}

export function voxelCommandKey(
  command: KeyedCommand
): string | null {
  switch (command.action) {
    case "layer-moved":
      return `layer-order:${command.layerId}`;
    case "object-reordered":
      return `object-order:${command.metadata.objectId}`;
    case "object-added":
      return `object:${command.metadata.object.id}`;
    case "object-removed":
    case "object-updated":
    case "object-moved":
      return `object:${command.metadata.objectId}`;
    case "template-defined":
      return `template:${command.template.id}`;
    case "template-updated":
    case "template-removed":
      return `template:${command.templateId}`;
    case "blockset-added":
      return `blockset:${command.blockset.id}`;
    case "blockset-removed":
      return `blockset:${command.blocksetId}`;
    case "world-rechunked":
      return "chunk-size";
    default:
      return null;
  }
}

export function voxelCommandKeys(
  command: KeyedCommand
): string[] {
  if (isVoxelCellCommand(command)) {
    return voxelCellKeys(command);
  }

  const key = voxelCommandKey(command);

  return key === null ? [] : [key];
}

export function narrowVoxelCellCommand<TCommand extends VoxelCellCommand>(
  command: TCommand,
  keep: readonly number[]
): TCommand {
  return {
    ...command,
    metadata: pickVoxelPatch(command.metadata, keep)
  };
}
