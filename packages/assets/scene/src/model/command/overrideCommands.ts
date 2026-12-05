// Import Third-party Dependencies
import { InstancePath } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  OverrideChange,
  type OverrideCommand
} from "../changes/OverrideChange.ts";
import { fitsDataLimit } from "../sceneLimits.ts";
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import { isSceneInstance } from "../tree/sceneNodes.ts";
import { SceneBefore } from "./SceneBefore.ts";
import {
  existing,
  type SceneCommandSpec,
  type SceneCommandSpecs,
  type SceneStore
} from "./SceneCommandSpec.ts";
import { SceneCommandTarget } from "./SceneCommandTarget.ts";
import { SceneValueRef } from "./SceneValueRef.ts";

// CONSTANTS
const kOverride: Omit<SceneCommandSpec<OverrideCommand>, "target" | "label"> = {
  accepts: canOverride,
  apply: applyOverride,
  before: (tree, { id }) => SceneBefore.node(tree, id),
  writes: (command) => {
    const change = OverrideChange.from(command);

    return change.fields().map(
      (field) => SceneValueRef.override(command.id, change.group, command.path, field)
    );
  },
  invert: (tree, command) => {
    const actor = existing(tree.actor(command.id), "actor", command.id);

    return [OverrideChange.from(command).revert(actor.overrides).toCommand()];
  }
};

export const OVERRIDE_COMMANDS: SceneCommandSpecs<"actor-overridden" | "component-overridden"> = {
  "actor-overridden": {
    ...kOverride,
    target: (_tree, { id, path }) => SceneCommandTarget.node(InstancePath.join(id, path)),
    label: () => "Override actor"
  },
  "component-overridden": {
    ...kOverride,
    target: (_tree, { id, path }) => SceneCommandTarget.component(id, InstancePath.join(id, path)),
    label: () => "Override component"
  }
};

function canOverride(
  tree: SceneTreeReader,
  command: OverrideCommand
): boolean {
  const actor = tree.actor(command.id);
  const change = OverrideChange.from(command);

  return actor !== undefined &&
    isSceneInstance(actor) &&
    !change.touchesNothing &&
    !change.contradicts &&
    fitsDataLimit(change.applyTo(actor.overrides) ?? {});
}

function applyOverride(
  store: SceneStore,
  command: OverrideCommand
): void {
  store.updateActor(command.id, (actor) => {
    const { overrides: _overrides, ...rest } = actor;
    const overrides = OverrideChange.from(command).applyTo(actor.overrides);

    return overrides === undefined ? rest : {
      ...rest,
      overrides
    };
  });
}
