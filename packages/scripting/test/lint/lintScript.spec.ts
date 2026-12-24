// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { lintScript } from "#src/lint/linter/node.ts";
import { OXLINT_CONFIG_FILE } from "#src/lint/LintScriptOptions.ts";

describe("lintScript", () => {
  test("reports oxlint rules at UTF-16 offsets after non-ASCII text", async() => {
    const text = "const label = \"é€😀\";\nexport const used = label;\ndebugger;\n";

    assert.deepEqual(await lintScript(text), [
      {
        start: text.indexOf("debugger"),
        length: "debugger;".length,
        severity: "warning",
        message: "`debugger` statement is not allowed",
        code: "eslint(no-debugger)"
      }
    ]);
  });

  test("reports a syntax error as an error", async() => {
    const diagnostics = await lintScript("call(\n");

    assert.deepEqual(
      diagnostics?.map(({ start, severity, code }) => [start, severity, code]),
      [["call(\n".length, "error", null]]
    );
  });

  test("runs the project's rules, matching its overrides against the asset path", async() => {
    const config = `{
      // the project's style
      "rules": { "eqeqeq": "error" },
      "overrides": [{ "files": ["scripts/legacy/**"], "rules": { "eqeqeq": "off" } }],
    }`;
    const [legacy, current] = await Promise.all(
      ["scripts/legacy/Old.ts", "scripts/Player.ts"].map(
        (path) => lintScript("export const same = (a: number) => a == 2;\n", { path, config })
      )
    );

    assert.deepEqual(legacy, []);
    assert.deepEqual(
      current?.map(({ severity, code }) => [severity, code]),
      [["error", "eslint(eqeqeq)"]]
    );
  });

  test("ignores a config it refuses, with the reason, and lints with the defaults", async() => {
    const cases: Array<[config: string, reason: RegExp]> = [
      ["{ \"jsPlugins\": [\"./plugin.js\"] }", /"jsPlugins" is not supported/],
      ["{ \"overrides\": [{ \"files\": [], \"jsPlugins\": [\"x\"] }] }", /"jsPlugins" is not supported/],
      ["{ \"extends\": [\"../base.json\"] }", /"extends" is not supported/],
      ["{ \"rules\": ", /expected/],
      ["{ \"rule\": {} }", /Invalid input/],
      ["{ \"rules\": { \"no-such-rule\": \"error\" } }", /ignored: Rule 'no-such-rule' not found/]
    ];

    await Promise.all(cases.map(async([config, reason]) => {
      const [warning, ...others] = await lintScript("debugger;\n", { config }) ?? [];

      assert.deepEqual([warning.code, warning.severity], [OXLINT_CONFIG_FILE, "warning"], config);
      assert.match(warning.message, reason);
      assert.deepEqual(others.map(({ code }) => code), ["eslint(no-debugger)"], config);
    }));
  });

  test("lints a script named like oxlint's own config without loading it", async() => {
    const text = "throw new Error(\"loaded\");\nexport default {};\n";

    assert.ok(Array.isArray(await lintScript(text, { path: "oxlint.config.ts" })));
  });

  test("refuses a path outside the project, or that of the config file it writes", async() => {
    const paths = [
      "../escape.ts",
      "scripts\\..\\..\\escape.ts",
      "..",
      ".",
      "/escape.ts",
      "C:\\escape.ts",
      "./jolly-pixel.oxlint.json"
    ];

    for (const path of paths) {
      await assert.rejects(lintScript("", { path }), TypeError, path);
    }
  });
});
