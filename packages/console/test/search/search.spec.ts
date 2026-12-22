// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CommandConsole } from "#src/index.ts";
import { search } from "#src/search/search.ts";
import {
  bindVariables,
  stubCommands
} from "../helpers/registry/stubs.ts";

function createConsole(): CommandConsole {
  const commands = new CommandConsole();
  const brush = commands.registerNamespace("brush", { description: "Voxel brush" });
  bindVariables(brush, { size: 1, shape: "cube" }, {
    size: "Brush size in voxels",
    shape: "Brush shape"
  });
  brush.registerCommand("grow", {
    description: "Grow or shrink the brush",
    args: [{ name: "delta", type: "number", required: true }],
    execute: () => undefined
  });
  stubCommands(brush, { reset: "Restore the default size" });
  bindVariables(commands, { theme: "dark", boxel: 1 }, { theme: "Editor colour scheme" });

  return commands;
}

describe("search", () => {
  const { registry } = createConsole();

  function labels(
    query: string
  ): string[] {
    return search(query, registry).map((result) => result.label);
  }

  test("ranks names by tier, then descriptions, then typos", () => {
    const [first, ...rest] = search("brush", registry);

    assert.deepEqual([first.label, first.tier], ["brush", 1]);
    assert.deepEqual(rest.map((result) => result.tier), [2, 2, 2, 2]);
    assert.deepEqual(labels("bs").slice(0, 2), ["brush.size", "brush.shape"]);
    assert.deepEqual(labels("size"), ["brush.size", "/brush.reset"]);
    assert.equal(search("size", registry)[1].match.field, "detail");
    assert.deepEqual(labels("voxel"), ["brush", "brush.size", "boxel"]);
  });

  test("ignores an empty query and scattered letters of a description", () => {
    assert.deepEqual(labels("  "), []);
    assert.deepEqual(labels("colour"), ["theme"]);
    assert.deepEqual(labels("clrs"), []);
  });

  test("a limit keeps the leading results of the full ranking", () => {
    const commands = createConsole();
    const bulk = commands.registerNamespace("bulk", { description: "Bulk brush items" });
    for (let index = 0; index < 30; index++) {
      const name = `item${(index * 7) % 30}`;
      bindVariables(bulk, { [name]: index }, { [name]: index % 2 === 0 ? "Brush item" : "Other" });
    }

    for (const query of ["b", "item", "bulk.itme"]) {
      const full = search(query, commands.registry);
      assert.ok(full.length > 12, query);
      for (const limit of [0, 1, 5, 12]) {
        assert.deepEqual(search(query, commands.registry, limit), full.slice(0, limit));
      }
    }
  });

  test("a result holds what picking it inserts and the label ranges to mark", () => {
    const cases: [string, string, boolean, number[]][] = [
      ["/brush.reset", "/brush.reset", true, [1, 12]],
      ["/brush.grow", "/brush.grow ", false, [1, 11]],
      ["brush.size", "brush.size", false, [0, 10]],
      ["brush", "brush.", false, [0, 5]]
    ];
    for (const [label, text, run, [start, end]] of cases) {
      const [result] = search(label.replace("/", ""), registry);

      assert.deepEqual([result.label, result.text, result.run], [label, text, run]);
      assert.deepEqual(result.match.ranges, [{ start, end }]);
    }

    const [typo] = search("brush.sise", registry);
    assert.deepEqual([typo.label, typo.tier, typo.match.ranges], ["brush.size", 6, []]);
  });
});
