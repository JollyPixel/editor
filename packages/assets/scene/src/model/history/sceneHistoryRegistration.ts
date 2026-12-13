// Import Third-party Dependencies
import {
  KeyedGuard,
  type HistoryRegistration,
  type KeyedGuardEntry
} from "@jolly-pixel/history";

// Import Internal Dependencies
import type { SceneDocument } from "../SceneDocument.ts";
import { SceneFootprint } from "../command/SceneFootprint.ts";
import type { SceneImage } from "./sceneImages.ts";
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
  const { tree } = document;

  return {
    id,
    document,
    keys: {
      written: ({ image }) => [...new Set(
        image.footprint.writtenRefs(tree).map((ref) => ref.key)
      )],
      guard: (commands) => new KeyedGuard(commands.flatMap(
        (command) => SceneFootprint.capture(tree, command).guardRefs().map(
          (ref): KeyedGuardEntry => {
            return {
              key: ref.key,
              read: () => ref.read(tree)
            };
          }
        )
      ))
    },
    resolveScope: () => scope,
    label: ({ image }) => image.footprint.label()
  };
}
