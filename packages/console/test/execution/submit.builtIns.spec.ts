// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CommandConsole } from "#src/index.ts";
import { run } from "../helpers/execution/run.ts";
import { withClampedBrush } from "../helpers/execution/withClampedBrush.ts";

describe("built-ins", () => {
  test("/clear empties the scrollback, until a registration overwrites it", async() => {
    const { commands } = withClampedBrush();

    await run(commands, "brush.size", "/clear");
    assert.deepEqual(commands.scrollback, []);

    commands.registerCommand("clear", {
      description: "",
      execute: (_args, ctx) => ctx.print("custom")
    });
    assert.deepEqual(await run(commands, "/clear"), ["info: custom"]);
  });

  test("/help describes a command, a namespace or a variable", async() => {
    const { commands } = withClampedBrush();
    commands.registerNamespace("chat", { description: "Chat" }).registerCommand("say", {
      description: "Say something",
      args: [
        { name: "to", type: "string", required: true },
        { name: "tone", type: "enum", enumValues: ["loud", "soft"] },
        { name: "text", type: "string", rest: true }
      ],
      execute: () => undefined
    });

    assert.deepEqual(await run(commands, "/help chat.say", "/help chat", "/help brush.size", "/help nope"), [
      "info: /chat.say <to> [tone:loud|soft] [text...]  Say something",
      "info: chat: Chat\nCommands\n  /chat.say <to> [tone:loud|soft] [text...]  Say something",
      "info: brush.size <number>  Brush size",
      "error: Nothing is registered as \"nope\""
    ]);
  });

  test("/help with no name lists namespaces and root entries", async() => {
    const { commands } = withClampedBrush();

    assert.deepEqual(await run(commands, "/help"), [
      [
        "info: Namespaces",
        "  brush",
        "Commands",
        "  /cd [namespace]         Enter a namespace; .. goes up, no name returns to the root",
        "  /clear                  Clear the scrollback",
        "  /help [name]            List namespaces and commands, or describe one",
        "  /revert [count:number]  Undo the last changes made from the console",
        "  /script [namespace]     Edit variables together as a script, then save or cancel"
      ].join("\n")
    ]);
  });
});

test("open, close, registration and output each emit their own event", async() => {
  const events: string[] = [];
  const commands = new CommandConsole();
  const names = ["open-requested", "close-requested", "registry-changed", "scrollback-changed"] as const;
  for (const name of names) {
    commands.on(name, () => events.push(name));
  }

  commands.open();
  commands.close();
  commands.registerNamespace("a");
  await run(commands, "/help");

  assert.deepEqual(events, [
    "open-requested",
    "close-requested",
    "registry-changed",
    "scrollback-changed",
    "scrollback-changed"
  ]);
});
