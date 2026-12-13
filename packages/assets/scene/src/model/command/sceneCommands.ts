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
  SceneCommandSpecs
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
