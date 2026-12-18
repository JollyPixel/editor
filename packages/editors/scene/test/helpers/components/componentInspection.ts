// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import type { Shader } from "@jolly-pixel/backend.three";
import type {
  JSONObject,
  SceneComponentJSON
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  ComponentInspection,
  type InspectedField,
  type InspectedList,
  type InspectedRow
} from "../../../src/components/ComponentInspection.ts";
import { createSceneComponents } from "../sceneComponents.ts";

// CONSTANTS
const kComponents = createSceneComponents();

export function inspect(
  type: string,
  data: JSONObject,
  shader: Pick<Shader, "uniforms"> | null = null,
  bindings?: SceneComponentJSON["bindings"]
): ComponentInspection {
  const kind = kComponents.find(type);
  assert.ok(kind, `no component kind ${type}`);
  const shaderReference: AssetReferenceData = { kind: "shader", id: "shader" };
  const entry: SceneComponentJSON = {
    id: "component",
    type,
    data,
    assets: shader === null ? {} : { shader: shaderReference },
    bindings
  };

  return new ComponentInspection(entry, kind, {
    resolve: <TValue>(): TValue | null => shader as TValue | null
  });
}

function find(
  inspection: ComponentInspection,
  path: string[]
): InspectedRow {
  const inspected = inspection.rows.find(
    (candidate) => rowKey(candidate) === path.join(".")
  );
  assert.ok(inspected, `no row for ${path.join(".")}`);

  return inspected;
}

export function rowAt(
  inspection: ComponentInspection,
  ...path: string[]
): InspectedField {
  const inspected = find(inspection, path);
  assert.ok(inspected.kind === "field", `${path.join(".")} is a list`);

  return inspected;
}

export function listAt(
  inspection: ComponentInspection,
  key: string
): InspectedList {
  const inspected = find(inspection, [key]);
  assert.ok(inspected.kind === "list", `${key} is not a list`);

  return inspected;
}

export function itemRow(
  list: InspectedList,
  index: number,
  ...path: string[]
): InspectedField {
  const inspected = list.items[index]?.find(
    (candidate) => candidate.row.path.join(".") === path.join(".")
  );
  assert.ok(inspected, `no item row for ${path.join(".")}`);

  return inspected;
}

export function paths(
  inspection: ComponentInspection
): string[] {
  return inspection.rows.map(rowKey);
}

function rowKey(
  inspected: InspectedRow
): string {
  switch (inspected.kind) {
    case "asset":
      return inspected.row.slot;
    case "binding":
      return `bindings.${inspected.row.slot}`;
    default:
      return inspected.row.path.join(".");
  }
}
