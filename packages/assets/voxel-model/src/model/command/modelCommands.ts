// Import Third-party Dependencies
import type { OrderedTreeEntry } from "@jolly-pixel/asset.common";
import type { CommandChange } from "@jolly-pixel/history";

// Import Internal Dependencies
import type {
  ModelNodeJSON,
  VoxelModelCommand
} from "../types.ts";
import type { ModelTreeReader } from "../ModelTree.ts";
import { ANIMATION_SET_COMMANDS } from "./animationSetCommands.ts";
import { MATERIAL_COMMANDS } from "./materialCommands.ts";
import {
  entryOrder,
  type ModelImage
} from "./modelImages.ts";
import type {
  EntryRef,
  EntrySlot,
  EntryTreeReader,
  ModelCommandSpec,
  ModelCommandSpecs,
  ModelEntryTree,
  ModelStores
} from "./ModelCommandSpec.ts";
import type { ModelValueRef } from "./ModelValueRef.ts";
import { NODE_COMMANDS } from "./nodeCommands.ts";
import { REFERENCE_COMMANDS } from "./referenceCommands.ts";

export interface ModelFootprint {
  readonly node: string | null;
  readonly writes: readonly ModelValueRef[] | null;
  readonly conflicts: readonly ModelValueRef[];
}

type ModelCommandChange = Pick<
  CommandChange<VoxelModelCommand, ModelImage>,
  "command" | "image"
>;

// CONSTANTS
const kModelCommands: ModelCommandSpecs = {
  ...NODE_COMMANDS,
  ...MATERIAL_COMMANDS,
  ...ANIMATION_SET_COMMANDS,
  ...REFERENCE_COMMANDS
};

export function acceptsModelCommand(
  tree: ModelTreeReader,
  command: VoxelModelCommand
): boolean {
  return commandSpec(command).accepts(tree, command);
}

export function applyModelCommand(
  stores: ModelStores,
  command: VoxelModelCommand
): void {
  commandSpec(command).apply(stores, command);
}

export function placeModelCommand(
  tree: ModelTreeReader,
  command: VoxelModelCommand
): VoxelModelCommand {
  const slot = findEntrySlot(command);
  if (
    slot?.beforeId === undefined ||
    entryTree(tree, slot.which).isSiblingSlot(slot.beforeId, slot.parentId, slot.id)
  ) {
    return command;
  }

  return withoutBefore(command);
}

export function captureModelImage(
  tree: ModelTreeReader,
  command: VoxelModelCommand
): ModelImage {
  return {
    before: {
      nodes: [],
      materials: [],
      animationSets: [],
      ...commandSpec(command).before(tree, command)
    },
    order: entryOrder(tree),
    referenceImage: tree.referenceImage
  };
}

export function findEntrySlot(
  command: VoxelModelCommand
): EntrySlot | undefined {
  return commandSpec(command).slot?.(command);
}

export function removedEntry(
  command: VoxelModelCommand
): EntryRef | undefined {
  return commandSpec(command).removes?.(command);
}

export function invertModelCommand(
  tree: ModelTreeReader,
  command: VoxelModelCommand
): VoxelModelCommand[] {
  return commandSpec(command).invert(tree, command);
}

export function modelFootprint(
  command: VoxelModelCommand
): ModelFootprint {
  const spec = commandSpec(command);
  const writes = spec.writes(command);

  return {
    node: spec.node?.(command) ?? null,
    writes,
    conflicts: spec.conflicts?.(command) ?? writes ?? []
  };
}

export function modelChangeLabel(
  change: ModelCommandChange
): string {
  const { command, image } = change;

  return commandSpec(command).label(command, image.before);
}

export function removedModelNodes(
  change: ModelCommandChange
): readonly ModelNodeJSON[] {
  return change.command.action === "node-removed" ? change.image.before.nodes : [];
}

export function entryTree(
  tree: ModelTreeReader,
  which: ModelEntryTree
): EntryTreeReader<OrderedTreeEntry> {
  return which === "nodes" ? tree.nodes : tree.materials;
}

function commandSpec(
  command: VoxelModelCommand
): ModelCommandSpec<VoxelModelCommand> {
  return kModelCommands[command.action];
}

function withoutBefore(
  command: VoxelModelCommand
): VoxelModelCommand {
  if (!("beforeId" in command)) {
    return command;
  }

  const { beforeId: _beforeId, ...placed } = command;

  return placed;
}
