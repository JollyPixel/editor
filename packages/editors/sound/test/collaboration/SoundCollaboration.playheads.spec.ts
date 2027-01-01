// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { toPresencePeer } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import type { PlaybackMode } from "#src/player/PlaybackMode.ts";
import {
  gather,
  type Listener
} from "../helpers/listeners.ts";

function bars(
  listener: Listener
): [string, string[]][] {
  return listener.collaboration.playheads().map(
    ({ clientId, tags }) => [clientId, tags.map((tag) => tag.key)]
  );
}

function positions(
  listener: Listener
): number[] {
  return listener.collaboration.playheads().map(({ position }) => position);
}

describe("SoundCollaboration playheads", () => {
  test("shows a playhead in the peer's color and name while they play, plain while alone", async(t) => {
    const { advance, join, listeners: [alice] } = await gather(t, "alice");

    alice.player.play();
    advance(500);
    assert.deepEqual(alice.collaboration.playheads(), [
      {
        clientId: "alice",
        color: null,
        position: 0.25,
        tags: []
      }
    ]);

    const bob = await join("bob");
    const { color } = toPresencePeer(alice.room.asPeer());
    for (const { collaboration } of [alice, bob]) {
      assert.deepEqual(collaboration.playheads(), [
        {
          clientId: "alice",
          color,
          position: 0.25,
          tags: [{ key: "alice", name: "alice", color }]
        }
      ]);
    }

    alice.player.pause();
    assert.deepEqual(bob.collaboration.playheads(), []);
  });

  test("draws listeners on the driver's playhead under the driver's name until they leave", async(t) => {
    const { advance, listeners: [alice, bob, carol] } = await gather(t, "alice", "bob", "carol");

    alice.collaboration.session.drive();
    alice.player.play();
    advance(500);
    bob.collaboration.session.join();
    carol.collaboration.session.join();
    advance(250);
    assert.deepEqual(bars(bob), [["alice", ["alice", "bob", "carol"]]]);

    carol.collaboration.session.leave();
    assert.deepEqual(bars(alice), [
      ["carol", ["carol"]],
      ["alice", ["alice", "bob"]]
    ]);
  });

  test("draws no playhead for hidden people", async(t) => {
    const { advance, listeners: [alice, bob] } = await gather(t, "alice", "bob");
    alice.player.play();
    advance(500);
    let changes = 0;
    bob.collaboration.subscribe("change", () => changes++);

    bob.people.shown = "nobody";

    assert.equal(changes, 1);
    assert.deepEqual(bars(bob), []);
    assert.deepEqual(bars(alice), [["alice", ["alice"]]]);
  });

  test("moves a peer's playhead back to their audio once it leaves a suspended start", async(t) => {
    const { advance, listeners: [alice, bob] } = await gather(t, "alice", "bob");
    alice.context.state = "suspended";

    alice.player.play();
    advance(300);
    alice.context.start();

    assert.deepEqual(positions(bob), [0]);
  });

  for (const [title, steer, played, expected] of [
    ["hides past the end of a sound without loop", (mode) => mode, 2_500, []],
    ["wraps past the end of a sound that loops", (mode) => mode.withLoop(true), 2_500, [0.25]],
    ["moves at the peer's speed", (mode) => mode.withSpeed(2), 500, [0.5]],
    ["moves backwards with a reversed peer", (mode) => mode.withReversed(true), 500, [0.75]]
  ] as [string, (mode: PlaybackMode) => PlaybackMode, number, number[]][]) {
    test(`a remote playhead ${title}`, async(t) => {
      const { advance, listeners: [alice, bob] } = await gather(t, "alice", "bob");

      alice.player.retune(steer(alice.player.mode));
      alice.player.play();
      advance(played);

      assert.deepEqual(positions(bob), expected);
    });
  }
});
