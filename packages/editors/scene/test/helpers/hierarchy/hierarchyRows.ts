// Import Third-party Dependencies
import type { SceneTreeReader } from "@jolly-pixel/asset.scene/client";
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  HierarchyRows,
  type RowSources
} from "../../../src/features/hierarchy/HierarchyRows.ts";
import { sceneAccess } from "../sceneAccess.ts";
import { createSceneComponents } from "../sceneComponents.ts";

type RowLive = RowSources["live"];

export function readRows(
  tree: SceneTreeReader,
  live: Omit<RowLive, "instanceComponents"> & Partial<Pick<RowLive, "instanceComponents">>,
  sources: Partial<RowSources> = {}
): HierarchyRows {
  return HierarchyRows.read(tree, {
    marks: new PeerMarks(),
    components: createSceneComponents(),
    naming: { name: () => "Overworld" },
    loadable: { canLoad: () => true },
    live: {
      anchors: (actorId) => live.anchors(actorId),
      expandedActors: (instanceId) => live.expandedActors(instanceId),
      instanceComponents: (instanceId) => live.instanceComponents?.(instanceId) ?? [].values()
    },
    access: sceneAccess(),
    templates: { status: () => "found" },
    scope: null,
    ...sources
  });
}
