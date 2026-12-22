// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandConsole,
  bindProperty
} from "#src/index.ts";
import { run } from "../helpers/execution/run.ts";
import { withClampedBrush } from "../helpers/execution/withClampedBrush.ts";

function withGrow() {
  const { commands, brush, namespace } = withClampedBrush();
  const grow = namespace.registerCommand("grow", {
    description: "",
    args: [{ name: "delta", type: "number", required: true }],
    execute: ({ delta }) => {
      brush.size += delta;

      return () => {
        brush.size -= delta;
      };
    }
  });

  return {
    commands,
    brush,
    grow
  };
}

describe("/revert", () => {
  test("undoes the newest change first, count changes at a time", async() => {
    const { commands, brush } = withGrow();
    await run(commands, "/brush.grow 2", "brush.mode rotateY", "/brush.grow 3");

    assert.deepEqual(await run(commands, "/revert 2"), [
      "info: Reverted /brush.grow 3",
      "info: Reverted brush.mode rotateY"
    ]);
    assert.deepEqual({ ...brush }, { size: 3, mode: "build" });
    assert.deepEqual(await run(commands, "/revert", "/revert"), [
      "info: Reverted /brush.grow 2",
      "info: Nothing to revert"
    ]);
    assert.equal(brush.size, 1);
  });

  test("skips lines that changed nothing or cannot be undone", async() => {
    const { commands, brush } = withGrow();
    await run(commands, "brush.size 4", "brush.size", "/help", "brush.size 4");
    await run(commands, "brush.size 99", "brush.size 99", "brush.mode nope");

    assert.deepEqual(await run(commands, "/revert 3"), [
      "info: Reverted brush.size 99",
      "info: Reverted brush.size 4",
      "info: Reverted 2 of 3"
    ]);
    assert.equal(brush.size, 1);
  });

  test("restores the items a list held before the write", async() => {
    const tags = ["two words", "b"];
    const commands = new CommandConsole();
    commands.registerVariable("tags", {
      type: "string[]",
      description: "",
      get: () => tags,
      set: (value) => {
        tags.splice(0, tags.length, ...value);
      }
    });
    await run(commands, "tags c d", "tags c d");

    assert.deepEqual(await run(commands, "/revert 2"), [
      "info: Reverted tags c d",
      "info: Reverted 1 of 2"
    ]);
    assert.deepEqual(tags, ["two words", "b"]);
  });

  test("rejects a count that is not a positive whole number", async() => {
    const { commands, brush } = withGrow();

    assert.deepEqual(await run(commands, "/brush.grow 2", "/revert 0", "/revert 1.5"), [
      "error: Expected a positive whole number, got 0",
      "error: Expected a positive whole number, got 1.5"
    ]);
    assert.equal(brush.size, 3);
  });

  test("skips a change whose command or variable is no longer registered", async() => {
    const { commands, brush, grow } = withGrow();
    const state = { fps: 30 };
    const fps = commands.registerVariable("fps", {
      type: "number",
      description: "",
      ...bindProperty(state, "fps")
    });
    await run(commands, "brush.mode rotateY", "/brush.grow 2", "fps 60");
    grow.unregister();
    fps.unregister();

    assert.deepEqual(await run(commands, "/revert"), [
      "error: Skipped fps 60: fps is no longer registered",
      "error: Skipped /brush.grow 2: /brush.grow is no longer registered",
      "info: Reverted brush.mode rotateY"
    ]);
    assert.deepEqual({ ...brush }, { size: 3, mode: "build" });
  });

  test("stops at a revert that fails and drops it", async() => {
    const { commands } = withGrow();
    commands.registerCommand("break", {
      description: "",
      execute: () => () => {
        throw new Error("too late");
      }
    });

    assert.deepEqual(
      await run(commands, "brush.mode rotateY", "/break", "/revert 2", "/revert"),
      [
        "info: rotateY",
        "error: Could not revert /break: too late",
        "info: Reverted brush.mode rotateY"
      ]
    );
  });

  test("waits for an async revert before the next one", async() => {
    const commands = new CommandConsole();
    const events: string[] = [];
    commands.registerCommand("step", {
      description: "",
      args: [{ name: "name", type: "string", required: true }],
      execute: async({ name }) => async() => {
        events.push(`${name} started`);
        await Promise.resolve();
        events.push(`${name} done`);
      }
    });

    await run(commands, "/step a", "/step b", "/revert 2");

    assert.deepEqual(events, ["b started", "b done", "a started", "a done"]);
  });

  test("keeps the last 100 changes", async() => {
    const { commands } = withGrow();
    await run(commands, ...Array.from({ length: 101 }, () => "/brush.grow 1"));

    assert.equal((await run(commands, "/revert 101")).at(-1), "info: Reverted 100 of 101");
  });
});
