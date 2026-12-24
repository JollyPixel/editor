// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ComponentData } from "../../../src/systems/scene/file/index.ts";

test("ComponentData reads each field, or its fallback when the value has another type", () => {
  function read(data: ComponentData) {
    return [
      data.number("size", 1),
      data.string("name", "none"),
      data.boolean("on", true),
      data.color("tint", "#ffffff"),
      data.choice("kind", { box: 1, ball: 2 }, "box"),
      data.object("nested")?.number("size", 1)
    ];
  }
  const fallbacks = [1, "none", true, "#ffffff", "box", undefined];
  assert.deepEqual(read(new ComponentData({})), fallbacks);
  assert.deepEqual(read(new ComponentData({
    size: NaN,
    name: 4,
    on: 0,
    tint: "red",
    kind: "toString",
    nested: [1]
  })), fallbacks);
  assert.deepEqual(read(new ComponentData({
    size: 2,
    name: "sun",
    on: false,
    tint: "#0a0B0c",
    kind: "ball",
    nested: { size: 3 }
  })), [2, "sun", false, "#0a0B0c", "ball", 3]);
});
