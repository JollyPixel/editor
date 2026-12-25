// Import Third-party Dependencies
import { VoxelWorld } from "@jolly-pixel/voxel.renderer";
import { Grants } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  MapLayers,
  type ConfirmPrompt
} from "../../src/features/layers/MapLayers.ts";
import type { MapCapability } from "../../src/access/MapAccess.ts";
import {
  EditContext,
  ObjectLayerRef,
  ObjectRef,
  SelectionStore,
  VoxelLayerRef
} from "../../src/state/index.ts";
import { createEditorMap } from "./editorMap.ts";
import { mapAccess } from "./mapAccess.ts";

// CONSTANTS
export const TRIGGERS = new ObjectLayerRef("Triggers");
export const SPAWNS = new ObjectLayerRef("Spawns");
export const DOOR = new ObjectRef("Triggers", "door");

export function voxelRef(
  name: string
): VoxelLayerRef {
  return new VoxelLayerRef(name);
}

export function granted(
  ...capabilities: MapCapability[]
) {
  return mapAccess(new Grants<MapCapability>(capabilities));
}

export function createLayeredWorld(): VoxelWorld {
  const world = new VoxelWorld(4);
  for (const name of ["A", "B", "C"]) {
    world.addLayer(name);
  }
  world.objectLayers.add("Triggers");
  world.objectLayers.add("Spawns");
  world.objectLayers.addObject("Triggers", {
    id: "door",
    name: "Door",
    visible: true,
    x: 0,
    y: 0,
    z: 0
  });

  return world;
}

export function layerNames(
  world: VoxelWorld
): string[] {
  return world.layers().map((layer) => layer.name);
}

export function objectsIn(
  world: VoxelWorld,
  layerName: string
) {
  return world.objectLayers.get(layerName)?.objects ?? [];
}

export function setupLayers(
  world: VoxelWorld = createLayeredWorld(),
  access = mapAccess(),
  confirm?: ConfirmPrompt
) {
  const selection = new SelectionStore();
  const editContext = new EditContext();
  const editorMap = createEditorMap(world);
  const layers = new MapLayers({
    world,
    editContext,
    selection,
    editorMap,
    access,
    confirm
  });

  return {
    world,
    selection,
    editContext,
    editorMap,
    access,
    layers
  };
}
