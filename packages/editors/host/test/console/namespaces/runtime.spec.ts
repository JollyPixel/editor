// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CommandConsole } from "@jolly-pixel/console";

// Import Internal Dependencies
import { runtimeConsole } from "#src/console/namespaces/runtime.ts";
import { RuntimeWidgets } from "#src/runtime/RuntimeWidgets.ts";
import {
  createWidgetHost,
  type FakeWidgetHost
} from "../../helpers/runtime/widgetHost.ts";

function registerRuntime(
  runtime: FakeWidgetHost
): CommandConsole {
  const commands = new CommandConsole();
  runtimeConsole(commands, {
    runtime: {
      widgets: new RuntimeWidgets(runtime)
    }
  });

  return commands;
}

async function run(
  commands: CommandConsole,
  line: string
): Promise<string> {
  const printed = await commands.submit(line);

  return printed.map((entry) => `${entry.kind}: ${entry.text}`).join("\n");
}

describe("runtime console", () => {
  test("stats and viewHelper hide their corner widgets", async() => {
    const runtime = createWidgetHost();
    const commands = registerRuntime(runtime);

    await commands.submit("runtime.stats off");
    await commands.submit("runtime.viewHelper off");

    assert.equal(runtime.metrics.hud?.hidden, true);
    assert.equal(runtime.viewHelper?.hidden, true);
  });

  test("stats and viewHelper are absent without their widget", async() => {
    const commands = registerRuntime(createWidgetHost({
      viewHelper: null,
      metrics: {
        hud: null
      }
    }));

    assert.match(await run(commands, "runtime.stats off"), /^error: "runtime\.stats off" is not a variable/);

    assert.match(
      await run(commands, "runtime.viewHelper off"),
      /^error: "runtime\.viewHelper off" is not a variable/
    );
  });

  test("profiler shows and hides the profiler dock", async() => {
    const runtime = createWidgetHost();
    const commands = registerRuntime(runtime);

    assert.equal(await run(commands, "runtime.profiler on"), "info: true");
    assert.equal(runtime.profiler.hidden, false);

    await commands.submit("runtime.profiler off");
    assert.equal(runtime.profiler.hidden, true);
  });
});
