// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  SceneDocument,
  type SceneComponentJSON,
  type SceneSnapshot,
  type Vector3JSON
} from "@jolly-pixel/asset.scene/client";

// CONSTANTS
export const MAP_ASSET = { id: "map-1", kind: "voxelmap" };
export const SPAWN = { component: "map", key: "object:spawn" };

export function at(
  x: number,
  y = 0,
  z = 0
): Vector3JSON {
  return { x, y, z };
}

export function assertClose(
  { x, y, z }: Vector3JSON,
  expected: Vector3JSON
): void {
  const rounded = [x, y, z].map((value) => Math.round(value * 1e6) / 1e6 + 0);
  assert.deepEqual(rounded, [expected.x, expected.y, expected.z]);
}

export function component(
  id: string,
  type: string,
  data: SceneComponentJSON["data"] = {},
  assets: SceneComponentJSON["assets"] = {}
): SceneComponentJSON {
  return { id, type, data, assets };
}

export function takeSnapshot(
  { tree }: SceneDocument,
  environment: SceneSnapshot["environment"] = null
): SceneSnapshot {
  return {
    environment,
    nodes: [...tree.nodes()] as SceneSnapshot["nodes"]
  };
}

export function mapLevel(): SceneDocument {
  const level = new SceneDocument();
  level.addActor({
    id: "island",
    name: "Map",
    components: [component("map", "Anchored", {}, { map: MAP_ASSET })]
  });

  return level;
}

export function lampLevel(): SceneDocument {
  const level = new SceneDocument();
  level.addTemplate({
    id: "lamp",
    name: "Lamp",
    components: [component("glow", "Patched", { label: "warm" })]
  });
  level.addActor({ id: "bulb", name: "Bulb", parentId: "lamp" });
  level.addActor({ id: "lamp-1", name: "Lamp 1", template: { id: "lamp" } });

  return level;
}

export function houseLevel() {
  const room = new SceneDocument();
  room.addActor({ id: "lamp", name: "Lamp" });
  const house = new SceneDocument();
  house.addActor({
    id: "door",
    name: "Door",
    components: [component("knob", "Patched", { label: "brass" })]
  });
  house.addActor({ id: "room", name: "Room", prefab: { id: "room", kind: "scene" } });
  const level = new SceneDocument();
  level.addActor({ id: "home", name: "House", prefab: { id: "house", kind: "scene" } });

  return { level, scenes: { house, room } };
}
