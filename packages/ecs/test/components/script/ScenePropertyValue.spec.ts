// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Easing } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  inferScenePropertyType,
  type ScenePropertyType
} from "../../../src/components/script/ScenePropertyValue.ts";
import { ValueProperty } from "../../../src/components/script/properties/ValueProperty.ts";
import type { JSONValue } from "../../../src/systems/scene/file/SceneFile.ts";

describe("scene property values", () => {
  test("are inferred, parsed and written back unchanged", () => {
    const values: [value: JSONValue, type: ScenePropertyType][] = [
      [2, "number"],
      [true, "boolean"],
      ["hello", "string"],
      ["#ff8800", "Color"],
      [[0, 1], "Vector2"],
      [[0, 1, 0], "Vector3"],
      [[1, 2, 3, 4], "Vector4"],
      [[1, 2, 3, 4, 5], "number[]"],
      [[], "number[]"],
      [["a", "b"], "string[]"],
      [[true, false], "boolean[]"],
      [{ type: "quad", direction: "out" }, "Easing"],
      [{ type: "steps", count: 4, fromStart: true }, "Easing"]
    ];
    for (const [value, type] of values) {
      assert.equal(inferScenePropertyType(value), type);
      const parsed = new ValueProperty(type).read({ stored: value });
      assert.deepEqual(new ValueProperty(type).capture(parsed), value, type);
    }
    for (const value of [null, [1, "a"], { x: 1 }]) {
      assert.equal(inferScenePropertyType(value), null);
    }
  });

  test("are dropped when they hold another type", () => {
    const wrong: [type: ScenePropertyType, value: JSONValue][] = [
      ["number", "2"],
      ["string", 2],
      ["boolean", 0],
      ["Color", "red"],
      ["Vector3", [0, 1]],
      ["Vector3", "up"],
      ["string[]", [1]],
      ["Easing", { type: "wobble" }]
    ];
    for (const [type, value] of wrong) {
      assert.equal(new ValueProperty(type).read({ stored: value }), undefined, type);
      assert.equal(new ValueProperty(type).capture(value), undefined, type);
    }
    assert.equal(new ValueProperty("Vector3").capture([0, 1, 0]), undefined);
    assert.equal(new ValueProperty("Easing").capture({ type: "linear" }), undefined);
  });

  test("get a default when a behavior leaves them unset", () => {
    const defaults: [type: ScenePropertyType, value: unknown][] = [
      ["number", 0],
      ["string", ""],
      ["boolean", false],
      ["Vector2", { x: 0, y: 0 }],
      ["Color", "#000000"],
      ["Easing", Easing.linear],
      ["number[]", []],
      ["string[]", []],
      ["boolean[]", []]
    ];
    for (const [type, value] of defaults) {
      assert.deepEqual(new ValueProperty(type).resolve(undefined), value, type);
    }
  });

  test("write a vector instance held by a script by its components", () => {
    class Point {
      x = 1;
      y = 2;
      z = 3;
      length = () => Math.hypot(this.x, this.y, this.z);
    }
    assert.deepEqual(new ValueProperty("Vector3").capture(new Point()), [1, 2, 3]);
  });

  test("read an easing a script can evaluate, a partial one from its type defaults", () => {
    const easeIn = new ValueProperty("Easing").read({ stored: { type: "quad", direction: "in" } });
    assert.ok(easeIn instanceof Easing);
    assert.equal(easeIn.evaluate(0.5), 0.25);
    const partial = new ValueProperty("Easing").read({ stored: { type: "quad" } });
    assert.ok(partial instanceof Easing);
    assert.deepEqual(partial.toJSON(), { type: "quad", direction: "out" });
  });
});
