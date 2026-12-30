// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LIGHT_DEFAULTS,
  MESH_GEOMETRY_DEFAULTS,
  type Shader
} from "@jolly-pixel/backend.three";
import * as THREE from "three/webgpu";
import {
  ComponentChange,
  type SceneComponentJSON
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  ComponentInspection,
  type InspectedField,
  type InspectedList,
  type InspectedRow
} from "#src/components/ComponentInspection.ts";
import {
  at,
  component
} from "../helpers/levels.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";

// CONSTANTS
const kComponents = createSceneComponents();
const kUnitBox = {
  shape: { type: "box", halfExtents: at(0.5, 0.5, 0.5) },
  offset: at(0),
  friction: 0.5,
  restitution: 0,
  density: 1,
  sensor: false,
  groups: { memberships: 0xFFFF, filter: 0xFFFF }
};
const kSensor = { ...kUnitBox, sensor: true };

function inspect(
  type: string,
  data: SceneComponentJSON["data"] = {},
  shader: Pick<Shader, "uniforms"> | null = null,
  bindings?: SceneComponentJSON["bindings"]
): ComponentInspection {
  const kind = kComponents.find(type);
  assert.ok(kind, `no component kind ${type}`);
  const assets: SceneComponentJSON["assets"] = shader === null ?
    {} :
    { shader: { kind: "shader", id: "shader" } };

  const entry = { ...component("component", type, data, assets), bindings };

  return new ComponentInspection(entry, kind, {
    resolve: <TValue>(): TValue | null => shader as TValue | null
  });
}

function rowKey(
  inspected: InspectedRow
): string {
  switch (inspected.kind) {
    case "asset":
      return inspected.row.slot;
    case "binding":
    case "reference":
      return `bindings.${inspected.row.slot}`;
    default:
      return inspected.row.path.join(".");
  }
}

function paths(
  inspection: ComponentInspection
): string[] {
  return inspection.rows.map(rowKey);
}

function rowAt(
  inspection: ComponentInspection,
  path: string
): InspectedField {
  const inspected = inspection.rows.find((row) => rowKey(row) === path);
  assert.ok(inspected?.kind === "field", `no field ${path}`);

  return inspected;
}

function inspectBody(
  ...colliders: SceneComponentJSON["data"][]
) {
  const inspection = inspect("RigidBody", colliders.length === 0 ? {} : { colliders });
  const list = inspection.rows.find((row) => rowKey(row) === "colliders");
  assert.ok(list?.kind === "list");

  return { inspection, list };
}

function itemRow(
  list: InspectedList,
  index: number,
  path: string
): InspectedField {
  const inspected = list.items[index]?.find((candidate) => candidate.row.path.join(".") === path);
  assert.ok(inspected, `no item row for ${path}`);

  return inspected;
}

describe("ComponentInspection", () => {
  test("shows only the fields that a component's kind or toggles call for", () => {
    for (const [type, data, shown, hidden] of [
      ["Light", { kind: "spot" }, ["angle", "castShadow"], ["groundColor"]],
      ["Light", { kind: "hemisphere" }, ["groundColor"], ["angle", "castShadow"]],
      ["RigidBody", { kind: "dynamic" }, ["colliders", "gravityScale"], []],
      ["RigidBody", { kind: "fixed" }, ["colliders"], ["gravityScale"]],
      ["Text", { bevel: false }, ["size", "bevel"], ["bevelSize"]],
      ["Text", { bevel: true }, ["bevel", "bevelSize"], []]
    ] as const) {
      const fields = new Set(paths(inspect(type, data)));
      const message = `${type} ${JSON.stringify(data)}`;

      assert.deepEqual(shown.filter((path) => !fields.has(path)), [], `${message} shows`);
      assert.deepEqual(hidden.filter((path) => fields.has(path)), [], `${message} hides`);
    }
  });

  test("writes a field as a patch of the stored data, unset once back to its default", () => {
    const uniforms = { uniforms: { speed: 1 } };
    for (const [type, data, path, value, change] of [
      ["Light", { kind: "point", intensity: 3 }, "intensity", 2, { data: { intensity: 2 } }],
      ["Light", { kind: "point", intensity: 3 }, "intensity", LIGHT_DEFAULTS.intensity, {
        unset: ["intensity"]
      }],
      ["Mesh", { geometry: { kind: "sphere", radius: 2 } }, "geometry.widthSegments", 8, {
        data: { geometry: { kind: "sphere", radius: 2, widthSegments: 8 } }
      }],
      ["Mesh", { geometry: { kind: "box", width: 3 } }, "geometry.kind", "torus", {
        data: { geometry: { kind: "torus" } }
      }],
      ["Mesh", { uniforms: { tint: "#ff0000" } }, "uniforms.speed", 3, {
        data: { uniforms: { tint: "#ff0000", speed: 3 } }
      }]
    ] as const) {
      const inspection = inspect(type, data, path.startsWith("uniforms") ? uniforms : null);

      assert.deepEqual(
        inspection.edit(rowAt(inspection, path), value),
        new ComponentChange(change),
        `${path} to ${value}`
      );
    }
  });

  test("reads a nested field's default from its object's kind", () => {
    const radius = rowAt(inspect("Mesh", { geometry: { kind: "sphere", radius: 4 } }), "geometry.radius");

    assert.deepEqual([radius.value, radius.fallback], [4, MESH_GEOMETRY_DEFAULTS.sphere.radius]);
  });

  test("shows a camera's culling mask as a layer grid over every layer by default", () => {
    const { row, value } = rowAt(inspect("Camera"), "cullingMask");

    assert.deepEqual([row.control, value], ["layers", 0xFFFFFFFF]);
  });
});

