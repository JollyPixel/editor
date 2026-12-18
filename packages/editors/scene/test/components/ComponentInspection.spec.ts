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
import { ComponentChange } from "@jolly-pixel/asset.scene/client";
import type { ContentBounds } from "@jolly-pixel/editor.host/scene";

// Import Internal Dependencies
import {
  inspect,
  itemRow,
  listAt,
  paths,
  rowAt
} from "../helpers/components/componentInspection.ts";

// CONSTANTS
const kUnitBoxCollider = {
  shape: {
    type: "box",
    halfExtents: { x: 0.5, y: 0.5, z: 0.5 }
  },
  offset: { x: 0, y: 0, z: 0 },
  friction: 0.5,
  restitution: 0,
  density: 1,
  sensor: false,
  groups: { memberships: 0xFFFF, filter: 0xFFFF }
};

const kWideSlab: ContentBounds = {
  min: { x: -1, y: 0, z: -3 },
  max: { x: 1, y: 0.5, z: 1 }
};

describe("ComponentInspection", () => {
  test("shows the light fields of the light's kind", () => {
    const spot = paths(inspect("Light", { kind: "spot" }));
    const hemisphere = paths(inspect("Light", { kind: "hemisphere" }));

    assert.ok(spot.includes("angle") && spot.includes("castShadow"));
    assert.ok(!spot.includes("groundColor"));
    assert.ok(hemisphere.includes("groundColor"));
    assert.ok(!hemisphere.includes("castShadow"));
  });

  test("writes a top-level field as a one-field patch and unsets it when set back to its default", () => {
    const inspection = inspect("Light", { kind: "point", intensity: 3 });
    const intensity = rowAt(inspection, "intensity");

    assert.deepEqual(inspection.edit(intensity, 2), new ComponentChange({ data: { intensity: 2 } }));
    assert.deepEqual(
      inspection.edit(intensity, LIGHT_DEFAULTS.intensity),
      new ComponentChange({ unset: ["intensity"] })
    );
  });

  test("merges a nested field into the stored object, not the parsed defaults", () => {
    const inspection = inspect("Mesh", { geometry: { kind: "sphere", radius: 2 } });

    assert.deepEqual(
      inspection.edit(rowAt(inspection, "geometry", "widthSegments"), 8),
      new ComponentChange({ data: { geometry: { kind: "sphere", radius: 2, widthSegments: 8 } } })
    );
  });

  test("drops the previous geometry's fields when the geometry kind changes", () => {
    const inspection = inspect("Mesh", { geometry: { kind: "box", width: 3 } });

    assert.deepEqual(
      inspection.edit(rowAt(inspection, "geometry", "kind"), "torus"),
      new ComponentChange({ data: { geometry: { kind: "torus" } } })
    );
  });

  test("reads a nested field's default from its object's kind", () => {
    const radius = rowAt(
      inspect("Mesh", { geometry: { kind: "sphere", radius: 4 } }),
      "geometry",
      "radius"
    );

    assert.strictEqual(radius.value, 4);
    assert.strictEqual(radius.fallback, MESH_GEOMETRY_DEFAULTS.sphere.radius);
  });

  test("writes the whole list back when a nested field of an item changes", () => {
    const inspection = inspect("RigidBody", {});
    const colliders = listAt(inspection, "colliders");
    const halfExtents = itemRow(colliders, 0, "shape", "halfExtents");

    assert.deepEqual(halfExtents.value, { x: 0.5, y: 0.5, z: 0.5 });
    assert.deepEqual(
      inspection.editItem(colliders, 0, halfExtents, { x: 2, y: 0.5, z: 0.5 }),
      new ComponentChange({
        data: {
          colliders: [
            {
              ...kUnitBoxCollider,
              shape: {
                type: "box",
                halfExtents: { x: 2, y: 0.5, z: 0.5 }
              }
            }
          ]
        }
      })
    );
  });

  test("shows a camera's culling mask as a layer grid over every layer by default", () => {
    const cullingMask = rowAt(inspect("Camera", {}), "cullingMask");

    assert.equal(cullingMask.row.control, "layers");
    assert.equal(cullingMask.value, 0xFFFFFFFF);
  });

  test("shows a collider's collision layer and mask as 16-cell layer grids", () => {
    const colliders = listAt(inspect("RigidBody", { colliders: [kUnitBoxCollider] }), "colliders");
    const memberships = itemRow(colliders, 0, "groups", "memberships");
    const filter = itemRow(colliders, 0, "groups", "filter");

    assert.deepEqual(
      [memberships.row.control, memberships.row.label, filter.row.label],
      ["layers", "Collision layer", "Collision mask"]
    );
    assert.equal(memberships.row.control === "layers" && memberships.row.count, 16);
    assert.equal(filter.value, 0xFFFF);
  });

  test("drops the previous shape's fields when an item's shape type changes", () => {
    const inspection = inspect("RigidBody", { colliders: [kUnitBoxCollider] });
    const colliders = listAt(inspection, "colliders");

    const change = inspection.editItem(
      colliders,
      0,
      itemRow(colliders, 0, "shape", "type"),
      "sphere"
    );
    const sphere = listAt(inspect("RigidBody", change.applyTo({})), "colliders");

    assert.deepEqual(change.data.colliders, [
      {
        ...kUnitBoxCollider,
        shape: { type: "sphere" }
      }
    ]);
    assert.strictEqual(itemRow(sphere, 0, "shape", "radius").value, 0.5);
  });

  test("reads an item field's default from that item's shape type", () => {
    const colliders = listAt(inspect("RigidBody", {
      colliders: [
        kUnitBoxCollider,
        {
          shape: {
            type: "capsule",
            halfHeight: 2,
            radius: 1
          }
        }
      ]
    }), "colliders");
    const halfHeight = itemRow(colliders, 1, "shape", "halfHeight");

    assert.strictEqual(halfHeight.value, 2);
    assert.strictEqual(halfHeight.fallback, 0.5);
    assert.deepEqual(
      itemRow(colliders, 0, "shape", "halfExtents").fallback,
      kUnitBoxCollider.shape.halfExtents
    );
  });

  test("appends the seed and removes an item by its position", () => {
    const sensor = {
      ...kUnitBoxCollider,
      sensor: true
    };
    const inspection = inspect("RigidBody", { colliders: [kUnitBoxCollider, sensor] });
    const colliders = listAt(inspection, "colliders");

    assert.deepEqual(
      inspection.addItem(colliders, null).data.colliders,
      [kUnitBoxCollider, sensor, kUnitBoxCollider]
    );
    assert.deepEqual(inspection.removeItem(colliders, 0).data.colliders, [sensor]);
  });

  test("fits an added collider and the Fit to mesh action to the content bounds", () => {
    const sensor = {
      ...kUnitBoxCollider,
      sensor: true
    };
    const inspection = inspect("RigidBody", { colliders: [kUnitBoxCollider, sensor] });
    const colliders = listAt(inspection, "colliders");
    const [fit] = colliders.row.actions ?? [];
    assert.ok(fit, "the colliders list has no item action");
    const fitted = {
      ...kUnitBoxCollider,
      shape: {
        type: "box",
        halfExtents: { x: 1, y: 0.25, z: 2 }
      },
      offset: { x: 0, y: 0.25, z: -1 }
    };

    assert.deepEqual(
      inspection.addItem(colliders, kWideSlab).data.colliders,
      [kUnitBoxCollider, sensor, fitted]
    );
    assert.deepEqual(
      inspection.applyAction(colliders, 1, fit, kWideSlab).data.colliders,
      [kUnitBoxCollider, { ...fitted, sensor: true }]
    );
  });
});

