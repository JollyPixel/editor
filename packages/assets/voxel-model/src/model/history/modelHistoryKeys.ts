// Import Third-party Dependencies
import {
  KeyedGuard,
  type HistoryKeys,
  type KeyedGuardEntry
} from "@jolly-pixel/history";

// Import Internal Dependencies
import {
  entryTree,
  findEntrySlot,
  modelFootprint,
  removedEntry
} from "../command/modelCommands.ts";
import {
  MODEL_ENTRY_TREES,
  type EntryRef
} from "../command/ModelCommandSpec.ts";
import type { ModelTreeReader } from "../ModelTree.ts";
import type { ModelImage } from "../command/modelImages.ts";
import {
  modelValueKey,
  readModelValue
} from "../command/ModelValueRef.ts";
import type { VoxelModelCommand } from "../types.ts";

// CONSTANTS
const kSubtreeKeyPrefixes = {
  nodes: "subtree",
  materials: "material-subtree"
} as const;

export function modelHistoryKeys(
  tree: ModelTreeReader
): HistoryKeys<VoxelModelCommand, ModelImage> {
  return {
    written: (change) => {
      const { command, image: { before } } = change;
      const slot = findEntrySlot(command);
      const containerKeys = MODEL_ENTRY_TREES.flatMap((which) => {
        const entries = entryTree(tree, which);
        const parents = [
          ...before[which].map(({ parentId }) => parentId),
          ...slot?.which === which ? [slot.parentId] : []
        ];

        return parents
          .flatMap((parentId) => (parentId === null ? [] : [parentId, ...entries.ancestorIds(parentId)]))
          .map((id) => subtreeKey({ which, id }));
      });

      return [
        ...modelFootprint(command).conflicts.map(modelValueKey),
        ...new Set(containerKeys)
      ];
    },
    guard: (commands) => new KeyedGuard(commands.flatMap((command) => [
      ...modelFootprint(command).conflicts.map((ref): KeyedGuardEntry => {
        return {
          key: modelValueKey(ref),
          read: () => readModelValue(tree, ref)
        };
      }),
      ...removedSubtreeGuards(tree, command)
    ]))
  };
}

function removedSubtreeGuards(
  tree: ModelTreeReader,
  command: VoxelModelCommand
): KeyedGuardEntry[] {
  const removed = removedEntry(command);
  if (removed === undefined) {
    return [];
  }

  return [{
    key: subtreeKey(removed),
    read: () => {
      const entries = entryTree(tree, removed.which);

      return entries.get(removed.id) === undefined ? undefined : entries.subtreeFrom(removed.id);
    }
  }];
}

function subtreeKey(
  entry: EntryRef
): string {
  return `${kSubtreeKeyPrefixes[entry.which]}:${entry.id}`;
}
