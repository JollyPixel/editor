// Import Third-party Dependencies
import type {
  CommandChange,
  HistoryRegistration
} from "@jolly-pixel/history";

// Import Internal Dependencies
import type { SceneDocument } from "../SceneDocument.ts";
import type { SceneImage } from "./sceneImages.ts";
import { sceneHistoryKeys } from "./sceneHistoryKeys.ts";
import { isSceneFolder } from "../tree/sceneNodes.ts";
import type {
  SceneCommand,
  SceneCommandAction
} from "../../network/types.ts";

// CONSTANTS
const kDefaultId = "scene";
const kLabels: Readonly<Record<SceneCommandAction, string>> = {
  "node-added": "Add actor",
  "node-removed": "Remove actor",
  "node-moved": "Move actor",
  "node-renamed": "Rename actor",
  "node-visibility": "Change visibility",
  "actor-transformed": "Transform actor",
  "component-added": "Add component",
  "component-removed": "Remove component",
  "component-moved": "Reorder components",
  "component-changed": "Edit component",
  "component-assets-changed": "Change component asset",
  "connection-added": "Connect signal",
  "connection-removed": "Disconnect signal",
  "actor-overridden": "Override actor",
  "component-overridden": "Override component",
  "environment-changed": "Edit environment"
};
const kFolderLabels: Readonly<Partial<Record<SceneCommandAction, string>>> = {
  "node-added": "Add folder",
  "node-removed": "Remove folder",
  "node-moved": "Move folder",
  "node-renamed": "Rename folder",
  "node-visibility": "Change folder visibility"
};

export interface SceneHistoryRegistrationOptions<TScope extends string> {
  /**
   * @default "scene"
   */
  id?: string;
  scope: TScope;
}

export function sceneHistoryRegistration<TScope extends string>(
  document: SceneDocument,
  options: SceneHistoryRegistrationOptions<TScope>
): HistoryRegistration<TScope, SceneCommand, SceneImage> {
  const { id = kDefaultId, scope } = options;

  return {
    id,
    document,
    keys: sceneHistoryKeys(document.tree),
    resolveScope: () => scope,
    label: sceneChangeLabel
  };
}

function sceneChangeLabel(
  { command, image }: CommandChange<SceneCommand, SceneImage>
): string {
  const node = command.action === "node-added" ?
    command.nodes[0] :
    image.before.nodes[0];

  return node !== undefined && isSceneFolder(node) ?
    kFolderLabels[command.action] ?? kLabels[command.action] :
    kLabels[command.action];
}