describe("ComponentInspection with a shaded mesh", () => {
  const kShader: Pick<Shader, "uniforms"> = {
    uniforms: {
      speed: 1,
      tint: new THREE.Color("#2f6fd6"),
      map: new THREE.Texture()
    }
  };

  test("swaps the material rows for the shader's uniforms and texture slots", () => {
    assert.deepEqual(paths(inspect("Mesh", {}, kShader)), [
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
  });

  test("swaps the inputs of a field for its source once one is bound", () => {
    const shader = {
      uniforms: {
        banks: new THREE.Texture(),
        banksU: new THREE.Vector4(),
        banksV: new THREE.Vector4(),
        speed: 1
      }
    };
    const banks = { component: "terrain", output: "slice" };
    const unbound = inspect("Mesh", {}, shader);
    const bound = inspect("Mesh", {}, shader, { banks });

    assert.deepEqual(
      paths(unbound).slice(-5),
      ["bindings.banks", "texture:banks", "uniforms.banksU", "uniforms.banksV", "uniforms.speed"]
    );
    assert.deepEqual(paths(bound).slice(-2), ["bindings.banks", "uniforms.speed"]);
    assert.deepEqual(
      bound.rows.flatMap((row) => (row.kind === "binding" ? [row.value] : [])),
      [banks]
    );
  });

  test("shows a uniform's declared default until the data sets it", () => {
    const unset = rowAt(inspect("Mesh", {}, kShader), "uniforms", "tint");
    const set = rowAt(inspect("Mesh", { uniforms: { tint: "#ff0000" } }, kShader), "uniforms", "tint");

    assert.deepEqual([unset.value, unset.fallback], ["#2f6fd6", "#2f6fd6"]);
    assert.strictEqual(set.value, "#ff0000");
  });

  test("writes a uniform into the stored uniforms object", () => {
    const inspection = inspect("Mesh", { uniforms: { tint: "#ff0000" } }, kShader);

    assert.deepEqual(
      inspection.edit(rowAt(inspection, "uniforms", "speed"), 3),
      new ComponentChange({ data: { uniforms: { tint: "#ff0000", speed: 3 } } })
    );
  });
});
