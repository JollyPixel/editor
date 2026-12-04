// Import Third-party Dependencies
import { CommandHistory } from "@jolly-pixel/history";

// Import Internal Dependencies
import {
  SceneDocument,
  sceneHistoryRegistration
} from "#src/index.ts";
import {
  actor,
  folder,
  sampleActors,
  snapshot
} from "./scene.ts";

// CONSTANTS
export const HISTORY_SCOPE = "scene";

export function historyScene() {
  const document = new SceneDocument();
  document.load(snapshot([
    ...sampleActors(),
    actor("P", {
      prefab: { id: "house", kind: "scene" },
      overrides: { actors: { door: { name: "Old door" } } }
    }),
    folder("F"),
    actor("G", { parentId: "F" })
  ]));
  const history = new CommandHistory<typeof HISTORY_SCOPE>();
  history.register(sceneHistoryRegistration(document, { scope: HISTORY_SCOPE }));

  return {
    document,
    history
  };
}
