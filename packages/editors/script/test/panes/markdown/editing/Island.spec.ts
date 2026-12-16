// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Island } from "#src/panes/markdown/editing/Island.ts";

describe("Island", () => {
  test("carries its source, then the one typed in its field", () => {
    const island = new Island(Island.wrap([document.createElement("table")]));
    island.enableEditing("| a |\n| - |");
    assert.equal(island.source, "| a |\n| - |");
    assert.equal(island.open, false);

    island.openSource();
    const field = island.element.querySelector("textarea");
    assert.ok(field !== null);
    assert.equal(field.value, "| a |\n| - |");
    field.value = "";

    assert.equal(island.open, true);
    assert.equal(island.source, "");
  });

  test("a rule has no source to open", () => {
    const island = new Island(Island.wrap([document.createElement("hr")]));
    island.enableEditing("---");
    island.openSource();

    assert.equal(island.open, false);
    assert.equal(island.source, "---");
  });

  test("refuses to read a source it was never given", () => {
    assert.throws(() => new Island(Island.wrap([])).source, /not enabled for editing/);
  });
});
