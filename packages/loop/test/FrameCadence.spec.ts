// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FrameCadence,
  FrameScheduler,
  type FrameCadenceOptions,
  type FrameSchedulerOptions
} from "../src/index.ts";
import {
  assertClose,
  FRAME_60,
  steadyDeltas,
  type SteadyTape
} from "./helpers/tapes.ts";

// CONSTANTS
const kSteady = { durationMs: 3000 };
const kHalfRate = { durationMs: 8000, period: 2 * FRAME_60 };

interface CadenceTape extends SteadyTape {
  costMs?: number;
}

interface CadenceCase {
  name: string;
  options?: FrameCadenceOptions & Pick<FrameSchedulerOptions, "maxFps">;
  tapes: CadenceTape[];
  changes: [state: string, refreshFps: number, displayFps: number][];
}

const kCases: CadenceCase[] = [
  {
    name: "throttled when light frames slow to half the display rate",
    tapes: [kSteady, kHalfRate],
    changes: [["throttled", 30, 60]]
  },
  {
    name: "throttled, then display when the frame rate recovers",
    tapes: [kSteady, kHalfRate, { durationMs: 8000 }],
    changes: [["throttled", 30, 60], ["display", 60, 60]]
  },
  {
    name: "throttled from the first frame when displayFps is known",
    options: { displayFps: 60 },
    tapes: [kHalfRate],
    changes: [["throttled", 30, 60]]
  },
  {
    name: "overloaded when the frame cost fills the frame",
    tapes: [kSteady, { ...kHalfRate, costMs: 30 }],
    changes: [["overloaded", 30, 60]]
  },
  {
    name: "overloaded when the frame cost fills the maxFps interval",
    options: { maxFps: 30 },
    tapes: [{ durationMs: 8000, costMs: 30 }],
    changes: [["overloaded", 60, 60]]
  },
  {
    name: "display when the frame cost fits the maxFps interval",
    options: { maxFps: 30 },
    tapes: [{ durationMs: 8000, costMs: 20 }],
    changes: []
  },
  {
    name: "overloaded when the frame cost reaches loadRatio",
    options: { loadRatio: 0.1 },
    tapes: [{ durationMs: 8000 }],
    changes: [["overloaded", 60, 60]]
  },
  {
    name: "overloaded when a quarter of rendered frames miss their refresh",
    tapes: [{ durationMs: 8000, missEvery: 3 }],
    changes: [["overloaded", 60, 60]]
  },
  {
    name: "display when fewer frames miss than missRatio",
    options: { missRatio: 0.5 },
    tapes: [{ durationMs: 8000, missEvery: 3 }],
    changes: []
  },
  {
    name: "display when maxFps leaves a window without any render",
    options: { maxFps: 0.1 },
    tapes: [{ durationMs: 8000 }],
    changes: []
  },
  {
    name: "display when a state lasts a single window",
    tapes: [kSteady, { durationMs: 2000, missEvery: 3 }, { durationMs: 6000 }],
    changes: []
  },
  {
    name: "overloaded sooner with a shorter window",
    options: { window: 500 },
    tapes: [{ durationMs: 2000, missEvery: 3 }],
    changes: [["overloaded", 60, 60]]
  }
];

function harness(
  { maxFps, ...options }: NonNullable<CadenceCase["options"]> = {}
) {
  const scheduler = new FrameScheduler({ maxFps });
  const cadence = new FrameCadence(scheduler, options);
  const changes: CadenceCase["changes"] = [];
  let now = 0;
  cadence.on("change", ({ state, refreshFps, displayFps }) => {
    changes.push([state, Math.round(refreshFps), Math.round(displayFps)]);
  });
  cadence.observe(scheduler.advance(now), 0);

  return {
    cadence,
    changes,
    play({ costMs = 2, ...tape }: CadenceTape) {
      for (const delta of steadyDeltas(tape)) {
        now += delta;
        cadence.observe(scheduler.advance(now), costMs);
      }
    }
  };
}

describe("Loop.FrameCadence", () => {
  for (const { name, options, tapes, changes: expected } of kCases) {
    test(`reports ${name}`, () => {
      const { cadence, changes, play } = harness(options);

      tapes.forEach(play);

      assert.deepEqual(changes, expected);
      assert.equal(cadence.state, expected.at(-1)?.[0] ?? "display");
    });
  }

  test("displayFps is the fastest measured rate unless one is set", () => {
    const { cadence, play } = harness();
    assert.equal(cadence.displayFps, null);

    play(kHalfRate);
    assertClose(cadence.displayFps, 30, 0.1);
    play(kSteady);
    assertClose(cadence.displayFps, 60, 0.1);
    cadence.displayFps = 144;
    assertClose(cadence.displayFps, 144);
    cadence.displayFps = null;
    assertClose(cadence.displayFps, 60, 0.1);
  });

  test("reset() forgets the state and the measured rate, not a displayFps that was set", () => {
    const { cadence, changes, play } = harness();
    play(kSteady);
    play(kHalfRate);
    assert.equal(changes.length, 1);

    cadence.reset();
    assert.equal(cadence.state, "display");
    assert.equal(cadence.displayFps, null);
    play(kHalfRate);
    assert.equal(changes.length, 1);

    cadence.displayFps = 60;
    play(kHalfRate);
    assert.equal(changes.length, 2);
    cadence.reset();
    assertClose(cadence.displayFps, 60);
    play({ ...kHalfRate, durationMs: 2000 });
    assert.equal(changes.length, 2, "a single window confirmed the state");
  });

  test("rejects out of range options", () => {
    const scheduler = new FrameScheduler();
    const invalid: [FrameCadenceOptions, RegExp][] = [
      [{ window: 0 }, /^window must be/],
      [{ window: Infinity }, /^window must be/],
      [{ missRatio: 0 }, /^missRatio must be/],
      [{ loadRatio: 1.5 }, /^loadRatio must be/],
      [{ displayFps: Infinity }, /^displayFps must be/],
      [{ displayFps: -1 }, /^displayFps must be/]
    ];

    for (const [options, message] of invalid) {
      assert.throws(() => new FrameCadence(scheduler, options), { name: "RangeError", message });
    }
  });
});
