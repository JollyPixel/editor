// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  ReactiveController,
  ReactiveControllerHost
} from "lit";
import type { AssetReferenceData } from "@jolly-pixel/asset";
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import type {
  ContextMenuEntry,
  JollySelectDetail
} from "@jolly-pixel/ui";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { InstanceOverrides } from "../../../src/editing/InstanceOverrides.ts";
import { SceneActions } from "../../../src/editing/SceneActions.ts";
import type {
  SceneAssetSlots,
  SceneEditing
} from "../../../src/editing/SceneEditing.ts";
import { HierarchyController } from "../../../src/features/hierarchy/HierarchyController.ts";
import { createSceneHistory } from "../../../src/features/history/sceneHistory.ts";
import type { AnchorPicksEvents } from "../../../src/state/AnchorPicks.ts";
import { PresenceStore } from "../../../src/state/PresenceStore.ts";
import { SelectionStore } from "../../../src/state/SelectionStore.ts";
import { createTemplateEditing } from "../editing/templateEditing.ts";
import { createPrefabScenes } from "../prefabScenes.ts";
import {
  ANCHORED_COMPONENTS,
  createProbeBinding
} from "../probeComponents.ts";
import { sceneAccess } from "../sceneAccess.ts";
import { createSceneComponents } from "../sceneComponents.ts";

// CONSTANTS
export const MAP_ASSET: AssetReferenceData = { id: "map-1", kind: "voxelmap" };
const kOverworldScene: AssetReferenceData = { id: "overworld", kind: "scene" };

type HierarchyEditing = Pick<
  SceneEditing,
  | "document"
  | "access"
  | "live"
  | "selection"
  | "anchorPicks"
  | "presence"
  | "components"
  | "overrides"
  | "actions"
  | "assetSlots"
  | "isolation"
  | "libraries"
  | "templates"
>;

export function createHierarchy(
  open: SceneAssetSlots["open"] = () => undefined,
  components = createSceneComponents(ANCHORED_COMPONENTS)
) {
  const document = new SceneDocument();
  const mapId = document.addActor({
    name: "Map",
    components: [{ id: "map", type: "Anchored", data: {}, assets: { map: MAP_ASSET } }]
  });
  assert.ok(mapId !== null);
  const prefabs = createPrefabScenes().scenes;
  const { binding, isolation } = createProbeBinding(document, prefabs);
  const anchorPicks = new Emitter<AnchorPicksEvents>();
  const history = createSceneHistory(document);
  const selection = new SelectionStore(document, binding);
  const access = sceneAccess();
  let assetName = "Overworld";
  const catalog = new Set<() => void>();
  const assetSlots: SceneAssetSlots = {
    name: () => assetName,
    canLoad: () => true,
    pick: () => Promise.resolve(null),
    pickScene: () => Promise.resolve(kOverworldScene),
    open,
    subscribe: (listener) => {
      catalog.add(listener);

      return () => catalog.delete(listener);
    }
  };
  function renameAsset(
    name: string
  ): void {
    assetName = name;
    for (const listener of catalog) {
      listener();
    }
  }
  const editing: HierarchyEditing = {
    document,
    live: binding,
    selection,
    anchorPicks,
    presence: new PresenceStore(),
    components,
    access,
    overrides: new InstanceOverrides({
      document,
      history,
      live: binding,
      prefabs,
      access
    }),
    actions: new SceneActions({
      document,
      history,
      selection,
      components,
      assetSlots,
      anchors: binding,
      content: binding,
      access
    }),
    assetSlots,
    ...createTemplateEditing({
      document,
      history,
      selection,
      isolation,
      prefabs,
      live: binding,
      assetSlots,
      access
    })
  };
  const controllers: ReactiveController[] = [];
  const host: ReactiveControllerHost = {
    addController: (controller) => controllers.push(controller),
    removeController: () => undefined,
    requestUpdate: () => undefined,
    updateComplete: Promise.resolve(true)
  };
  const revealed: string[] = [];
  const renamed: string[] = [];
  const shown: string[][] = [];
  const pane = { shows: 0 };
  const hierarchy = new HierarchyController(host, {
    beginRename: (id) => renamed.push(id),
    reveal: (id) => revealed.push(id),
    show: (ids) => shown.push([...ids]),
    showPane: () => {
      pane.shows++;
    }
  });
  hierarchy.attach(editing as SceneEditing);
  for (const controller of controllers) {
    controller.hostConnected?.();
  }

  return {
    document,
    editing: editing as SceneEditing,
    access,
    mapId,
    selection,
    anchorPicks,
    hierarchy,
    revealed,
    renamed,
    shown,
    pane,
    renameAsset
  };
}

export function itemIds(
  items: readonly ContextMenuEntry[]
): string[] {
  return items.map((item) => (item === "separator" ? "-" : item.id));
}

export function selectRows(
  hierarchy: HierarchyController,
  selected: string[],
  id = selected.at(-1) ?? null
): void {
  hierarchy.handleSelect(new CustomEvent<JollySelectDetail>(
    "jolly-select",
    { detail: { selected, id } }
  ));
}
