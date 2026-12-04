// Import Third-party Dependencies
import type { HistoryRegistration } from "@jolly-pixel/history";

// Import Internal Dependencies
import type { SceneDocument } from "../SceneDocument.ts";
import type { SceneImage } from "./sceneImages.ts";
import { sceneHistoryKeys } from "./sceneHistoryKeys.ts";
import { sceneCommandLabel } from "../command/sceneCommands.ts";
import type { SceneCommand } from "../types.ts";

// CONSTANTS
const kDefaultId = "scene";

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
    label: ({ command, image }) => sceneCommandLabel(command, image.before.before)
  };
}
