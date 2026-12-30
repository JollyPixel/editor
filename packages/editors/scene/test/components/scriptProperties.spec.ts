// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  addProperty,
  listText,
  parseList,
  removeProperty,
  renameProperty,
  scriptProperties
} from "#src/components/scriptProperties.ts";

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
