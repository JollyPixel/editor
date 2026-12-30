// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Easing } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  convertSceneProperty,
  inferScenePropertyType,
  SCENE_PROPERTY_TYPES,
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

  test("convert to the default a game gets when there is no value", () => {
    for (const type of SCENE_PROPERTY_TYPES) {
      const property = new ValueProperty(type);
      assert.deepEqual(
        convertSceneProperty(null, type),
        property.capture(property.resolve(undefined)),
        type
      );
    }
  });

  test("convert to another type, keeping what carries over", () => {
    const quad = { type: "quad", direction: "out" };
    const conversions: [value: JSONValue, type: ScenePropertyType, expected: JSONValue][] = [
      [5, "Vector3", [5, 0, 0]],
      [[1, 2, 3], "Vector2", [1, 2]],
      [[7, 8], "number", 7],
      ["5", "number", 0],
      [true, "number", 1],
      [0, "boolean", false],
      [[1, 2], "string", "1, 2"],
      ["blue", "Color", "#000000"],
      [[1, 2, 3], "number[]", [1, 2, 3]],
      [4, "number[]", [4]],
      ["a, b", "string[]", ["a", "b"]],
      [[1, 2], "string[]", ["1", "2"]],
      [true, "boolean[]", [true]],
      [2, "boolean[]", [true]],
      [{ type: "sine", direction: "in" }, "Easing", { type: "sine", direction: "in" }],
      [{ type: "back", overshoot: 3 }, "Easing", { type: "back", direction: "out", overshoot: 3 }],
      ["quad", "Easing", quad],
      [{ type: "quad", direction: "sideways" }, "Easing", quad],
      [4, "Easing", { type: "linear" }]
    ];
    for (const [value, type, expected] of conversions) {
      assert.deepEqual(
        convertSceneProperty(value, type),
        expected,
        `${JSON.stringify(value)} to ${type}`
      );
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
