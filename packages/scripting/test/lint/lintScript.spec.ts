// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { lintScript } from "#src/lint/linter/node.ts";
import { OXLINT_CONFIG_FILE } from "#src/lint/LintScriptOptions.ts";

// CONSTANTS
const kLooseEquality = "export const same = (a: number) => a == 2;\n";

function codes(
  diagnostics: Awaited<ReturnType<typeof lintScript>>
): Array<string | null> {
  return (diagnostics ?? []).map((diagnostic) => diagnostic.code);
}

describe("lintScript", () => {
  test("reports oxlint rules at UTF-16 offsets after non-ASCII text", async() => {
    const text = "const label = \"é€😀\";\nexport const used = label;\ndebugger;\n";

    const diagnostics = await lintScript(text);

    assert.deepEqual(diagnostics, [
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

    assert.equal(diagnostics?.length, 1);
    assert.equal(diagnostics[0].severity, "error");
    assert.equal(diagnostics[0].start, "call(\n".length);
  });

  test("runs the rules of the project's config, comments allowed", async() => {
    const config = `{
      // the project's style
      "rules": { "eqeqeq": "error", },
    }`;

    const diagnostics = await lintScript(kLooseEquality, { config });

    assert.deepEqual(diagnostics?.map(({ severity, code }) => {
      return { severity, code };
    }), [
      {
        severity: "error",
        code: "eslint(eqeqeq)"
      }
    ]);
  });

  test("matches the config's overrides against the asset path", async() => {
    const config = JSON.stringify({
      rules: { eqeqeq: "error" },
      overrides: [{ files: ["scripts/legacy/**"], rules: { eqeqeq: "off" } }]
    });

    const legacy = await lintScript(kLooseEquality, {
      path: "scripts/legacy/Old.ts",
      config
    });
    const current = await lintScript(kLooseEquality, {
      path: "scripts/Player.ts",
      config
    });

    assert.deepEqual(codes(legacy), []);
    assert.deepEqual(codes(current), ["eslint(eqeqeq)"]);
  });

  test("ignores a config that loads code, with a warning, and lints with the defaults", async() => {
    const diagnostics = await lintScript("debugger;\n", {
      config: JSON.stringify({ jsPlugins: ["./plugin.js"] })
    });

    assert.deepEqual(codes(diagnostics), [OXLINT_CONFIG_FILE, "eslint(no-debugger)"]);
    assert.match(diagnostics?.[0].message ?? "", /"jsPlugins" is not supported/);
    assert.equal(diagnostics?.[0].severity, "warning");
  });

  test("ignores an override that loads JavaScript plugins", async() => {
    const diagnostics = await lintScript("debugger;\n", {
      config: JSON.stringify({ overrides: [{ files: ["**"], jsPlugins: ["x"] }] })
    });

    assert.equal(diagnostics?.[0].code, OXLINT_CONFIG_FILE);
  });

  test("ignores a config that does not parse or has unknown keys", async() => {
    const broken = await lintScript("debugger;\n", { config: "{ \"rules\": " });
    const unknown = await lintScript("debugger;\n", {
      config: JSON.stringify({ extends: ["../base.json"] })
    });
    const typo = await lintScript("debugger;\n", {
      config: JSON.stringify({ rule: {} })
    });

    for (const diagnostics of [broken, unknown, typo]) {
      assert.deepEqual(codes(diagnostics), [OXLINT_CONFIG_FILE, "eslint(no-debugger)"]);
    }
  });

  test("ignores a config oxlint rejects, with oxlint's reason", async() => {
    const diagnostics = await lintScript("debugger;\n", {
      config: JSON.stringify({ rules: { "no-such-rule": "error" } })
    });

    assert.deepEqual(codes(diagnostics), [OXLINT_CONFIG_FILE, "eslint(no-debugger)"]);
    assert.match(diagnostics?.[0].message ?? "", /Rule 'no-such-rule' not found/);
  });

  test("lints a script named like oxlint's own config without loading it", async() => {
    const text = "throw new Error(\"loaded\");\nexport default {};\n";

    for (const config of [null, JSON.stringify({ rules: { "no-such-rule": "error" } })]) {
      const diagnostics = await lintScript(text, {
        path: "oxlint.config.ts",
        config
      });

      assert.ok(Array.isArray(diagnostics));
    }
  });

  test("refuses a path outside the project", async() => {
    await assert.rejects(lintScript("", { path: "../escape.ts" }), TypeError);
  });

  test("refuses the path of the config file it writes", async() => {
    await assert.rejects(lintScript("", { path: "jolly-pixel.oxlint.json" }), TypeError);
  });
});
