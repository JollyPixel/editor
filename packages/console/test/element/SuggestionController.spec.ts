// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CommandConsole } from "#src/index.ts";
import { SuggestionController } from "#src/element/SuggestionController.ts";
import { createControllerHost } from "../helpers/controllerHost.ts";
import {
  bindVariables,
  registerBroken
} from "../helpers/registry/stubs.ts";

function createConsole(): CommandConsole {
  const commands = new CommandConsole();
  const git = commands.registerNamespace("git", { description: "Version control" });
  bindVariables(git, { autoFetch: true }, { autoFetch: "Fetch in the background" });
  registerBroken(git, "remote");
  git.registerCommand("checkout", {
    description: "Switch branches",
    args: [
      { name: "branch", type: "string", required: true, autocomplete: () => ["main", "feature one"] }
    ],
    execute: () => undefined
  });

  return commands;
}

async function suggest(
  ...lines: string[]
): Promise<SuggestionController> {
  const commands = createConsole();
  const suggestions = new SuggestionController(createControllerHost(), {
    listbox: () => null,
    pick: () => undefined
  });
  await Promise.all(
    lines.map((line) => suggestions.refresh(commands, line, line.length))
  );

  return suggestions;
}

function walk(
  suggestions: SuggestionController,
  ...deltas: (1 | -1)[]
): number[] {
  return deltas.map((delta) => {
    suggestions.move(delta);

    return suggestions.highlight;
  });
}

describe("SuggestionController", () => {
  test("inlineCompletion continues the input with the first suggestion, in any case", async() => {
    const cases = {
      "/git.ch": "eckout",
      "/GIT.CH": "eckout",
      "/git.checkout ": "main",
      "git.auto": "Fetch",
      "/git.chekout": "",
      "/git.checkout f": "",
      "/git.checkout": "",
      "": ""
    };
    for (const [line, expected] of Object.entries(cases)) {
      const suggestions = await suggest(line);

      assert.notEqual(suggestions.items.length, 0, line);
      assert.equal(suggestions.inlineCompletion(line), expected, line);
    }
  });

  test("inlineCompletion follows the highlight, except over the browse panel", async() => {
    const completions = await suggest("/git.checkout ");
    walk(completions, 1, 1);
    assert.equal(completions.inlineCompletion("/git.checkout "), "\"feature one\"");

    const panel = await suggest("");
    walk(panel, 1);
    assert.equal(panel.inlineCompletion(""), "");
  });

  test("the highlight wraps in search results and clamps to the prompt in completions", async() => {
    const results = await suggest("git");
    const last = results.items.length - 1;
    assert.equal(results.highlight, 0);
    assert.deepEqual(walk(results, -1, 1), [last, 0]);

    const completions = await suggest("/git.checkout ");
    assert.equal(completions.highlight, -1);
    assert.deepEqual(walk(completions, 1, 1, 1, -1, -1, -1), [0, 1, 1, 0, -1, -1]);

    assert.deepEqual(walk(await suggest("zzzz"), 1), [-1]);
  });

  test("a completion that resolves after a newer refresh is dropped", async() => {
    const suggestions = await suggest("/git.checkout ", "/git.ch");

    assert.deepEqual(suggestions.items.map((item) => item.label), ["/git.checkout"]);
  });

  test("usage describes the highlighted entry", async() => {
    const cases: [string, string, string][] = [
      ["?checkout", "/git.checkout <branch>", "Switch branches"],
      ["?autofetch", "git.autoFetch <boolean> = true", "Fetch in the background"],
      ["?remote", "git.remote <boolean>", ""],
      ["?git", "git.", "Version control: 1 command, 2 variables"]
    ];
    for (const [line, usage, description] of cases) {
      assert.deepEqual((await suggest(line)).usage, { usage, description });
    }
    assert.equal((await suggest("")).usage, null);
  });
});
