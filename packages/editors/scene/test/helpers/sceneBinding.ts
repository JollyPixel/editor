// Import Third-party Dependencies
import type {
  SceneDocument,
  SceneEnvironmentJSON
} from "@jolly-pixel/asset.scene/client";
import type { Systems } from "@jolly-pixel/ecs";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { ScenePreview } from "../../src/features/preview/ScenePreview.ts";
import type { PrefabScenes } from "../../src/scene/PrefabScenes.ts";
import { SceneBinding } from "../../src/scene/SceneBinding.ts";
import { TemplateIsolation } from "../../src/state/TemplateIsolation.ts";
import { createEditWorld } from "./editWorld.ts";
import { createPrefabScenes } from "./prefabScenes.ts";

// CONSTANTS
export const BOUND_SCENE_ID = "level";

export function createSceneBinding(
  document: SceneDocument,
  components: Systems.ComponentDefinitions,
  prefabs: PrefabScenes = createPrefabScenes().scenes,
  preview = new ScenePreview(new Preferences())
) {
  const { world, sceneManager, animating } = createEditWorld();
  const environments: SceneEnvironmentJSON[] = [];
  const isolation = new TemplateIsolation(document);
  const binding = new SceneBinding({
    world,
    document,
    components,
    assets: {
      resolve: () => {
        throw new Error("No asset expected");
      }
    },
    environment: {
      link: (environment) => environments.push(environment)
    },
    prefabs,
    isolation,
    preview,
    sceneId: BOUND_SCENE_ID
  });

  return {
    world,
    binding,
    isolation,
    sceneManager,
    environments,
    animating
  };
}
