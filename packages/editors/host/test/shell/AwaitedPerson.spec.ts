// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { PresencePeer } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AwaitedPerson } from "#src/shell/AwaitedPerson.ts";

// CONSTANTS
const kSelf: PresencePeer = {
  clientId: "self",
  displayName: "Me",
  color: "red",
  peerId: "me",
  self: true
};
const kAda: PresencePeer = {
  clientId: "client-7",
  displayName: "Ada",
  color: "blue",
  peerId: "ada"
};
const kGuest: PresencePeer = {
  clientId: "guest-3",
  displayName: "Guest",
  color: "green"
};

describe("AwaitedPerson", () => {
  test("hands over the awaited person once, by account or by connection", () => {
    const awaited = new AwaitedPerson(() => 0);

    const unasked = awaited.arrival([kSelf, kAda]);
    awaited.await("ada");
    const ada = awaited.arrival([kSelf, kAda, kGuest]);
    const again = awaited.arrival([kSelf, kAda, kGuest]);
    awaited.await("guest-3");
    const guest = awaited.arrival([kSelf, kAda, kGuest]);

    assert.equal(unasked, null);
    assert.equal(ada, kAda);
    assert.equal(again, null);
    assert.equal(guest, kGuest);
  });

  test("waits for a person who is not listed yet, and never hands over the local peer", () => {
    const awaited = new AwaitedPerson(() => 0);

    awaited.await("ada");
    const early = awaited.arrival([kSelf]);
    const listed = awaited.arrival([kSelf, kAda]);
    awaited.await("me");
    const local = awaited.arrival([kSelf, kAda]);

    assert.equal(early, null);
    assert.equal(listed, kAda);
    assert.equal(local, null);
  });

  test("gives up on a person who takes more than 30 seconds to be listed", () => {
    let now = 0;
    const awaited = new AwaitedPerson(() => now);

    awaited.await("ada");
    now = 30_001;
    const late = awaited.arrival([kSelf, kAda]);
    now = 0;
    const forgotten = awaited.arrival([kSelf, kAda]);

    assert.equal(late, null);
    assert.equal(forgotten, null);
  });
});
