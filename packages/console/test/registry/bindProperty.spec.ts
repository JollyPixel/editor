// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandConsole,
  bindProperty
} from "#src/index.ts";

class Brush {
  #size = 1;

  get size(): number {
    return this.#size;
  }

  set size(
    size: number
  ) {
    this.#size = Math.min(size, 16);
  }
}

describe("bindProperty", () => {
  test("a variable reads and writes the property through its accessors", async() => {
    const commands = new CommandConsole();
    const brush = new Brush();
    commands.registerVariable("size", {
      type: "number",
      description: "Brush size",
      ...bindProperty(brush, "size")
    });

    const [entry] = await commands.submit("size 99");

    assert.equal(brush.size, 16);
    assert.equal(entry.text, "16");

    brush.size = 4;
    const [read] = await commands.submit("size");
    assert.equal(read.text, "4");
  });
});
