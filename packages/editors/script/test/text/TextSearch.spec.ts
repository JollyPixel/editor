// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TextSearch } from "#src/text/TextSearch.ts";

describe("TextSearch", () => {
  test("finds literal text, ignoring case unless told otherwise, and whole words on demand", () => {
    const source = "Player.add(player); players $player";
    const cases = [
      [{ text: "player" }, [0, 11, 20, 29]],
      [{ text: "player", matchCase: true }, [11, 20, 29]],
      [{ text: "player", wholeWord: true }, [0, 11]],
      [{ text: ".add(" }, [6]],
      [{ text: "" }, []]
    ] as const;
    for (const [options, starts] of cases) {
      assert.deepEqual(
        new TextSearch(options).matchesIn(source).map(({ start }) => start),
        starts,
        JSON.stringify(options)
      );
    }
  });

  test("replaces matches literally, one change each until there are too many", () => {
    for (const [count, changes] of [[3, 6], [2000, 2]]) {
      const source = "a-".repeat(count);
      const edit = new TextSearch({ text: "a" }).replaceAll(source, "$&b");

      assert.equal(edit.applyTo(source), "$&b-".repeat(count));
      assert.equal(edit.changes.length, changes);
    }
  });
});
