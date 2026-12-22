// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { SearchQuery } from "../../../src/core/search/SearchQuery.ts";

// CONSTANTS
const kText = fc.string({
  unit: fc.constantFrom(
    ..."abcAB \u00c9\u00f1\u0130\u00df\u00c6".split(""),
    "\u{1f600}",
    "e\u0301",
    "\u00e9"
  ),
  maxLength: 14
});
const kQueryText = fc.string({
  unit: fc.constantFrom(...Array.from("abAB eÉéñ")),
  minLength: 1,
  maxLength: 4
});

function lowSurrogate(
  text: string,
  index: number
): boolean {
  const code = text.charCodeAt(index);

  return code >= 0xdc00 && code <= 0xdfff;
}

describe("SearchQuery properties", () => {
  test("a query matches exactly when it finds a range", () => {
    fc.assert(
      fc.property(kQueryText, kText, (queryText, text) => {
        const query = new SearchQuery(queryText);
        fc.pre(!query.isEmpty);

        assert.strictEqual(query.matches(text), query.rangeIn(text) !== null);
      })
    );
  });

  test("the found range spans text that is itself an equal query", () => {
    fc.assert(
      fc.property(kQueryText, kText, (queryText, text) => {
        const query = new SearchQuery(queryText);
        const range = query.rangeIn(text);
        fc.pre(range !== null);

        assert.ok(range.start >= 0 && range.start < range.end && range.end <= text.length);
        const found = text.slice(range.start, range.end);
        assert.ok(!lowSurrogate(text, range.start), "range splits a character");
        assert.ok(!lowSurrogate(text, range.end), "range splits a character");
        assert.ok(new SearchQuery(found).equals(query), found);
      })
    );
  });

  test("a label containing the query text in any case or accent matches it", () => {
    fc.assert(
      fc.property(kText, kQueryText, kText, fc.boolean(), (before, queryText, after, upper) => {
        const query = new SearchQuery(queryText);
        fc.pre(!query.isEmpty);
        const middle = upper ? queryText.toUpperCase() : queryText.normalize("NFD");

        assert.ok(query.matches(`${before}${middle}${after}`));
      })
    );
  });

  test("an empty query matches everything and finds no range", () => {
    fc.assert(
      fc.property(fc.constantFrom("", " ", "\t", "  "), kText, (queryText, text) => {
        const query = new SearchQuery(queryText);

        assert.ok(query.isEmpty && query.matches(text) && query.rangeIn(text) === null);
      })
    );
  });
});
