// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { CommandConsole } from "@jolly-pixel/console";

// Import Internal Dependencies
import { brushConsole } from "../../../src/features/painting/brushConsole.ts";
import {
  BRUSH_MAX_SIZE,
  BrushStore
} from "../../../src/state/BrushStore.ts";

function registerBrush() {
  const commands = new CommandConsole();
  const brush = new BrushStore();
  const handle = brushConsole(commands, { state: { brush } });

  return {
    commands,
    brush,
    handle
  };
}

async function run(
  commands: CommandConsole,
  line: string
): Promise<string> {
  const printed = await commands.submit(line);

  return printed.map((entry) => `${entry.kind}: ${entry.text}`).join("\n");
}

describe("brush console", () => {
  test("a write reaches the store and emits its change", async() => {
    const { commands, brush } = registerBrush();
    const sizes: number[] = [];
    brush.subscribe("change", ({ size }) => sizes.push(size));

    assert.equal(await run(commands, "brush.size 3"), "info: 3");

    assert.equal(brush.size, 3);
    assert.deepEqual(sizes, [3]);
  });

  test("an out-of-range size prints the clamped size", async() => {
    const { commands, brush } = registerBrush();

    assert.equal(await run(commands, "brush.size 999"), `info: ${BRUSH_MAX_SIZE}`);

    assert.equal(brush.size, BRUSH_MAX_SIZE);
  });

  test("enum and boolean variables write the store", async() => {
    const { commands, brush } = registerBrush();

    await commands.submit("brush.mode replace");
    await commands.submit("brush.pattern circle");
    await commands.submit("brush.flipY on");
    await commands.submit("brush.ghost yes");

    assert.equal(brush.mode, "replace");
    assert.equal(brush.pattern, "circle");
    assert.equal(brush.flipY, true);
    assert.equal(brush.ghost, true);
  });

  test("rotationMode reads and writes degrees", async() => {
    const { commands, brush } = registerBrush();

    assert.equal(await run(commands, "brush.rotationMode"), "info: auto");

    assert.equal(await run(commands, "brush.rotationMode 270"), "info: 270");
    assert.equal(brush.rotationMode, 3);
  });

  test("skyRadius writes the store", async() => {
    const { commands, brush } = registerBrush();

    assert.equal(await run(commands, "brush.skyRadius 8"), "info: 8");

    assert.equal(brush.skyRadius, 8);
  });

  test("a value outside the enum leaves the store unchanged", async() => {
    const { commands, brush } = registerBrush();

    assert.match(await run(commands, "brush.pattern star"), /^error: /);
    assert.equal(brush.pattern, "square");
  });

  test("unregister removes the namespace", () => {
    const { commands, handle } = registerBrush();

    handle.unregister();

    assert.equal(commands.registry.namespace("brush"), undefined);
  });
});
