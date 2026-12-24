// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

// Import Internal Dependencies
import {
  AsyncTeardown,
  Teardown
} from "#src/index.ts";

function failWith(
  message: string
): () => never {
  return () => {
    throw new Error(message);
  };
}

for (const Subject of [Teardown, AsyncTeardown]) {
  describe(Subject.name, () => {
    test("runs each step once, last first, past a failing one", async() => {
      const teardown = new Subject();
      const order: string[] = [];
      teardown.defer(() => order.push("lease"));
      teardown.defer(failWith("removal failed"));
      teardown.defer(() => order.push("binding"));

      await assert.rejects(async() => teardown.run(), new Error("removal failed"));
      await teardown.run();

      assert.deepEqual(order, ["binding", "lease"]);
    });

    test("reports several failures in run order", async() => {
      const teardown = new Subject();
      teardown.defer(failWith("first deferred"));
      teardown.defer(failWith("last deferred"));

      await assert.rejects(async() => teardown.run(), {
        name: "AggregateError",
        message: "Teardown failed.",
        errors: [new Error("last deferred"), new Error("first deferred")]
      });
    });

    test("unwind reports the error, then the step failures", async() => {
      const teardown = new Subject();
      const error = new Error("mount failed");
      teardown.defer(failWith("removal failed"));

      await assert.rejects(async() => teardown.unwind(error), {
        name: "AggregateError",
        message: "mount failed",
        errors: [error, new Error("removal failed")]
      });
      await assert.rejects(async() => teardown.unwind(error), error);
    });
  });
}

test("Teardown aborts its signal before the first step runs", () => {
  const teardown = new Teardown();
  const { signal } = teardown;
  const aborted: boolean[] = [];
  teardown.defer(() => aborted.push(signal.aborted));

  teardown.run();

  assert.deepEqual(aborted, [true]);
});

test("Teardown runs a late step at once and hands out an aborted signal", () => {
  const teardown = new Teardown();
  teardown.run();
  let runs = 0;

  teardown.defer(() => runs++);
  assert.equal(runs, 1);
  teardown.run();

  assert.equal(runs, 1);
  assert.equal(teardown.signal.aborted, true);
});

test("AsyncTeardown waits for a step before running the next", async() => {
  const teardown = new AsyncTeardown();
  const order: string[] = [];
  teardown.defer(() => order.push("projector"));
  teardown.defer(async() => {
    await setTimeout(1);
    order.push("catalog");
  });

  await teardown.run();

  assert.deepEqual(order, ["catalog", "projector"]);
});
