// Import Third-party Dependencies
import type { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { SceneAccess } from "../../../src/access/SceneAccess.ts";
import type {
  SceneAssetSlots,
  SceneLiveView
} from "../../../src/editing/SceneEditing.ts";
import { TemplateActions } from "../../../src/editing/TemplateActions.ts";
import type { SceneHistory } from "../../../src/features/history/sceneHistory.ts";
import type { PrefabScenes } from "../../../src/scene/PrefabScenes.ts";
import { TemplateLibraries } from "../../../src/scene/TemplateLibraries.ts";
import type { SelectionStore } from "../../../src/state/SelectionStore.ts";
import type { TemplateIsolation } from "../../../src/state/TemplateIsolation.ts";

export interface TemplateEditingOptions {
  document: SceneDocument;
  history: Pick<SceneHistory, "record">;
  selection: Pick<SelectionStore, "ids" | "select">;
  isolation: TemplateIsolation;
  prefabs: PrefabScenes;
  live: Pick<SceneLiveView, "instanceActors" | "instanceComponents">;
  assetSlots?: Pick<SceneAssetSlots, "open">;
  access: Pick<SceneAccess, "can">;
}

export function createTemplateEditing(
  options: TemplateEditingOptions
) {
  const libraries = new TemplateLibraries({
    document: options.document,
    prefabs: options.prefabs
  });

  return {
    isolation: options.isolation,
    libraries,
    templates: new TemplateActions({
      assetSlots: { open: null },
      ...options,
      libraries
    })
  };
}
