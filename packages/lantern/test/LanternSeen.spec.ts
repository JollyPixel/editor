// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { LanternSeen } from "#src/LanternSeen.ts";
import {
  path,
  tour,
  welcome
} from "./helpers/definitions.ts";

function version(
  value: number
) {
  return tour(undefined, { version: value });
}

describe("LanternSeen", () => {
  test("counts a tour as seen up to the version stored under its id", () => {
    const storage = new MemoryStorageAdapter();
    const seen = new LanternSeen(storage);
    assert.equal(seen.has(version(2)), false);

    seen.record(version(2));

    assert.equal(storage.get("jolly-pixel:lantern:test.tour"), "2");
    assert.deepEqual([1, 2, 3].map((value) => seen.has(version(value))), [true, true, false]);

    storage.set("jolly-pixel:lantern:test.tour", "yes");
    assert.equal(seen.has(version(1)), false);
  });

  test("remembers a suggestion per tour version", () => {
    const seen = new LanternSeen(new MemoryStorageAdapter());
    seen.recordSuggestion(version(2));

    assert.deepEqual([2, 3].map((value) => seen.suggested(version(value))), [true, false]);
    assert.equal(seen.has(version(2)), false);
  });

  test("forgets only the tours it is given, their suggestion included", () => {
    const seen = new LanternSeen(new MemoryStorageAdapter());
    const other = tour(undefined, { id: "test.other" });
    for (const recorded of [version(1), other]) {
      seen.record(recorded);
      seen.recordSuggestion(recorded);
    }

    seen.forget(version(1));

    assert.deepEqual([seen.has(version(1)), seen.suggested(version(1))], [false, false]);
    assert.deepEqual([seen.has(other), seen.suggested(other)], [true, true]);
  });

  test("keeps offers muted in storage until unmuted", () => {
    const storage = new MemoryStorageAdapter();
    new LanternSeen(storage).mute();
    const seen = new LanternSeen(storage);
    assert.equal(seen.muted, true);

    seen.unmute();
    assert.equal(new LanternSeen(storage).muted, false);
  });

  test("reads back the path chosen in the same welcome version, until forgotten", () => {
    const storage = new MemoryStorageAdapter();
    const first = welcome();
    new LanternSeen(storage).choose(first, first.paths[1]);
    const seen = new LanternSeen(storage);

    assert.equal(storage.get("jolly-pixel:lantern-welcome:test.welcome"), "1:course");
    assert.equal(seen.path(first), first.paths[1]);
    assert.equal(seen.path(welcome(undefined, { version: 2 })), null, "newer version");
    assert.equal(seen.path(welcome([path("explore")])), null, "path the welcome lost");

    seen.forgetPath(first);
    assert.equal(seen.path(first), null);
  });
});
