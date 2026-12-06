// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { TestStudio } from "@jolly-pixel/golem.kit/testing";
import type {
  LintScriptOptions,
  ScriptDiagnostic
} from "@jolly-pixel/scripting";

// Import Internal Dependencies
import {
  scriptAssetKind,
  shaderAssetKind
} from "#src/index.ts";
import {
  GOLEM_KINDS,
  type CodeAsset
} from "#src/golem/index.ts";

// CONSTANTS
const kDebugger = "eslint(no-debugger)";

interface OpenedScript {
  script: CodeAsset<"script">;
  linted: Array<LintScriptOptions & { text: string; }>;
}

function debuggerLint(
  text: string
): ScriptDiagnostic[] {
  const start = text.indexOf("debugger");

  return start === -1 ? [] : [
    {
      start,
      length: "debugger;".length,
      severity: "warning",
      message: "`debugger` statement is not allowed",
      code: kDebugger
    }
  ];
}

async function openScript(
  source: string,
  lint: (text: string) => ScriptDiagnostic[] | null = debuggerLint
): Promise<OpenedScript> {
  const linted: OpenedScript["linted"] = [];
  const studio = new TestStudio({ kinds: GOLEM_KINDS });
  const hosted = studio.host("scripts/Player.ts", scriptAssetKind({
    lint: (text, options) => {
      linted.push({ text, ...options });

      return Promise.resolve(lint(text));
    }
  }));
  hosted.state.replace(source);

  return {
    script: await studio.open(hosted.id, "script"),
    linted
  };
}

function intent(
  kind: string,
  name: string
) {
  const contribution = GOLEM_KINDS.find((candidate) => candidate.kind === kind);
  const found = contribution?.intents[name];
  assert.ok(found, `${kind} has no ${name} intent`);

  return found;
}

describe("CodeAsset", () => {
  test("checks the edited text with the studio's lint and the type checker, by line", async() => {
    const { script, linted } = await openScript("export const n = 1;\n");

    const check = await intent("script", "replace").run(script, {
      search: "export const n = 1;",
      replace: "export const n: number = \"one\";\ndebugger;"
    });

    assert.deepEqual(check, {
      replaced: 1,
      errors: 1,
      warnings: 1,
      linted: true,
      diagnostics: [
        {
          line: 1,
          column: 14,
          severity: "error",
          message: "Type 'string' is not assignable to type 'number'.",
          code: "ts(2322)"
        },
        {
          line: 2,
          column: 1,
          severity: "warning",
          message: "`debugger` statement is not allowed",
          code: kDebugger
        }
      ]
    });
    assert.deepEqual(linted, [
      {
        text: "export const n: number = \"one\";\ndebugger;\n",
        path: "scripts/Player.ts",
        config: null
      }
    ]);
  });

  test("answers a clean check after a write that fixes the file", async() => {
    const { script } = await openScript("debugger;\n");

    const check = await intent("script", "write").run(script, {
      text: "export const ready = true;\n"
    });

    assert.deepEqual(check, {
      errors: 0,
      warnings: 0,
      diagnostics: [],
      linted: true
    });
  });

  test("checks without editing through the check intent", async() => {
    const { script } = await openScript("debugger;\n");

    const check = await intent("script", "check").run(script, {});

    assert.deepEqual(check, await script.check());
    assert.equal((await script.check()).warnings, 1);
  });

  test("answers the type errors alone when the studio does not lint in time", async() => {
    const { script } = await openScript("export const n: number = \"one\";\n", () => null);
    mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    try {
      const checking = script.check();
      await setImmediate();
      await setImmediate();
      mock.timers.tick(15_000);
      const check = await checking;

      assert.equal(check.linted, false);
      assert.deepEqual(check.diagnostics.map(({ code }) => code), ["ts(2322)"]);
    }
    finally {
      mock.timers.reset();
    }
  });

  test("checks a shader", async() => {
    const studio = new TestStudio({ kinds: GOLEM_KINDS });
    const hosted = studio.host("shaders/Glow.tsl.ts", shaderAssetKind());
    hosted.state.replace("export const glow: number = \"x\";\n");
    const shader = await studio.open(hosted.id, "shader");

    const check = await shader.check();

    assert.ok(check.diagnostics.some(({ code }) => code === "ts(2322)"));
  });
});
