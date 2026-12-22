// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";
import {
  HueSpace,
  type HSVA
} from "@jolly-pixel/color";

// Import Internal Dependencies
import {
  CHANNEL_RANGES,
  applyChannel,
  channelValues,
  type ColorChannel
} from "../../../src/controls/color/channels.ts";

// CONSTANTS
const kUnit = fc.double({
  min: 0,
  max: 1,
  noNaN: true
});
const kPoint: fc.Arbitrary<HSVA> = fc.record({
  h: fc.double({ min: 0, max: 359.99, noNaN: true }),
  s: kUnit,
  v: kUnit,
  a: kUnit
});
const kSpace = fc.constantFrom(HueSpace.hsv, HueSpace.okhsv, HueSpace.okhsl);
const kChannels = Object.keys(CHANNEL_RANGES) as ColorChannel[];
const kStored: ColorChannel[] = ["r", "g", "b", "a"];
const kTyped = fc.constantFrom(...kStored).chain((channel) => fc.record({
  channel: fc.constant(channel),
  value: fc.integer(CHANNEL_RANGES[channel])
}));

describe("color channel properties", () => {
  test("every displayed channel lies inside its bounds", () => {
    fc.assert(
      fc.property(kPoint, kSpace, (point, space) => {
        const values = channelValues(point, space);
        for (const channel of kChannels) {
          const { min, max } = CHANNEL_RANGES[channel];

          assert.ok(values[channel] >= min && values[channel] <= max, `${channel} = ${values[channel]}`);
        }
      })
    );
  });

  test("a typed byte or alpha reads back as typed, and the others stay", () => {
    fc.assert(
      fc.property(kPoint, kSpace, kTyped, (point, space, { channel, value }) => {
        const before = channelValues(point, space);
        const after = channelValues(applyChannel(point, channel, value, space), space);

        for (const other of kStored) {
          assert.strictEqual(after[other], other === channel ? value : before[other], other);
        }
      })
    );
  });

  test("committing a displayed byte or alpha keeps every displayed byte", () => {
    fc.assert(
      fc.property(kPoint, kSpace, fc.constantFrom<ColorChannel>("r", "g", "b", "a"), (
        point,
        space,
        channel
      ) => {
        const before = channelValues(point, space);
        const after = channelValues(applyChannel(point, channel, before[channel], space), space);

        for (const byte of ["r", "g", "b", "a"] as const) {
          assert.strictEqual(after[byte], before[byte], `${channel} recommit moved ${byte}`);
        }
      })
    );
  });

  test("committing the displayed value of a channel shows that value again", () => {
    fc.assert(
      fc.property(kPoint, kSpace, fc.constantFrom(...kChannels), (point, space, channel) => {
        const before = channelValues(point, space);
        const after = channelValues(applyChannel(point, channel, before[channel], space), space);

        assert.strictEqual(after[channel], before[channel]);
      })
    );
  });
});
