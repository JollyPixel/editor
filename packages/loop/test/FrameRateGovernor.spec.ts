// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FrameRateGovernor,
  FrameScheduler,
  type FrameRateGovernorOptions,
  type FrameSchedulerOptions
} from "../src/index.ts";
import {
  assertClose,
  FRAME_60,
  steadyDeltas
} from "./helpers/tapes.ts";

// CONSTANTS
const kMissing = steadyDeltas({ durationMs: 2300, missEvery: 3 });
const kSteady = steadyDeltas({ durationMs: 3000 });
const kMissing30Hz = steadyDeltas({
  durationMs: 6000,
  period: 2 * FRAME_60,
  missEvery: 3
});

interface GovernorCase {
  name: string;
  options?: FrameRateGovernorOptions & Pick<FrameSchedulerOptions, "maxFps">;
  deltas: number[];
  halvedTo: number | null;
}

const kCases: GovernorCase[] = [
  { name: "halves when a quarter of rendered frames miss", deltas: kMissing, halvedTo: 30 },
  {
    name: "halves a 30 Hz frame rate when minFps allows it",
    options: { minFps: 15 },
    deltas: [...kSteady, ...kMissing30Hz],
    halvedTo: 15
  },
  {
    name: "halves sooner with a shorter window",
    options: { window: 500 },
    deltas: kMissing.slice(0, 40),
    halvedTo: 30
  },
  {
    name: "keeps the rate through an isolated hitch",
    deltas: [...kSteady.slice(0, 60), 200, ...kSteady],
    halvedTo: null
  },
  {
    name: "keeps the rate when fewer frames miss than missRatio",
    options: { missRatio: 0.5 },
    deltas: kMissing,
    halvedTo: null
  },
  {
    name: "keeps a cap already at half the refresh rate",
    options: { maxFps: 30 },
    deltas: Array.from({ length: 300 }, (_, index) => (index % 4 === 3 ? 4 : 1) * FRAME_60),
    halvedTo: null
  },
  {
    name: "keeps a 30 Hz frame rate above minFps",
    deltas: [...kSteady, ...kMissing30Hz],
    halvedTo: null
  }
];

function harness(
  { maxFps, ...options }: NonNullable<GovernorCase["options"]> = {}
) {
  const scheduler = new FrameScheduler({ maxFps });
  const governor = new FrameRateGovernor(scheduler, options);
  const changes: [halved: boolean, maxFps: number][] = [];
  const delays: number[] = [];
  let halvedAt = 0;
  let now = 0;
  governor.on("change", (change) => {
    changes.push([change.halved, Math.round(change.maxFps)]);
    if (change.halved) {
      halvedAt = now;
    }
    else {
      delays.push(now - halvedAt);
    }
    assert.equal(scheduler.maxFps, change.maxFps);
    assert.equal(governor.halved, change.halved);
  });
  governor.observe(scheduler.advance(now));

  return {
    scheduler,
    governor,
    changes,
    play(...deltas: number[]) {
      for (const delta of deltas) {
        now += delta;
        governor.observe(scheduler.advance(now));
      }
    },
    assertRetryDelays(...expected: number[]) {
      assert.equal(delays.length, expected.length);
      for (const [index, delay] of expected.entries()) {
        assertClose(delays[index], delay, 2 * FRAME_60);
      }
    }
  };
}

describe("Loop.FrameRateGovernor", () => {
  for (const { name, options, deltas, halvedTo } of kCases) {
    test(name, () => {
      const { scheduler, governor, changes, play } = harness(options);

      play(...deltas);

      assert.deepEqual(changes, halvedTo === null ? [] : [[true, halvedTo]]);
      assert.equal(governor.halved, halvedTo !== null);
      assert.equal(Math.round(scheduler.maxFps), halvedTo ?? options?.maxFps ?? Infinity);
    });
  }

  test("retries the replaced cap after retryDelay", () => {
    const { changes, play, assertRetryDelays } = harness({ maxFps: 144 });

    play(...kMissing, ...kSteady, ...kSteady);

    assert.deepEqual(changes, [[true, 30], [false, 144]]);
    assertRetryDelays(5000);
  });

  test("each failed retry doubles the wait up to maxRetryDelay", () => {
    const { play, assertRetryDelays } = harness({ retryDelay: 2000, maxRetryDelay: 5000 });

    play(...steadyDeltas({ durationMs: 20_000, missEvery: 3 }));

    assertRetryDelays(2000, 4000, 5000);
  });

  test("a retry that holds the full rate resets the wait", () => {
    const { play, assertRetryDelays } = harness({ retryDelay: 2000 });

    play(...steadyDeltas({ durationMs: 9000, missEvery: 3 }), ...kSteady, ...kSteady);
    play(...steadyDeltas({ durationMs: 4300, missEvery: 3 }), ...kSteady);

    assertRetryDelays(2000, 4000, 2000);
  });

  test("reset() restores the cap it replaced and the initial wait", () => {
    const { scheduler, governor, play, assertRetryDelays } = harness({
      maxFps: 144,
      retryDelay: 1000
    });
    play(...steadyDeltas({ durationMs: 6000, missEvery: 3 }));
    assert.equal(governor.halved, true);

    governor.reset();

    assert.equal(governor.halved, false);
    assert.equal(scheduler.maxFps, 144);
    play(...kMissing, ...kSteady.slice(0, 60));
    assertRetryDelays(1000, 1000);
  });

  test("rejects out of range options", () => {
    const scheduler = new FrameScheduler();
    const invalid: [FrameRateGovernorOptions, RegExp][] = [
      [{ missRatio: 0 }, /^missRatio must be/],
      [{ missRatio: 1.5 }, /^missRatio must be/],
      [{ window: 0 }, /^window must be/],
      [{ retryDelay: Infinity }, /^retryDelay must be/],
      [{ maxRetryDelay: Infinity }, /^maxRetryDelay must be/],
      [{ minFps: 0 }, /^minFps must be/],
      [{ retryDelay: 5000, maxRetryDelay: 1000 }, /^maxRetryDelay must be >= retryDelay/]
    ];

    for (const [options, message] of invalid) {
      assert.throws(
        () => new FrameRateGovernor(scheduler, options),
        { name: "RangeError", message }
      );
    }
  });
});
