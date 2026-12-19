// Import Third-party Dependencies
import type {
  HistoryGuard,
  HistoryKeys,
  HistoryRegistration
} from "@jolly-pixel/history";
import {
  VOXEL_ABSENT,
  voxelPatchPositions,
  voxelPatchWrites,
  VoxelPatchBuilder,
  type VoxelPatchWrite,
  type VoxelWorld,
  type VoxelWorldCommand
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type { VoxelEdits } from "./VoxelEdits.ts";
import {
  VoxelKeySet,
  type VoxelKeyCell
} from "./VoxelKeySet.ts";

// CONSTANTS
const kDefaultId = "voxels";
const kLabel = "Edit voxels";

export interface VoxelHistoryRegistrationOptions<TScope extends string> {
  /**
   * @default "voxels"
   */
  id?: string;
  scope: TScope;
}

export function voxelHistoryRegistration<TScope extends string>(
  edits: VoxelEdits,
  options: VoxelHistoryRegistrationOptions<TScope>
): HistoryRegistration<TScope, VoxelWorldCommand, null, VoxelKeySet, Int32Array> {
  const { id = kDefaultId, scope } = options;

  return {
    id,
    document: edits,
    keys: voxelHistoryKeys(edits.world),
    resolveScope: () => scope,
    label: () => kLabel,
    compact: compactVoxelPatches
  };
}

export function voxelHistoryKeys(
  world: VoxelWorld
): HistoryKeys<VoxelWorldCommand, null, VoxelKeySet, Int32Array> {
  return {
    written(change) {
      const { command, origin } = change;
      switch (command.action) {
        case "voxels-patched":
          return new VoxelKeySet(affectedCells(command));
        case "layer-transformed":
          return new VoxelKeySet([], [command.layerId]);
        case "removed":
        case "position-updated":
          return new VoxelKeySet([], origin === "remote" ? [command.layerId] : []);
        case "merged":
          return new VoxelKeySet(
            [],
            origin === "remote" ? [command.layerId, command.metadata.targetLayerId] : []
          );
        default:
          return new VoxelKeySet([]);
      }
    },
    guard: (commands) => new VoxelGuard(world, commands)
  };
}

class VoxelGuard implements HistoryGuard<VoxelKeySet, Int32Array> {
  readonly keys: VoxelKeySet;

  #world: VoxelWorld;

  constructor(
    world: VoxelWorld,
    commands: readonly VoxelWorldCommand[]
  ) {
    this.#world = world;
    this.keys = new VoxelKeySet(commands.flatMap(affectedCells));
  }

  touches(
    written: VoxelKeySet
  ): boolean {
    return this.keys.overlaps(written);
  }

  capture(): Int32Array {
    const values = new Int32Array(this.keys.cellCount * 2);
    let offset = 0;
    for (const { layerId, position } of this.keys.cells()) {
      const layer = this.#world.findLayerById(layerId);
      values[offset++] = layer?.packedAt(position) ?? VOXEL_ABSENT;
      values[offset++] = layer?.partnerAt(position) ?? VOXEL_ABSENT;
    }

    return values;
  }

  same(
    captured: Int32Array
  ): boolean {
    const values = this.capture();

    return values.length === captured.length &&
      values.every((value, index) => value === captured[index]);
  }
}

function affectedCells(
  command: VoxelWorldCommand
): VoxelKeyCell[] {
  if (command.action !== "voxels-patched") {
    return [];
  }

  const { layerId, metadata } = command;

  return Array.from(voxelPatchPositions(metadata), (position) => {
    return {
      layerId,
      position
    };
  });
}

function compactVoxelPatches(
  commands: readonly VoxelWorldCommand[]
): VoxelWorldCommand[] {
  const layers = new Map<string, Map<string, VoxelPatchWrite>>();
  const kept: VoxelWorldCommand[] = [];
  for (const command of commands) {
    if (command.action !== "voxels-patched") {
      kept.push(command);
      continue;
    }

    let cells = layers.get(command.layerId);
    if (cells === undefined) {
      cells = new Map();
      layers.set(command.layerId, cells);
    }
    for (const cell of voxelPatchWrites(command.metadata)) {
      const { x, y, z } = cell.position;
      cells.set(`${x},${y},${z}`, cell);
    }
  }

  for (const [layerId, cells] of layers) {
    const patch = new VoxelPatchBuilder();
    for (const { position, packed, partner } of cells.values()) {
      patch.push(position, packed, partner);
    }
    kept.push({
      action: "voxels-patched",
      layerId,
      metadata: patch.toPatch()
    });
  }

  return kept;
}
