// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AwaitedArrival } from "#src/shell/AwaitedArrival.ts";

describe("AwaitedArrival", () => {
  test("hands over what it awaits once, as soon as it is found", () => {
    const awaited = new AwaitedArrival(5_000, () => 0);
    const poses = new Map<string, string>();
    function find(
      clientId: string
    ): string | undefined {
      return poses.get(clientId);
    }

    const unasked = awaited.arrival(find);
    awaited.await("client-7");
    const early = awaited.arrival(find);
    poses.set("client-7", "north");
    const arrived = awaited.arrival(find);
    const again = awaited.arrival(find);

    assert.deepEqual([unasked, early, arrived, again], [null, null, "north", null]);
  });

  test("gives up once its patience has run out, or once forgotten", () => {
    let now = 0;
    const awaited = new AwaitedArrival(5_000, () => now);
    function find(): string {
      return "north";
    }

    awaited.await("client-7");
    now = 5_001;
    const late = awaited.arrival(find);
    now = 0;
    const expired = awaited.arrival(find);
    awaited.await("client-7");
    awaited.forget();
    const forgotten = awaited.arrival(find);

    assert.deepEqual([late, expired, forgotten], [null, null, null]);
  });
});
