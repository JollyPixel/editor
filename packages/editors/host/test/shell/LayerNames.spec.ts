// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { LayerNames } from "#src/shell/LayerNames.ts";

test("LayerNames lists the named layers of a set by index, trimmed, from copies of its arrays", () => {
  const render = [" World ", "", "UI"];
  const names = new LayerNames({
    render,
    collision: []
  });
  render[0] = "Changed";
  names.toJSON().render.push("Pushed");

  assert.deepEqual(names.names("render"), { 0: "World", 2: "UI" });
  assert.deepEqual(names.names("collision"), {});
  assert.deepEqual(names.toJSON(), { render: ["World", "", "UI"], collision: [] });
});
