// Import Internal Dependencies
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import type { SceneCommand } from "../types.ts";
import { COMPONENT_COMMANDS } from "./componentCommands.ts";
import { CONNECTION_COMMANDS } from "./connectionCommands.ts";
import { NODE_COMMANDS } from "./nodeCommands.ts";
import { OVERRIDE_COMMANDS } from "./overrideCommands.ts";
import { SceneBefore } from "./SceneBefore.ts";
import type {
  SceneCommandSpec,
  SceneCommandSpecs,
  SceneStore
} from "./SceneCommandSpec.ts";
import type { SceneCommandTarget } from "./SceneCommandTarget.ts";
import { SceneValueRef } from "./SceneValueRef.ts";

// CONSTANTS
const kSceneCommands: SceneCommandSpecs = {
  ...NODE_COMMANDS,
  ...COMPONENT_COMMANDS,
  ...CONNECTION_COMMANDS,
  ...OVERRIDE_COMMANDS,
  "environment-changed": {
    accepts: () => true,
    apply: (store, { environment }) => store.changeEnvironment(environment),
    before: (tree) => SceneBefore.environment(tree),
    writes: () => [SceneValueRef.environment()],
    target: () => null,
    invert: (tree) => [{
      action: "environment-changed",
      environment: tree.environment
    }],
    label: () => "Edit environment"
  }
};

export function sceneCommandSpec(
  command: SceneCommand
): SceneCommandSpec<SceneCommand> {
  return kSceneCommands[command.action];
}

export function acceptsSceneCommand(
  tree: SceneTreeReader,
  command: SceneCommand
): boolean {
  const spec = sceneCommandSpec(command);

  return (spec.slot?.(tree, command) ?? true) && spec.accepts(tree, command);
}

export function placeSceneCommand(
  tree: SceneTreeReader,
  command: SceneCommand
): SceneCommand {
  if (!("beforeId" in command) || (sceneCommandSpec(command).slot?.(tree, command) ?? true)) {
    return command;
  }

  const { beforeId: _beforeId, ...placed } = command;

  return placed;
}

export function applySceneCommand(
  store: SceneStore,
  command: SceneCommand
): void {
  sceneCommandSpec(command).apply(store, command);
}

export function invertSceneCommand(
  tree: SceneTreeReader,
  command: SceneCommand
): SceneCommand[] {
  return sceneCommandSpec(command).invert(tree, command);
}

export function sceneCommandTarget(
  tree: SceneTreeReader,
  command: SceneCommand
): SceneCommandTarget | null {
  return sceneCommandSpec(command).target(tree, command);
}

export function sceneWriteKeys(
  command: SceneCommand
): string[] | null {
  return sceneCommandSpec(command).writes(command)?.map((ref) => ref.key) ?? null;
}
