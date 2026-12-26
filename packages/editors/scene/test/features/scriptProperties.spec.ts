// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  addProperty,
  convertProperty,
  listText,
  parseList,
  removeProperty,
  renameProperty,
  scriptProperties
} from "#src/features/inspector/scriptProperties.ts";

describe("scriptProperties", () => {
  test("types each stored value, as a string when no property type parses it", () => {
    const properties = scriptProperties({
      up: [0, 1, 0],
      mixed: [1, "a"],
      ease: { type: "sine", direction: "in" }
    });

    assert.deepEqual(
      properties.map(({ key, type }) => [key, type]),
      [["up", "Vector3"], ["mixed", "string"], ["ease", "Easing"]]
    );
  });

  test("lists declared properties first with their default, then the other stored keys", () => {
    const properties = scriptProperties({ extra: "kept", speed: 4 }, [
      { key: "speed", type: "number", label: "Speed", description: "", default: 1 },
      { key: "spawn", type: "Vector3", label: "Spawn", description: "", default: [0, 2, 0] }
    ]);

    assert.deepEqual(
      properties.map(({ key, type, value }) => [key, type, value]),
      [["speed", "number", 4], ["spawn", "Vector3", [0, 2, 0]], ["extra", "string", "kept"]]
    );
  });

  test("converts a value to another type, keeping what carries over", () => {
    const quad = { type: "quad", direction: "out" };
    for (const [value, type, expected] of [
      [5, "Vector3", [5, 0, 0]],
      [[1, 2, 3], "Vector2", [1, 2]],
      [[7, 8], "number", 7],
      [true, "number", 1],
      [0, "boolean", false],
      ["blue", "Color", "#ffffff"],
      [[1, 2, 3], "number[]", [1, 2, 3]],
      ["a, b", "string[]", ["a", "b"]],
      [true, "boolean[]", [true]],
      [{ type: "sine", direction: "in" }, "Easing", { type: "sine", direction: "in" }],
      [{ type: "back", overshoot: 3 }, "Easing", { type: "back", direction: "out", overshoot: 3 }],
      ["quad", "Easing", quad],
      [{ type: "quad", direction: "sideways" }, "Easing", quad],
      [4, "Easing", { type: "linear" }]
    ] as const) {
      assert.deepEqual(
        convertProperty(value as Parameters<typeof convertProperty>[0], type),
        expected,
        `${JSON.stringify(value)} to ${type}`
      );
    }
  });

  test("edits a list as comma-separated text", () => {
    assert.strictEqual(listText(["a", "b"]), "a, b");
    assert.deepEqual(parseList("1, x, 2.5,", "number[]"), [1, 2.5]);
    assert.deepEqual(parseList(" a ,, b ", "string[]"), ["a", "b"]);
    assert.deepEqual(parseList("true, no", "boolean[]"), [true, false]);
  });

  test("adds, renames in place and removes a key, refusing a taken one", () => {
    const properties = { speed: 1, jump: 2, name: "a" };

    assert.deepEqual(
      Object.entries(renameProperty(properties, "jump", " height ")),
      [["speed", 1], ["height", 2], ["name", "a"]]
    );
    assert.deepEqual(renameProperty(properties, "jump", "speed"), properties);
    assert.deepEqual(renameProperty(properties, "jump", "  "), { speed: 1, name: "a" });
    assert.deepEqual(removeProperty(properties, "jump"), { speed: 1, name: "a" });

    assert.deepEqual(addProperty(properties, " up ", [0, 1, 0]), { ...properties, up: [0, 1, 0] });
    for (const refused of ["speed", " "]) {
      assert.deepEqual(addProperty(properties, refused, 5), properties);
    }
  });
});
