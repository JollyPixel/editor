// Import Node.js Dependencies
import assert from "node:assert/strict";
import { test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  SceneDocument,
  type JSONObject,
  type JSONValue
} from "@jolly-pixel/asset.scene/client";
import { ScriptDefinition } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { ComponentInspection } from "#src/components/ComponentInspection.ts";
import { editablePoints } from "#src/components/editablePoints.ts";
import {
  lineage,
  pointFrame,
  roundedVector
} from "#src/scene/sceneTransform.ts";
import { at, component } from "../helpers/levels.ts";

function inspectMove(
  properties: JSONObject
) {
  const entry = component("move", "Script", { properties });
  const inspection = new ComponentInspection(entry, {
    label: "Script",
    category: "logic",
    definition: new ScriptDefinition({}),
    form: () => [{
      control: "properties",
      label: "Properties",
      path: ["properties"],
      declared: [
        {
          key: "end",
          type: "Vector3",
          label: "End",
          gizmo: "point",
          description: "",
          default: [9, 0, 0]
        },
        {
          key: "size",
          type: "Vector3",
          label: "Size",
          description: "",
          default: [1, 1, 1]
        }
      ]
    }]
  }, { resolve: () => null });

  return { entry, inspection };
}

test("edits only marked Vector3 properties and preserves other overrides", () => {
  const { entry, inspection } = inspectMove({ speed: 3 });
  const [end, extra] = editablePoints(inspection);
  assert.equal(extra, undefined);
  assert.deepEqual(end.position, at(9));
  assert.deepEqual(end.edit(at(1, 2, 3)).applyTo(entry.data), {
    properties: {
      speed: 3,
      end: [1, 2, 3]
    }
  });
});

test("reads a stored value as the inspector shows it", () => {
  for (const [stored, expected] of [
    [5, at(5)],
    [["a", 1, 2], at(1, 2)],
    [null, at(0)]
  ] as const) {
    const [end] = editablePoints(inspectMove({ end: stored as JSONValue }).inspection);
    assert.deepEqual(end.position, expected, JSON.stringify(stored));
  }
});

test("point offsets use parent axes and the authored origin", () => {
  const level = new SceneDocument();
  level.addActor({
    id: "parent",
    name: "Parent",
    transform: {
      position: at(4),
      rotation: at(0, 0, 90),
      scale: at(2, 3, 1)
    }
  });
  const frame = pointFrame({
    lineage: (id) => lineage(level.tree, id),
    findAnchor: () => null
  }, { parentId: "parent" }, at(1));
  const destination = new THREE.Vector3(2, 0, 0).applyMatrix4(frame);
  assert.deepEqual(roundedVector(destination), at(4, 6));
  assert.deepEqual(roundedVector(destination.applyMatrix4(frame.invert())), at(2));
});
