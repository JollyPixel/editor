// Import Internal Dependencies
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import type { SceneCommand } from "../../network/types.ts";

export function sceneCommandActor(
  tree: Pick<SceneTreeReader, "componentOwner">,
  command: SceneCommand
): string | null {
  switch (command.action) {
    case "node-added":
      return command.nodes[0].id;
    case "node-removed":
    case "node-moved":
    case "node-renamed":
    case "node-visibility":
    case "actor-transformed":
    case "actor-overridden":
    case "component-overridden":
      return command.id;
    case "component-added":
    case "component-removed":
    case "component-moved":
      return command.actorId;
    case "component-changed":
    case "component-assets-changed":
      return tree.componentOwner(command.id) ?? null;
    case "connection-added":
    case "connection-removed":
      return tree.componentOwner(command.componentId) ?? null;
    case "environment-changed":
      return null;
  }
}
