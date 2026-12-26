// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

// Import Internal Dependencies
import { SourceMapFile } from "../../src/analysis/SourceMapFile.ts";
import { writeTempJson } from "../helpers/writeTempJson.ts";

describe("SourceMapFile", () => {
  test("returns null when the file has no map next to it", () => {
    assert.equal(SourceMapFile.load("missing.js"), null);
  });

  test("maps a 0-based call frame to its 1-based original line, or null when unmapped", (t) => {
    const { map, sourceA, sourceB } = loadMap(t);

    for (const [lineNumber, columnNumber, expected] of [
      [0, 0, { source: sourceA, line: 1, name: null }],
      [1, 0, { source: sourceB, line: 3, name: null }],
      [0, 4, null],
      [-1, 0, null]
    ] as const) {
      assert.deepEqual(
        map?.originalPosition({
          functionName: "",
          url: "",
          lineNumber,
          columnNumber
        }),
        expected,
        `${lineNumber}:${columnNumber}`
      );
    }
  });

  test("splits generated code into byte spans per source", (t) => {
    const { map, sourceA, sourceB } = loadMap(t);

    assert.deepEqual(Array.from(map?.generatedSpans("abcdéfg\nhij") ?? []), [
      { source: sourceA, bytes: 3 },
      { source: sourceB, bytes: 1 },
      { source: null, bytes: 4 },
      { source: sourceB, bytes: 3 }
    ]);
  });
});

function loadMap(
  t: TestContext
) {
  const file = writeTempJson(t, "bundle.js.map", {
    version: 3,
    sources: ["a.ts", "b.ts"],
    names: [],
    mappings: "AAAA,GCAA,C;AAEA"
  });

  return {
    map: SourceMapFile.load(file.replace(/\.map$/, "")),
    sourceA: new URL("a.ts", pathToFileURL(file)).href,
    sourceB: new URL("b.ts", pathToFileURL(file)).href
  };
}
