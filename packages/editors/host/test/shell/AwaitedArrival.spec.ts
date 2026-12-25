// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AwaitedArrival } from "#src/shell/AwaitedArrival.ts";

describe("AwaitedArrival", () => {
  test("hands over what it awaits once found, until its patience runs out or it is forgotten", () => {
    const poses = new Map<string, string>();
    let now = 0;
    const awaited = new AwaitedArrival(5_000, () => now);
    function arrival(): string | null {
      return awaited.arrival((id) => poses.get(id));
    }

    assert.equal(arrival(), null);
    awaited.await("client-7");
    assert.equal(arrival(), null);
    poses.set("client-7", "north");
    now = 5_000;
    assert.equal(arrival(), "north");
    assert.equal(arrival(), null);

    awaited.await("client-7");
    now = 10_001;
    assert.equal(arrival(), null);
    now = 0;
    assert.equal(arrival(), null);

    awaited.await("client-7");
    awaited.forget();
    assert.equal(arrival(), null);
  });
});
