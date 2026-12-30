// Import Third-party Dependencies
import type { SceneTreeReader } from "@jolly-pixel/asset.scene/client";
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  HierarchyRows,
  type RowSources
} from "#src/features/hierarchy/HierarchyRows.ts";
import { TestSceneAccess } from "../sceneAccess.ts";
import { createSceneComponents } from "../sceneComponents.ts";

export function readRows(
  tree: SceneTreeReader,
  sources: Partial<RowSources> = {}
): HierarchyRows {
  return HierarchyRows.read(tree, {
    marks: new PeerMarks(),
    components: createSceneComponents(),
    naming: { name: () => "Overworld" },
    assets: { resolve: () => null },
    loadable: { canLoad: () => true },
    live: {
      anchors: () => [].values(),
      expandedActors: () => [].values(),
      instanceComponents: () => [].values()
    },
    access: new TestSceneAccess(),
    templates: { status: () => "found" },
    scope: null,
    ...sources
  });
}
