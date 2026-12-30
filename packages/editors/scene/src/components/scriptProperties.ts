// Import Third-party Dependencies
import type {
  JSONObject,
  JSONValue
} from "@jolly-pixel/asset.scene/client";
import type { DeclaredProperty } from "@jolly-pixel/asset.scene/contract";
import {
  convertSceneProperty,
  inferScenePropertyType,
  type ScenePropertyType
} from "@jolly-pixel/ecs";

export type ScriptListType = Extract<ScenePropertyType, `${string}[]`>;

export interface PropertyEntry {
  key: string;
  type: ScenePropertyType;
  value: JSONValue;
}

export interface StoredPropertyEntry extends PropertyEntry {
  readonly kind: "stored";
}

export interface DeclaredPropertyEntry extends PropertyEntry {
  readonly kind: "declared";
  readonly declared: DeclaredProperty;
}

export type ListedProperty = StoredPropertyEntry | DeclaredPropertyEntry;

// CONSTANTS
const kListSeparator = ",";

export function scriptProperties(
  properties: Readonly<JSONObject>,
  declared: readonly DeclaredProperty[] = []
): ListedProperty[] {
  const declaredKeys = new Set(declared.map(({ key }) => key));
  const rows: ListedProperty[] = declared.map((property) => {
    return {
      kind: "declared",
      key: property.key,
      type: property.type,
      value: convertSceneProperty(propertyValue(properties, property), property.type),
      declared: property
    };
  });
  for (const [key, value] of Object.entries(properties)) {
    if (!declaredKeys.has(key)) {
      rows.push({
        kind: "stored",
        key,
        type: inferScenePropertyType(value) ?? "string",
        value
      });
    }
  }

  return rows;
}

export function propertyValue(
  properties: Readonly<JSONObject>,
  declared: DeclaredProperty
): JSONValue {
  const { key } = declared;

  return (Object.hasOwn(properties, key) ? properties[key] : declared.default) ?? null;
}

export function listText(
  value: JSONValue
): string {
  return Array.isArray(value) ? value.join(`${kListSeparator} `) : "";
}

export function parseList(
  text: string,
  type: ScriptListType
): JSONValue[] {
  const items = text
    .split(kListSeparator)
    .map((item) => item.trim())
    .filter((item) => item !== "");

  switch (type) {
    case "number[]":
      return items.map(Number).filter(Number.isFinite);
    case "string[]":
      return items;
    case "boolean[]":
      return items.map((item) => item === "true");
  }
}

export function addProperty(
  properties: Readonly<JSONObject>,
  key: string,
  value: JSONValue
): JSONObject {
  const trimmed = key.trim();
  if (trimmed === "" || Object.hasOwn(properties, trimmed)) {
    return { ...properties };
  }

  return {
    ...properties,
    [trimmed]: value
  };
}

export function renameProperty(
  properties: Readonly<JSONObject>,
  from: string,
  to: string
): JSONObject {
  const trimmed = to.trim();
  if (trimmed === "") {
    return removeProperty(properties, from);
  }
  if (from === trimmed || Object.hasOwn(properties, trimmed)) {
    return { ...properties };
  }

  return Object.fromEntries(
    Object.entries(properties).map(
      ([key, value]) => [key === from ? trimmed : key, value]
    )
  );
}

export function removeProperty(
  properties: Readonly<JSONObject>,
  key: string
): JSONObject {
  const { [key]: _removed, ...rest } = properties;

  return rest;
}
