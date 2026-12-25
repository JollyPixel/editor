// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AnimatePresence,
  decodeAnimateCursor
} from "#src/features/animation/collaboration/AnimatePresence.ts";
import { createRoom } from "../../fixtures/room.ts";
import { createAnimatedModel } from "./fixtures.ts";

// CONSTANTS
const kWave = "clip:walk:wave";

function createHarness() {
  const room = createRoom();
  room.addPeer("bob");
  const model = createAnimatedModel();
  const cursors = new AnimatePresence({
    room,
    session: model.animationSession,
    keyEditor: model.keyEditor,
    presence: model.presence
  });

  return {
    ...model,
    cursors,
    receive: (animateCursor: unknown) => room.patchPeerPresence("bob", { animateCursor }),
    published: () => room.presencePatches.findLast((patch) => "animateCursor" in patch)?.animateCursor
  };
}

describe("AnimatePresence", () => {
  test("publishes my cursor only while Animate is open, a newly shown clip without waiting", () => {
    const { tab, set, animationFocus, cursors, published } = createHarness();
    assert.equal(published(), null);

    tab.activate("animate");
    assert.deepEqual(published(), { clip: kWave, tick: 0, keys: [] });
    set.addClip({ id: "run", name: "Run", length: 24000 });
    animationFocus.focusClip("walk", "run");
    assert.deepEqual(published(), { clip: "clip:walk:run", tick: 0, keys: [] });

    tab.activate("texture");
    assert.equal(published(), null);
    cursors.dispose();
  });

  test("shares peers' cursors by client, and their clips by key, unchanged while a playhead moves", () => {
    const { presence, cursors, receive } = createHarness();
    const keys = [{ path: "Body/Arm", tick: 0 }];
    let focusChanges = 0;
    presence.on("clipFocusesChange", () => {
      focusChanges++;
    });

    receive({ clip: kWave, tick: 0, keys });
    receive({ clip: kWave, tick: 6000, keys });
    assert.deepEqual(
      presence.animateCursors.map(({ peer, cursor }) => [peer.displayName, cursor]),
      [["bob", { clip: kWave, tick: 6000, keys }]]
    );
    assert.deepEqual(
      [...presence.clipFocuses.keys()].map((clip) => [
        clip,
        presence.clipFocuses.peersAt(clip).map(({ displayName }) => displayName)
      ]),
      [[kWave, ["bob"]]]
    );
    assert.equal(focusChanges, 1);

    receive(null);
    assert.equal(presence.clipFocuses.size, 0);
    receive({ clip: kWave, tick: 0, keys });
    cursors.dispose();
    assert.deepEqual(presence.animateCursors, []);
  });

  test("rejects a malformed cursor", () => {
    const cursor = { clip: kWave, tick: 0, keys: [{ path: "Body/Arm", tick: 0 }] };
    assert.deepEqual(decodeAnimateCursor({ ...cursor, more: 1 }), cursor);
    assert.equal(decodeAnimateCursor(null), null);

    for (const malformed of [
      "clip",
      { ...cursor, clip: "walk:wave" },
      { ...cursor, clip: "set:walk" },
      { ...cursor, clip: undefined },
      { ...cursor, tick: "0" },
      { ...cursor, tick: Number.NaN },
      { ...cursor, keys: "0" },
      { ...cursor, keys: [1] },
      { ...cursor, keys: ["0:Body/Arm"] },
      { ...cursor, keys: [{ path: "Body/Arm" }] }
    ]) {
      assert.equal(decodeAnimateCursor(malformed), undefined, JSON.stringify(malformed));
    }
  });
});
