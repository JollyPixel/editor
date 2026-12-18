// Import Third-party Dependencies
import {
  InvalidEntryError,
  withBefore,
  type OrderedTree,
  type OrderedTreeEntry
} from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import type {
  VoxelModelCommand,
  VoxelModelCommandAction
} from "../types.ts";
import type { ModelAnimationLinks } from "../animation/ModelAnimationLinks.ts";
import type { ModelMaterials } from "../materials/ModelMaterials.ts";
import type { ModelNodes } from "../nodes/ModelNodes.ts";
import type { ModelReference } from "../reference/ModelReference.ts";
import type { ModelTreeReader } from "../ModelTree.ts";
import type { ModelImages } from "./modelImages.ts";
import type { ModelValueRef } from "./ModelValueRef.ts";

// CONSTANTS
export const MODEL_ENTRY_TREES = ["nodes", "materials"] as const;

export type ModelEntryTree = typeof MODEL_ENTRY_TREES[number];

export type EntryTreeReader<T extends OrderedTreeEntry> = Pick<
  OrderedTree<T>,
  | "get"
  | "listChildren"
  | "findNextSibling"
  | "subtreeFrom"
  | "ancestorIds"
  | "isSiblingSlot"
>;

export interface EntryRef {
  which: ModelEntryTree;
  id: string;
}

export interface EntrySlot extends EntryRef {
  parentId: string | null;
  beforeId: string | undefined;
}

export interface ModelStores {
  readonly nodes: ModelNodes;
  readonly materials: ModelMaterials;
  readonly animationSets: ModelAnimationLinks;
  readonly reference: ModelReference;
}

export interface ModelCommandSpec<TCommand extends VoxelModelCommand> {
  accepts(tree: ModelTreeReader, command: TCommand): boolean;
  apply(stores: ModelStores, command: TCommand): void;
  before(tree: ModelTreeReader, command: TCommand): Partial<ModelImages>;
  slot?(command: TCommand): EntrySlot;
  removes?(command: TCommand): EntryRef;
  node?(command: TCommand): string;
  writes(command: TCommand): ModelValueRef[] | null;
  conflicts?(command: TCommand): ModelValueRef[];
  invert(tree: ModelTreeReader, command: TCommand): VoxelModelCommand[];
  label(command: TCommand, before: ModelImages): string;
}

export type ModelCommandSpecs<TAction extends VoxelModelCommandAction = VoxelModelCommandAction> = {
  [TKey in TAction]: ModelCommandSpec<Extract<VoxelModelCommand, { action: TKey; }>>;
};

export interface ReaddedEntry<T> {
  entry: T;
  before: { beforeId?: string; };
}

export function entrySlot(
  which: ModelEntryTree,
  entry: OrderedTreeEntry,
  beforeId: string | undefined
): EntrySlot {
  return {
    which,
    id: entry.id,
    parentId: entry.parentId,
    beforeId
  };
}

export function noWrites(): null {
  return null;
}

export function nothingBefore(): Partial<ModelImages> {
  return {};
}

export function firstName(
  entries: readonly { name: string; }[]
): string {
  return entries[0]?.name ?? "";
}

export function present<T>(
  value: T | undefined
): T[] {
  return value === undefined ? [] : [value];
}

export function existing<T>(
  value: T | undefined,
  entry: string,
  id: string
): T {
  if (value === undefined) {
    throw new InvalidEntryError(entry, id, "is missing for a command the tree accepted");
  }

  return value;
}

export function readded<T extends OrderedTreeEntry>(
  entries: EntryTreeReader<T>,
  id: string,
  kind: string
): ReaddedEntry<T>[] {
  existing(entries.get(id), kind, id);
  const before = withBefore(entries.findNextSibling(id));

  return entries.subtreeFrom(id).map((entry, index) => {
    return {
      entry,
      before: index === 0 ? before : {}
    };
  });
}
