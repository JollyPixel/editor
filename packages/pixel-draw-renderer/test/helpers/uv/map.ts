// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  UVMap,
  type UVMapEvent,
  type UVMapEventType
} from "#src/uv/map/UVMap.ts";
import type { UVRegionData } from "#src/uv/region/UVRegion.ts";
import type { SelectionRect, Vec2 } from "#src/types.ts";

export type EventPayload<T extends UVMapEventType> = Parameters<UVMapEvent[T]>[0];

export function makeUvMap(
  size: Vec2 = { x: 32, y: 32 }
): UVMap {
  return new UVMap({
    getCanvasSize: () => size
  });
}

export function makeRect(
  x: number,
  y: number,
  width = 4,
  height = width
): SelectionRect {
  return { x, y, width, height };
}

export function freeData(
  id: string,
  faces: Record<string, SelectionRect>
): UVRegionData & { state: "free"; } {
  return { id, color: "#f00", state: "free", faces };
}

export function stackedData(
  id: string,
  rect: SelectionRect
): UVRegionData {
  return { id, color: "#f00", state: "stacked", rect };
}

export function readBounds(
  map: UVMap,
  id: string
): SelectionRect {
  const region = map.get(id);
  assert.ok(region, id);

  return region.bounds;
}

export function recordEvents<T extends UVMapEventType>(
  map: UVMap,
  type: T
): EventPayload<T>[] {
  const events: EventPayload<T>[] = [];
  function listener(
    event: EventPayload<T>
  ): void {
    events.push(event);
  }
  map.on(type, listener as UVMapEvent[T]);

  return events;
}
