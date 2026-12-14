// Import Internal Dependencies
import type {
  VoxelModelCommand,
  VoxelModelCommandAction
} from "../types.ts";
import { AnimationSetLink } from "../animation/AnimationSetLink.ts";
import type { ModelTreeReader } from "../ModelTree.ts";
import type { ModelImages } from "./modelImages.ts";
import {
  existing,
  noWrites,
  present,
  type ModelCommandSpecs
} from "./ModelCommandSpec.ts";
import type { ModelValueRef } from "./ModelValueRef.ts";

type AnimationSetAction = Extract<VoxelModelCommandAction, `animation-${string}`>;

export const ANIMATION_SET_COMMANDS: ModelCommandSpecs<AnimationSetAction> = {
  "animation-set-linked": {
    accepts: (tree, { link }) => !tree.animationSets.has(link.id) &&
      (link.own !== true || tree.animationSets.owned === undefined) &&
      AnimationSetLink.findProblem(link) === null,
    apply: (stores, { link }) => stores.animationSets.link(link),
    before: (tree, { link }) => {
      return { animationSets: present(tree.animationSets.get(link.id)) };
    },
    writes: noWrites,
    invert: (_tree, { link }) => [{ action: "animation-set-unlinked", id: link.id }],
    label: () => "Link animation set"
  },
  "animation-set-unlinked": {
    accepts: (tree, { id }) => tree.animationSets.has(id),
    apply: (stores, { id }) => stores.animationSets.unlink(id),
    before: linkBefore,
    writes: noWrites,
    invert: (tree, { id }) => [{
      action: "animation-set-linked",
      link: existing(tree.animationSets.get(id), "animation-set", id)
    }],
    label: () => "Unlink animation set"
  },
  "animation-set-owned": {
    accepts: (tree, { id, own }) => {
      const owner = tree.animationSets.owned?.id;

      return tree.animationSets.has(id) &&
        (!own || owner === undefined || owner === id);
    },
    apply: (stores, { id, own }) => stores.animationSets.update(id, (link) => link.withOwn(own)),
    before: linkBefore,
    writes: ({ id }) => [{ kind: "animation-own", id }],
    invert: (tree, { id }) => {
      const link = existing(tree.animationSets.get(id), "animation-set", id);

      return [{ action: "animation-set-owned", id, own: link.own === true }];
    },
    label: ({ own }) => (own ? "Keep animations on this model" : "Share animations as a set")
  },
  "animation-binding-changed": {
    accepts: (tree, { id }) => tree.animationSets.has(id),
    apply: (stores, { id, path, target }) => stores.animationSets.update(
      id,
      (link) => link.withBinding({ path, target })
    ),
    before: linkBefore,
    writes: bindingWrites,
    invert: invertBinding,
    label: ({ path, target }) => `${target === null ? "Ignore" : "Rebind"} ${path}`
  },
  "animation-binding-cleared": {
    accepts: (tree, { id }) => tree.animationSets.has(id),
    apply: (stores, { id, path }) => stores.animationSets.update(
      id,
      (link) => link.withoutBinding(path)
    ),
    before: linkBefore,
    writes: bindingWrites,
    invert: invertBinding,
    label: ({ path }) => `Reset ${path}`
  }
};

function linkBefore(
  tree: ModelTreeReader,
  command: { id: string; }
): Partial<ModelImages> {
  return { animationSets: present(tree.animationSets.get(command.id)) };
}

function bindingWrites(
  command: { id: string; path: string; }
): ModelValueRef[] {
  return [{ kind: "animation-binding", id: command.id, path: command.path }];
}

function invertBinding(
  tree: ModelTreeReader,
  command: { id: string; path: string; }
): VoxelModelCommand[] {
  const { id, path } = command;
  existing(tree.animationSets.get(id), "animation-set", id);
  const binding = tree.animationSets.binding(id, path);

  return [binding === undefined ?
    { action: "animation-binding-cleared", id, path } :
    { action: "animation-binding-changed", id, ...binding }];
}
