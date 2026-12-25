// Import Third-party Dependencies
import type { ReactiveController } from "lit";
import type { Systems } from "@jolly-pixel/ecs";
import type { ContextMenuEntry } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { HierarchyController } from "#src/features/hierarchy/HierarchyController.ts";
import { HierarchyRows } from "#src/features/hierarchy/HierarchyRows.ts";
import {
  mapLevel,
  SPAWN
} from "../levels.ts";
import {
  createSceneEditing,
  type TestEditingOptions
} from "../sceneEditing.ts";

// CONSTANTS
export const MAP_ROW = HierarchyRows.componentRowId("map");
export const SPAWN_ROW = HierarchyRows.anchorRowId({ ownerId: "island", anchor: SPAWN });
const kPoint = { x: 0, y: 0 };

export function createHierarchy(
  options?: TestEditingOptions
) {
  const scene = createSceneEditing(mapLevel(), {
    picked: { id: "overworld", kind: "scene" },
    ...options
  });
  const controllers: ReactiveController[] = [];
  const calls: unknown[] = [];
  const hierarchy = new HierarchyController({
    addController: (controller) => controllers.push(controller),
    removeController: () => undefined,
    requestUpdate: () => undefined,
    updateComplete: Promise.resolve(true)
  }, {
    beginRename: (id) => calls.push(["rename", scene.document.tree.node(id)?.name]),
    reveal: (id) => calls.push(["reveal", id]),
    show: (ids) => calls.push(["show", ...ids]),
    showPane: () => calls.push("pane")
  });
  const world: Systems.World = scene.world;
  hierarchy.attach(scene.editing);
  for (const controller of controllers) {
    controller.hostConnected?.();
  }

  return {
    ...scene,
    world,
    hierarchy,
    calls,
    run: (rowId: string | null, action: string) => hierarchy.openMenu(rowId).run(action, kPoint),
    runTree: (action: string) => hierarchy.treeMenu().run(action, kPoint),
    menuIds: (rowId: string | null) => itemIds(hierarchy.openMenu(rowId).items),
    menuItem(
      rowId: string,
      ...ids: string[]
    ) {
      return hierarchy.openMenu(rowId).items
        .filter((entry) => entry !== "separator")
        .find(({ id }) => ids.includes(id));
    },
    select(
      selected: string[],
      id = selected.at(-1) ?? null
    ): void {
      hierarchy.handleSelect(new CustomEvent("jolly-select", { detail: { selected, id } }));
    }
  };
}

export function itemIds(
  items: readonly ContextMenuEntry[]
): string[] {
  return items.map((item) => (item === "separator" ? "-" : item.id));
}