describe("ComponentInspection lists", () => {
  test("writes the whole list back when a nested field of an item changes", () => {
    const { inspection, list } = inspectBody();
    const halfExtents = itemRow(list, 0, "shape.halfExtents");
    assert.deepEqual(halfExtents.value, at(0.5, 0.5, 0.5));

    assert.deepEqual(
      inspection.editItem(list, 0, halfExtents, at(2, 0.5, 0.5)),
      new ComponentChange({
        data: {
          colliders: [{ ...kUnitBox, shape: { type: "box", halfExtents: at(2, 0.5, 0.5) } }]
        }
      })
    );
  });

  test("shows a collider's collision layer and mask as 16-cell layer grids", () => {
    const { list } = inspectBody(kUnitBox);

    for (const [path, label] of [
      ["groups.memberships", "Collision layer"],
      ["groups.filter", "Collision mask"]
    ]) {
      const { row, value } = itemRow(list, 0, path);
      assert.ok(row.control === "layers");
      assert.deepEqual([row.label, row.count, value], [label, 16, 0xFFFF]);
    }
  });

  test("drops the previous shape's fields when an item's shape type changes", () => {
    const { inspection, list } = inspectBody(kUnitBox);

    const { data } = inspection.editItem(list, 0, itemRow(list, 0, "shape.type"), "sphere");

    const sphere = { ...kUnitBox, shape: { type: "sphere" } };
    assert.deepEqual(data.colliders, [sphere]);
    assert.strictEqual(itemRow(inspectBody(sphere).list, 0, "shape.radius").value, 0.5);
  });

  test("reads an item field's default from that item's shape type", () => {
    const { list } = inspectBody(kUnitBox, { shape: { type: "capsule", halfHeight: 2, radius: 1 } });
    const { value, fallback } = itemRow(list, 1, "shape.halfHeight");

    assert.deepEqual([value, fallback], [2, 0.5]);
    assert.deepEqual(itemRow(list, 0, "shape.halfExtents").fallback, kUnitBox.shape.halfExtents);
  });

  test("appends the seed or a collider fitted to the content, refits one and removes one", () => {
    const { inspection, list } = inspectBody(kUnitBox, kSensor);
    const slab = { min: at(-1, 0, -3), max: at(1, 0.5, 1) };
    const [fit] = list.row.actions ?? [];
    assert.ok(fit, "the colliders list has no item action");
    const fitted = {
      ...kUnitBox,
      shape: { type: "box", halfExtents: at(1, 0.25, 2) },
      offset: at(0, 0.25, -1)
    };

    for (const [change, colliders] of [
      [inspection.addItem(list, null), [kUnitBox, kSensor, kUnitBox]],
      [inspection.addItem(list, slab), [kUnitBox, kSensor, fitted]],
      [inspection.applyAction(list, 1, fit, slab), [kUnitBox, { ...fitted, sensor: true }]],
      [inspection.removeItem(list, 0), [kSensor]]
    ] as const) {
      assert.deepEqual(change.data.colliders, colliders);
    }
  });
});

describe("ComponentInspection with a shaded mesh", () => {
  test("swaps the material rows for the shader's uniforms and texture slots", () => {
    const uniforms = {
      speed: 1,
      tint: new THREE.Color("#2f6fd6"),
      map: new THREE.Texture()
    };

    const inspection = inspect("Mesh", {}, { uniforms });
    assert.deepEqual(paths(inspection), [
      "geometry.kind",
      "geometry.width",
      "geometry.height",
      "geometry.depth",
      "geometry.widthSegments",
      "geometry.heightSegments",
      "geometry.depthSegments",
      "castShadow",
      "receiveShadow",
      "uniforms.speed",
      "uniforms.tint",
      "texture:map"
    ]);

    const unset = rowAt(inspection, "uniforms.tint");
    const set = rowAt(inspect("Mesh", { uniforms: { tint: "#ff0000" } }, { uniforms }), "uniforms.tint");
    assert.deepEqual([unset.value, unset.fallback, set.value], ["#2f6fd6", "#2f6fd6", "#ff0000"]);
  });

  test("swaps the inputs of a field for its source once one is bound", () => {
    const uniforms = {
      banks: new THREE.Texture(),
      banksU: new THREE.Vector4(),
      banksV: new THREE.Vector4(),
      speed: 1
    };
    const banks = { component: "terrain", output: "slice" };
    const bound = inspect("Mesh", {}, { uniforms }, { banks });

    assert.deepEqual(
      paths(inspect("Mesh", {}, { uniforms })).slice(-5),
      ["bindings.banks", "texture:banks", "uniforms.banksU", "uniforms.banksV", "uniforms.speed"]
    );
    assert.deepEqual(paths(bound).slice(-2), ["bindings.banks", "uniforms.speed"]);
    assert.deepEqual(bound.rows.flatMap((row) => (row.kind === "binding" ? [row.value] : [])), [banks]);
  });
});
