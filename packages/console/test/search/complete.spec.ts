// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CommandConsole } from "#src/index.ts";
import { complete } from "#src/search/complete.ts";
import {
  bindVariables,
  registerBroken
} from "../helpers/registry/stubs.ts";
import { withNested } from "../helpers/registry/withNested.ts";

function createConsole(): CommandConsole {
  const commands = new CommandConsole();
  const git = commands.registerNamespace("git");
  bindVariables(git, { autoFetch: true, remote: "origin" });
  registerBroken(git, "broken");
  git.registerVariable("flags", {
    type: "boolean[]",
    description: "",
    get: () => [true, false],
    set: () => undefined
  });
  git.registerCommand("checkout", {
    description: "Switch branch",
    args: [
      { name: "branch", type: "string", required: true, autocomplete: () => ["main", "feature one"] },
      { name: "mode", type: "enum", enumValues: ["soft", "hard"] }
    ],
    execute: () => undefined
  });
  commands.registerCommand("say", {
    description: "",
    args: [{ name: "text", type: "string", rest: true, autocomplete: () => ["hello world"] }],
    execute: () => undefined
  });
  commands.registerCommand("open", {
    description: "",
    args: [{ name: "file", type: "string", autocomplete: () => Promise.reject(new Error("offline")) }],
    execute: () => undefined
  });

  return commands;
}

async function expectLines(
  cases: Record<string, string[]>,
  commands = createConsole()
): Promise<void> {
  for (const [input, expected] of Object.entries(cases)) {
    const { items } = await complete(input, input.length, commands.scoped);

    assert.deepEqual(items.map((item) => item.text), expected, input);
  }
}

describe("complete", () => {
  test("lists commands after /, narrowed by namespace and prefix", async() => {
    await expectLines({
      "/": ["/cd", "/clear", "/git.checkout", "/help", "/open", "/revert", "/say", "/script"],
      "/g": ["/git.checkout"],
      "/git.": ["/git.checkout"],
      "/nope.": [],
      git: []
    });
  });

  test("lists the values of the argument under the caret, quoted when needed", async() => {
    await expectLines({
      "/git.checkout ": ["/git.checkout main", "/git.checkout \"feature one\""],
      "/git.checkout f": ["/git.checkout \"feature one\""],
      "/git.checkout main ": ["/git.checkout main soft", "/git.checkout main hard"],
      "/git.checkout main s": ["/git.checkout main soft"],
      "/git.checkout main hard x": [],
      "/say ": ["/say hello world"],
      "/open ": []
    });
  });

  test("falls back to the closest addresses and values when nothing matches", async() => {
    await expectLines({
      "/git.chekout": ["/git.checkout"],
      "/gti.checkout": ["/git.checkout"],
      "/git.checkout main hsrd": ["/git.checkout main hard"],
      "/git.checkout feture": ["/git.checkout \"feature one\""]
    });
  });

  test("replaces the token under the caret and puts the caret after it", async() => {
    const { registry } = createConsole();
    const argument = await complete("/git.checkout ma soft", 16, registry);
    const variable = await complete("git.autofetch", 13, registry);

    assert.deepEqual(
      [...argument.items, ...variable.items].map((item) => [item.text, item.caret, item.run]),
      [
        ["/git.checkout main soft", 18, false],
        ["git.autoFetch", 13, false]
      ]
    );
  });

  test("hints a command's signature or a variable's current value", async() => {
    const { registry } = createConsole();
    const cases: [string, string[], string | null][] = [
      ["/git.checkout main x", [], "/git.checkout <branch> [mode:soft|hard]"],
      ["git.autoFetch ", ["true", "false"], "true"],
      ["git.remote ", [], "origin"],
      ["git.remote a ", [], null],
      ["git.flags true f", ["false"], "true false"],
      ["git.broken ", ["true", "false"], null]
    ];
    for (const [input, labels, hint] of cases) {
      const list = await complete(input, input.length, registry);

      assert.deepEqual(list.items.map((item) => item.label), labels, input);
      assert.equal(list.hint, hint, input);
    }
  });

  test("lists nested commands, relative to the scope and before the root ones", async() => {
    const { commands } = withNested();
    await expectLines({ "/pixelart.": ["/pixelart.keybinds.reset"] }, commands);

    commands.enter("pixelart");
    await expectLines({ "/keybinds.": ["/keybinds.reset"] }, commands);

    commands.enter("pixelart.keybinds");
    await expectLines({ "/re": ["/reset", "/revert"] }, commands);
  });
});
