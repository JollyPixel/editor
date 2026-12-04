// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";
import type * as THREE from "three";

export interface ContentBounds {
  min: THREE.Vector3Like;
  max: THREE.Vector3Like;
}

export type ContentFit<TValue> = (
  bounds: Readonly<ContentBounds> | null
) => TValue;

export function fitContent(
  fit: Systems.JSONObject | ContentFit<unknown>,
  bounds: Readonly<ContentBounds> | null
): Systems.JSONObject {
  return jsonCopy(typeof fit === "function" ? fit(bounds) : fit);
}

export function jsonCopy(
  value: unknown
): Systems.JSONObject {
  const copy: unknown = structuredClone(value);

  return Systems.isJSONObject(copy) ? copy : {};
}
