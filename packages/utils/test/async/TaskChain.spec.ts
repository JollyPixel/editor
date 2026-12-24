// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

// Import Internal Dependencies
import { TaskChain } from "#src/index.ts";

describe("TaskChain", () => {
  test("runs tasks one after another, past a rejected one", async() => {
    const chain = new TaskChain();
    const order: string[] = [];

    const failing = chain.run(async() => {
      await setTimeout(5);
      order.push("failing");
      throw new Error("boom");
    });
    const next = chain.run(async() => order.push("next"));

    await assert.rejects(failing, /boom/);
    assert.equal(await next, 2);
    assert.deepEqual(order, ["failing", "next"]);
  });

  test("is idle once every task settled, a rejected one included", async() => {
    const chain = new TaskChain();
    assert.equal(chain.idle, true);

    const first = chain.run(() => setTimeout(5));
    chain.run(async() => {
      await setTimeout(5);
      throw new Error("boom");
    }).catch(() => null);
    assert.equal(chain.idle, false);
    await first;
    assert.equal(chain.idle, false);

    await chain.settled();
    assert.equal(chain.idle, true);
  });
});
