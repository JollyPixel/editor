// Import Third-party Dependencies
import type {
  SceneDocument,
  SceneEnvironmentJSON
} from "@jolly-pixel/asset.scene/client";
import type { Systems } from "@jolly-pixel/ecs";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { ScenePreview } from "#src/features/preview/ScenePreview.ts";
import { PrefabScenes } from "#src/scene/PrefabScenes.ts";
import { SceneBinding } from "#src/scene/SceneBinding.ts";
import { TemplateIsolation } from "#src/state/TemplateIsolation.ts";
import { createEditWorld } from "./editWorld.ts";
import { TestSceneAccess } from "./sceneAccess.ts";

export interface TestBindingOptions {
  scenes?: Record<string, SceneDocument>;
  sceneAccess?: Record<string, TestSceneAccess>;
  assets?: Systems.ComponentAssetResolver;
}

export function createSceneBinding(
  document: SceneDocument,
  components: Systems.ComponentDefinitions,
  options: TestBindingOptions = {}
) {
  const { scenes = {}, sceneAccess = {} } = options;
  const { world, animating } = createEditWorld();
  const environments: SceneEnvironmentJSON[] = [];
  const released: string[] = [];
  const isolation = new TemplateIsolation(document);
  const preferences = new Preferences();
  const preview = new ScenePreview(preferences);
  const prefabs = new PrefabScenes((sceneId) => {
    if (!Object.hasOwn(scenes, sceneId)) {
      throw new Error(`No scene ${sceneId}`);
    }

    return {
      document: scenes[sceneId],
      ready: Promise.resolve(),
      access: sceneAccess[sceneId] ?? new TestSceneAccess(),
      release: () => released.push(sceneId)
    };
  });
  const binding = new SceneBinding({
    world,
    document,
    components,
    assets: options.assets ?? {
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
    sceneId: "level"
  });

  return {
    world,
    animating,
    binding,
    isolation,
    preferences,
    preview,
    prefabs,
    released,
    environments
  };
}
