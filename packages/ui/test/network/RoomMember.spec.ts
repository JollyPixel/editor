// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import { peerColor } from "../../src/peer/peerColor.ts";
import { RoomMember } from "../../src/network/RoomMember.ts";

describe("Network.RoomMember", () => {
  test("identifies the person by peerId, and by clientId without one", () => {
    const known = new RoomMember({
      clientId: "tab-1",
      profile: { username: "Ada", peerId: "ada" }
    });
    const anonymous = new RoomMember({ clientId: "tab-2" });

    assert.equal(known.personKey, "ada");
    assert.equal(known.displayName, "Ada");
    assert.equal(known.color, peerColor("ada"));
    assert.equal(anonymous.personKey, "tab-2");
    assert.equal(anonymous.color, peerColor("tab-2"));
  });

  test("tells observers apart and has no activity without presence", () => {
    const observer = new RoomMember({
      clientId: "tab-1",
      profile: { username: "Ada", observer: true }
    });

    assert.equal(observer.observer, true);
    assert.equal(observer.activity, undefined);
    assert.equal(new RoomMember({ clientId: "tab-2" }).observer, false);
  });
});
