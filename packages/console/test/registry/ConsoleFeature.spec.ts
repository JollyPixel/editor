// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandConsole,
  registerConsoleFeatures,
  type ConsoleFeature
} from "#src/index.ts";

function feature(
  name: string
): ConsoleFeature<string[]> {
  return (commands, order) => {
    const namespace = commands.registerNamespace(name);

    return {
      unregister() {
        order.push(name);
        namespace.unregister();
      }
    };
  };
}

describe("registerConsoleFeatures", () => {
  test("unregister removes the features in reverse order, once", () => {
    const commands = new CommandConsole();
    const order: string[] = [];
    const handle = registerConsoleFeatures(commands, [feature("brush"), feature("layers")], order);
    assert.ok(commands.registry.namespace("layers"));

    handle.unregister();
    handle.unregister();

    assert.deepEqual(order, ["layers", "brush"]);
  });

  test("a throwing feature unregisters the ones before it", () => {
    const order: string[] = [];
    function broken(): never {
      throw new Error("broken feature");
    }

    assert.throws(
      () => registerConsoleFeatures(new CommandConsole(), [feature("brush"), broken], order),
      /broken feature/
    );
    assert.deepEqual(order, ["brush"]);
  });
});
