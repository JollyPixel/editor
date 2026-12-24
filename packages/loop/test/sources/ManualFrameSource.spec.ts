// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ManualClock,
  ManualFrameSource
} from "../../src/index.ts";
import { scenarios } from "../../fixtures/scenarios.ts";

describe("Loop.ManualFrameSource", () => {
  test("emits a priming frame on start, then one frame per step", () => {
    const source = new ManualFrameSource(new ManualClock(500));
    const times: number[] = [];

    source.start((now) => times.push(now));

    assert.equal(source.running, true);
    assert.equal(source.step(16), 516);
    assert.equal(source.step(), 516);
    assert.equal(source.clock.now(), 516);
    assert.deepEqual(times, [500, 516, 516]);
  });

  test("step() while stopped throws rather than silently doing nothing", () => {
    const source = new ManualFrameSource();
    assert.throws(() => source.step(16), /while stopped/);

    source.start(() => void 0);
    source.stop();

    assert.equal(source.running, false);
    assert.throws(() => source.step(16), /while stopped/);
  });

  test("run() replays raw deltas and named tapes alike", () => {
    const { sustainedOverload } = scenarios;
    for (const tape of [sustainedOverload, sustainedOverload.deltas]) {
      const source = new ManualFrameSource();
      const times: number[] = [];
      source.start((now) => times.push(now));

      source.run(tape);

      assert.deepEqual(times, Array.from({ length: 11 }, (_, index) => index * 200));
    }
  });
});
