// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandConsole,
  type ArgDef,
  type CommandContext,
  type CommandResult
} from "#src/index.ts";
import {
  run,
  transcript
} from "../helpers/execution/run.ts";
import { withClampedBrush } from "../helpers/execution/withClampedBrush.ts";

function recordCalls(
  args: readonly ArgDef[]
) {
  const commands = new CommandConsole();
  const calls: unknown[] = [];
  commands.registerNamespace("net").registerCommand("pull", {
    description: "",
    args,
    execute: (values) => {
      calls.push(values);
    }
  });

  return {
    commands,
    calls
  };
}

function withGate() {
  const commands = new CommandConsole();
  const gate = Promise.withResolvers<CommandResult>();
  const contexts: CommandContext[] = [];
  const closes: string[] = [];
  commands.on("close-requested", () => closes.push("close"));
  const net = commands.registerNamespace("net");
  const pull = net.registerCommand("pull", {
    description: "",
    closeOnExecute: true,
    execute: (_args, ctx) => {
      contexts.push(ctx);

      return gate.promise;
    }
  });

  return {
    commands,
    gate,
    contexts,
    closes,
    net,
    pull
  };
}

describe("commands", () => {
  test("arguments are coerced and passed by name", async() => {
    const { commands, calls } = recordCalls([
      { name: "delta", type: "number", required: true },
      { name: "wrap", type: "boolean" }
    ]);

    await run(commands, "/net.pull 2", "/NET.PULL -1 true");

    assert.deepEqual(calls, [{ delta: 2 }, { delta: -1, wrap: true }]);
  });

  test("a rest argument takes the remainder of the line", async() => {
    const { commands, calls } = recordCalls([
      { name: "to", type: "string", required: true },
      { name: "text", type: "string", rest: true }
    ]);

    await run(
      commands,
      "/net.pull bob hello   \"big\" world",
      "/net.pull bob \"only one\"",
      "/net.pull bob it's \"open",
      "/net.pull bob"
    );

    assert.deepEqual(calls, [
      { to: "bob", text: "hello   \"big\" world" },
      { to: "bob", text: "only one" },
      { to: "bob", text: "it's \"open" },
      { to: "bob" }
    ]);
  });

  test("input errors never reach execute and suggest the closest name", async() => {
    const { commands, calls } = recordCalls([{ name: "delta", type: "number", required: true }]);
    commands.registerVariable("size", {
      type: "number",
      description: "",
      get: () => 1,
      set: () => undefined
    });

    assert.deepEqual(
      await run(
        commands,
        "/net.pull",
        "/net.pull x",
        "/net.pull 1 2",
        "/net.pull \"1",
        "/shrink 1",
        "/net.plul",
        "/sise",
        "sise"
      ),
      [
        "error: Missing argument <delta>",
        "error: Expected a number, got \"x\"",
        "error: /net.pull takes 1 argument(s), got 2",
        "error: Unterminated quote",
        "error: Unknown command \"/shrink\"",
        "error: Unknown command \"/net.plul\". Did you mean /net.pull?",
        "error: Unknown command \"/sise\"",
        "error: \"sise\" is not a variable; commands start with /. Did you mean size?"
      ]
    );
    assert.deepEqual(calls, []);
    assert.equal(commands.history.entries.length, 8);
  });
});

describe("async commands", () => {
  test("the echo is pending and the console open until the promise resolves", async() => {
    const { commands, gate, closes } = withGate();

    const done = commands.submit("/net.pull");
    await Promise.resolve();
    assert.equal(commands.scrollback[0].pending, true);
    assert.deepEqual(closes, []);

    gate.resolve();
    await done;
    assert.equal(commands.scrollback[0].pending, false);
    assert.deepEqual(closes, ["close"]);
  });

  test("a rejecting command leaves the console open with an error entry", async() => {
    const { commands, gate, closes } = withGate();
    gate.reject(new Error("remote refused"));

    await run(commands, "/net.pull");

    assert.deepEqual(closes, []);
    assert.deepEqual(transcript(commands), ["echo: /net.pull", "error: remote refused"]);
    assert.equal(commands.scrollback[0].pending, false);
  });

  for (const owner of ["pull", "net"] as const) {
    test(`unregistering ${owner} aborts the running command, not a finished one`, async() => {
      const setup = withGate();
      const { commands, gate, contexts } = setup;

      const done = commands.submit("/net.pull");
      assert.equal(contexts[0].signal.aborted, false);
      setup[owner].unregister();
      assert.equal(contexts[0].signal.aborted, true);
      gate.resolve();
      await done;

      const finished = withGate();
      finished.gate.resolve();
      await run(finished.commands, "/net.pull");
      finished[owner].unregister();
      assert.equal(finished.contexts[0].signal.aborted, false);
    });
  }
});

test("submit resolves to the entries its own line printed, without its echo", async() => {
  const { commands } = withClampedBrush();
  commands.registerCommand("report", {
    description: "",
    execute: async(_args, ctx) => {
      ctx.print("one");
      await commands.submit("brush.size");
      ctx.error("two");
      throw new Error("three");
    }
  });

  assert.deepEqual(await run(commands, "/report", "  "), ["info: one", "error: two", "error: three"]);
  assert.equal(commands.scrollback.length, 6);
});
