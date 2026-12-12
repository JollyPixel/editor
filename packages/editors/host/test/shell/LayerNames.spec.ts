// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { LayerNames } from "#src/shell/LayerNames.ts";

describe("LayerNames", () => {
  test("lists the named layers of one set by index, trimmed, leaving out empty ones", () => {
    const names = new LayerNames({
      render: [" World ", "", "UI"],
      collision: []
    });

    assert.deepEqual(names.names("render"), { 0: "World", 2: "UI" });
    assert.deepEqual(names.names("collision"), {});
  });

  test("copies the arrays it is given and returns copies", () => {
    const render = ["World"];
    const names = new LayerNames({
      render,
      collision: []
    });
    render[0] = "Changed";
    names.toJSON().render.push("UI");

    assert.deepEqual(names.toJSON(), { render: ["World"], collision: [] });
  });
});
