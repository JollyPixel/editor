// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { TextEdit } from "@jolly-pixel/asset.script/client";
import type { ScriptDiagnostic } from "@jolly-pixel/scripting";

// Import Internal Dependencies
import { CodeDiagnostics } from "#src/language/CodeDiagnostics.ts";
import { TextLines } from "#src/text/TextLines.ts";

function diagnostic(
  start: number,
  length: number,
  severity: ScriptDiagnostic["severity"] = "error"
): ScriptDiagnostic {
  return {
    start,
    length,
    severity,
    message: `at ${start}`,
    code: null
  };
}

function spans(
  diagnostics: CodeDiagnostics
): number[][] {
  return diagnostics.all.map(({ start, length }) => [start, length]);
}

describe("CodeDiagnostics", () => {
  test("merges both sources by offset and replaces one source without the other", () => {
    const diagnostics = new CodeDiagnostics();
    let changes = 0;
    diagnostics.on("change", () => changes++);

    diagnostics.replace("types", [diagnostic(10, 2)]);
    diagnostics.replace("lint", [diagnostic(4, 1, "warning")]);
    diagnostics.replace("types", [diagnostic(20, 3)]);

    assert.deepEqual(spans(diagnostics), [[4, 1], [20, 3]]);
    assert.equal(changes, 3);
  });

  test("follows an edit: text typed before a span moves it, text typed at its end stays out", () => {
    const cases = [
      ["typed around", new TextEdit([{ at: 7, insert: "!" }, { at: 0, insert: "ab" }]), "input", [[6, 3]]],
      ["typed at its start", TextEdit.insertion(4, "x"), "input", [[5, 3]]],
      ["deleted", TextEdit.deletion(2, "xxxxxx"), "input", [[2, 0]]],
      ["loaded", TextEdit.insertion(0, "// loaded\n"), "load", []]
    ] as const;
    for (const [name, edit, origin, expected] of cases) {
      const diagnostics = new CodeDiagnostics();
      diagnostics.replace("lint", [diagnostic(4, 3)]);
      let changes = 0;
      diagnostics.on("change", () => changes++);

      diagnostics.follow({ edit, origin, author: null });
      assert.deepEqual(spans(diagnostics), expected, name);
      assert.equal(changes, 1, name);
    }
  });

  test("finds the diagnostics under an offset, and the worst of a line, empty spans included", () => {
    const diagnostics = new CodeDiagnostics();
    diagnostics.replace("lint", [
      diagnostic(2, 4, "warning"),
      diagnostic(10, 1, "warning")
    ]);
    diagnostics.replace("types", [diagnostic(9, 0)]);

    const problems = diagnostics.showing("all");
    assert.deepEqual(
      [4, 9, 7].map((offset) => problems.at(offset).map(({ start }) => start)),
      [[2], [9], []]
    );
    const lines = new TextLines("ab cdef\nghi j\nklm");
    assert.deepEqual(
      [0, 1, 2].map((line) => problems.lineSeverity(lines, line)),
      ["warning", "error", null]
    );

    assert.deepEqual(
      (["errors", "none"] as const).map((shown) => (
        diagnostics.showing(shown).within(0, 20).map(({ start }) => start)
      )),
      [[9], []]
    );
    assert.equal(diagnostics.all.length, 3);
  });
});
