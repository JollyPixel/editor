// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type { AssetKindHandler } from "@jolly-pixel/asset-server";
import { TestStudio } from "@jolly-pixel/golem.kit/testing";
import type {
  LintScriptOptions,
  ScriptDiagnostic
} from "@jolly-pixel/scripting";

// Import Internal Dependencies
import {
  scriptAssetKind,
  shaderAssetKind,
  textAssetKind,
  type ScriptText
} from "#src/index.ts";
import {
  GOLEM_KINDS,
  TextMatchError,
  type TextKind
} from "#src/golem/index.ts";
import { SCRIPT_CARET_PRESENCE_KEY } from "#src/network/client.ts";

// CONSTANTS
const kSource = "let a = 1;\nlet b = a;\n";
const kDebugger = {
  severity: "warning",
  message: "`debugger` statement is not allowed",
  code: "eslint(no-debugger)"
} as const;

async function open<TKind extends TextKind>(
  kind: TKind,
  path: string,
  handler: AssetKindHandler<ScriptText, any, any>,
  source: string
) {
  const studio = new TestStudio({ kinds: GOLEM_KINDS });
  const { id, state, room } = studio.host(path, handler);
  state.replace(source);
  const asset = await studio.open(id, kind);
  const intents = GOLEM_KINDS.find((candidate) => candidate.kind === kind)?.intents;
  assert.ok(intents);

  return {
    asset,
    state,
    room,
    run: (intent: string, input: object) => intents[intent].run(asset, input)
  };
}

function openText(
  source: string
) {
  return open("text", "notes/todo.md", textAssetKind(), source);
}

async function openScript(
  source: string,
  answers = true
) {
  const linted: Array<LintScriptOptions & { text: string; }> = [];
  const handler = scriptAssetKind({
    lint: (text, options) => {
      linted.push({ text, ...options });
      const start = text.indexOf("debugger");
      const diagnostics: ScriptDiagnostic[] = start === -1 ?
        [] :
        [{ ...kDebugger, start, length: "debugger;".length }];

      return Promise.resolve(answers ? diagnostics : null);
    }
  });

  return { ...await open("script", "scripts/Player.ts", handler, source), linted };
}

describe("text intents", () => {
  test("replace changes a unique search, or every occurrence when asked, as LF text", async() => {
    const { asset, state, run } = await openText(kSource);

    assert.equal(await run("replace", { search: "= 1;\r\nlet b", replace: "= 2;\r\nconst b" }), 1);
    assert.equal(await run("replace", { search: "a", replace: "alpha", all: true }), 2);
    assert.equal(await run("replace", { search: " alpha;", replace: "" }), 1);
    await asset.settled();

    assert.equal(state.text, "let alpha = 2;\nconst b =\n");
  });

  test("replace sends nothing for a search that is missing, repeated or empty", async() => {
    const { asset, room, run } = await openText(kSource);

    for (const [search, matches] of [["let c", 0], ["let", 2]] as const) {
      await assert.rejects(
        run("replace", { search, replace: "const" }),
        (error) => error instanceof TextMatchError && error.matches === matches,
        search
      );
    }
    await assert.rejects(asset.replace({ search: "", replace: "x" }), TypeError);
    assert.deepEqual(room.sent, []);
  });

  test("write sends the changed part of a new text, with the golem's caret after it", async() => {
    const { asset, state, room, run } = await openText("- buy bread\n");

    await run("write", { text: "- buy milk\r\n" });
    await run("write", { text: "- buy milk\n" });
    await asset.settled();

    assert.equal(state.text, "- buy milk\n");
    assert.equal(room.sent.length, 1);
    assert.deepEqual(room.presence, {
      [SCRIPT_CARET_PRESENCE_KEY]: { anchor: 10, head: 10 }
    });
  });

  test("lines reads a range counted from 1", async() => {
    const { asset, run } = await openText("one\ntwo\nthree\nfour");

    for (const [input, from, to, text] of [
      [{}, 1, 4, asset.read()],
      [{ from: 2, to: 3 }, 2, 3, "two\nthree"],
      [{ from: 3, to: 9 }, 3, 4, "three\nfour"]
    ] as const) {
      assert.deepEqual(await run("lines", input), { from, to, lineCount: 4, text });
    }
    assert.equal(asset.lines({ from: 9 }).text, "");
    assert.throws(() => asset.lines({ from: 0 }), RangeError);
    assert.throws(() => asset.lines({ from: 3, to: 2 }), RangeError);
  });
});

describe("code intents", () => {
  test("replace checks the edited text with the studio's lint and the type checker, by line", async() => {
    const { linted, run } = await openScript("export const n = 1;\n");

    const check = await run("replace", {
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
        { line: 2, column: 1, ...kDebugger }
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

  test("check leaves the file as it is, and write answers a clean check once it is fixed", async() => {
    const { room, run } = await openScript("debugger;\n");

    assert.partialDeepStrictEqual(await run("check", {}), { errors: 0, warnings: 1 });
    assert.ok(room.sent.every((message) => !Object.hasOwn(Object(message), "changes")));
    assert.deepEqual(await run("write", { text: "export const ready = true;\n" }), {
      errors: 0,
      warnings: 0,
      diagnostics: [],
      linted: true
    });
  });

  test("answers the type errors alone when the studio does not lint in time", async(t) => {
    const { asset, room } = await openScript("export const n: number = \"one\";\n", false);
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    const checking = asset.check();
    await setImmediate();
    await setImmediate();
    t.mock.timers.tick(15_000);
    const { linted, diagnostics } = await checking;

    assert.equal(linted, false);
    assert.deepEqual(diagnostics.map(({ code }) => code), ["ts(2322)"]);
    assert.ok(room.sent.length > 1, "asks again while it waits");
  });

  test("check a shader", async() => {
    const { asset } = await open(
      "shader",
      "shaders/Glow.tsl.ts",
      shaderAssetKind(),
      "export const glow: number = \"x\";\n"
    );
    const { diagnostics } = await asset.check();

    assert.ok(diagnostics.some(({ code }) => code === "ts(2322)"));
  });
});
