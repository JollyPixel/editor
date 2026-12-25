// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TextureBusy } from "../../../src/textures/import/TextureBusy.ts";
import { createHost } from "../../fixtures/host.ts";
import { mockWindowTimers } from "../../fixtures/timers.ts";

// CONSTANTS
const kDecoding = {
  origin: "import",
  label: "Decoding image"
} as const;
const kAdding = {
  origin: "drop",
  label: "Adding hero"
} as const;

function open(
  t: TestContext
) {
  const elapse = mockWindowTimers(t);
  const host = createHost();
  const busy = new TextureBusy(host);

  return {
    elapse,
    host,
    busy,
    begin: ({ origin, label }: typeof kDecoding | typeof kAdding) => busy.begin(origin, label)
  };
}

describe("TextureBusy", () => {
  test("stays invisible when the work finishes or is cleared within the grace delay", (t) => {
    const { elapse, host, busy, begin } = open(t);

    begin(kDecoding)();
    elapse();
    begin(kDecoding);
    busy.clear();
    elapse();

    assert.equal(busy.state, null);
    assert.equal(host.updateCount, 0);
  });

  test("paints once the work outlives the delay, relabels at once and ignores a stale release", (t) => {
    const { elapse, host, busy, begin } = open(t);

    const stale = begin(kDecoding);
    elapse(149);
    assert.equal(busy.state, null);
    elapse(1);
    assert.deepEqual(busy.state, kDecoding);
    assert.equal(host.updateCount, 1);

    const release = begin(kAdding);
    assert.deepEqual(busy.state, kAdding);
    stale();
    assert.deepEqual(busy.state, kAdding);

    release();
    assert.equal(busy.state, null);
    assert.equal(host.updateCount, 3);
  });

  test("drops a pending span superseded before it paints", (t) => {
    const { elapse, host, busy, begin } = open(t);

    begin(kDecoding);
    begin(kAdding);
    elapse();

    assert.deepEqual(busy.state, kAdding);
    assert.equal(host.updateCount, 1);
  });
});
