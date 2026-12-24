// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Easing } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  bindScenePropertyValue,
  inferScenePropertyType,
  parseScenePropertyValue,
  serializeScenePropertyValue,
  type BehaviorPropertyType
} from "../../../src/components/script/ScenePropertyValue.ts";
import type { JSONValue } from "../../../src/systems/scene/file/SceneFile.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";

describe("scene property values", () => {
  test("are inferred, parsed and written back unchanged", () => {
    const values: [value: JSONValue, type: BehaviorPropertyType][] = [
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
      const parsed = parseScenePropertyValue(type, value);
      assert.deepEqual(serializeScenePropertyValue(type, parsed), value, type);
    }
    for (const value of [null, [1, "a"], { x: 1 }]) {
      assert.equal(inferScenePropertyType(value), null);
    }
  });

  test("are dropped when they hold another type", () => {
    const wrong: [type: BehaviorPropertyType, value: JSONValue][] = [
      ["number", "2"],
      ["string", 2],
      ["boolean", 0],
      ["Color", "red"],
      ["Vector3", [0, 1]],
      ["Vector3", "up"],
      ["string[]", [1]],
      ["Easing", { type: "wobble" }],
      ["Sound", "theme"]
    ];
    for (const [type, value] of wrong) {
      assert.equal(parseScenePropertyValue(type, value), undefined, type);
      assert.equal(serializeScenePropertyValue(type, value), undefined, type);
    }
    assert.equal(serializeScenePropertyValue("Vector3", [0, 1, 0]), undefined);
    assert.equal(serializeScenePropertyValue("Easing", { type: "linear" }), undefined);
  });

  test("get a default when a behavior leaves them unset", () => {
    const defaults: [type: BehaviorPropertyType, value: unknown][] = [
      ["number", 0],
      ["string", ""],
      ["boolean", false],
      ["Vector2", { x: 0, y: 0 }],
      ["Color", "#000000"],
      ["Easing", Easing.linear],
      ["number[]", []],
      ["string[]", []],
      ["boolean[]", []],
      ["Sound", null],
      ["Actor", null]
    ];
    for (const [type, value] of defaults) {
      assert.deepEqual(
        bindScenePropertyValue(type, undefined, { findActor: () => null }),
        value,
        type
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
    assert.deepEqual(serializeScenePropertyValue("Vector3", new Point()), [1, 2, 3]);
  });

  test("read an easing a script can evaluate, a partial one from its type defaults", () => {
    const easeIn = parseScenePropertyValue("Easing", { type: "quad", direction: "in" });
    assert.ok(easeIn instanceof Easing);
    assert.equal(easeIn.evaluate(0.5), 0.25);
    const partial = parseScenePropertyValue("Easing", { type: "quad" });
    assert.ok(partial instanceof Easing);
    assert.deepEqual(partial.toJSON(), { type: "quad", direction: "out" });
  });

  test("write an actor as its persistent id, null once destroyed", () => {
    const door = new HeadlessWorld().createActor("door", { persistentId: "door-1" });
    assert.equal(serializeScenePropertyValue("Actor", door), "door-1");
    assert.equal(parseScenePropertyValue("Actor", "door-1"), "door-1");
    door.destroy();
    assert.equal(serializeScenePropertyValue("Actor", door), null);
  });
});
