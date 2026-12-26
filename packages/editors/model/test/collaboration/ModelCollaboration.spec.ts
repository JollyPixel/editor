// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { ModelCollaboration } from "#src/collaboration/ModelCollaboration.ts";
import { PlaybackMark } from "#src/collaboration/PlaybackMark.ts";
import {
  liftClip,
  rounded,
  spinClip,
  watchParty,
  type Viewer
} from "../helpers/viewers.ts";

function watching(
  viewer: Viewer
): boolean {
  const { stance } = viewer.collaboration.session;

  return stance.kind === "following" && stance.joined;
}

function playback(
  { player }: Viewer
) {
  return {
    clip: player.selected,
    state: player.state,
    time: rounded(player.time),
    loop: player.loop,
    speed: player.speed
  };
}

describe("ModelCollaboration", () => {
  test("plays the driver's clip from their position at their speed, only once watching", (t) => {
    const { alice, bob, advance } = watchParty(t);
    alice.collaboration.session.drive();
    alice.collaboration.select("lift");
    alice.collaboration.changeSpeed(2);
    alice.collaboration.toggleLoop();
    alice.collaboration.toggle();
    advance(400);
    assert.equal(watching(bob), false);
    assert.equal(bob.player.state, "stopped");

    bob.collaboration.session.join();
    assert.deepEqual(playback(bob), {
      clip: "lift",
      state: "playing",
      time: 0.8,
      loop: false,
      speed: 2
    });
  });

  test("follows the driver's wrapped loop, pause, scrub and stop", (t) => {
    const { alice, bob, advance } = watchParty(t);
    alice.collaboration.session.drive();
    alice.collaboration.toggle();
    advance(1_500);
    bob.collaboration.session.join();
    assert.deepEqual([bob.player.state, rounded(bob.player.time)], ["playing", 0.5]);

    advance(100);
    alice.collaboration.toggle();
    assert.deepEqual([bob.player.state, rounded(bob.player.time)], ["paused", 0.6]);

    alice.collaboration.seek(0.75);
    assert.equal(bob.player.time, 0.75);

    alice.collaboration.stop();
    assert.equal(bob.player.state, "stopped");
  });

  test("pulls a watcher that drifted back to the driver on the next heartbeat", (t) => {
    const { alice, bob, advance } = watchParty(t);
    alice.collaboration.session.drive();
    alice.collaboration.select("lift");
    alice.collaboration.changeSpeed(0.5);
    alice.collaboration.toggle();
    bob.collaboration.session.join();
    bob.player.update(0.3);

    advance(2_000);
    assert.equal(rounded(bob.player.time), 1);
  });

  test("stops watching once the watcher changes the playback", (t) => {
    const { alice, bob } = watchParty(t);
    alice.collaboration.session.drive();
    alice.collaboration.select("lift");
    alice.collaboration.toggle();

    const controls: [(collaboration: ModelCollaboration) => void, object][] = [
      [(collaboration) => collaboration.toggle(), { state: "paused" }],
      [(collaboration) => collaboration.stop(), { state: "stopped" }],
      [(collaboration) => collaboration.seek(0.1), { time: 0.1 }],
      [(collaboration) => collaboration.select("spin"), { clip: "spin" }],
      [(collaboration) => collaboration.toggleLoop(), { loop: false }],
      [(collaboration) => collaboration.changeSpeed(0.5), { speed: 0.5 }]
    ];
    for (const [change, changed] of controls) {
      const control = Object.keys(changed).join();
      alice.collaboration.seek(0);
      bob.collaboration.session.join();
      assert.deepEqual(playback(bob), playback(alice), control);

      change(bob.collaboration);
      const expected = { ...playback(alice), ...changed };
      alice.collaboration.seek(1.5);
      assert.equal(watching(bob), false, control);
      assert.deepEqual(playback(bob), expected, control);
    }
  });

  test("stops watching but keeps playing when the driver releases the wheel or leaves", (t) => {
    const { alice, bob } = watchParty(t);
    alice.collaboration.toggle();

    for (const exit of [
      () => alice.collaboration.session.release(),
      () => alice.room.leave()
    ]) {
      alice.collaboration.session.drive();
      bob.collaboration.session.join();
      assert.equal(watching(bob), true, String(exit));

      exit();
      assert.equal(watching(bob), false, String(exit));
      assert.equal(bob.player.playing, true, String(exit));
    }
  });

  test("refuses a malformed playback mark, unlike a cleared one", () => {
    assert.equal(PlaybackMark.parse({ clip: "lift" }), undefined);
    assert.equal(PlaybackMark.parse(null), null);
  });

  test("goes back to the driver's clip once its own model reloads with it", (t) => {
    const { alice, bob, advance } = watchParty(t);
    alice.collaboration.session.drive();
    alice.collaboration.select("lift");
    alice.collaboration.toggle();
    bob.collaboration.session.join();
    advance(500);

    bob.player.load(new THREE.Object3D(), [spinClip()]);
    assert.deepEqual([bob.player.selected, bob.player.state], ["spin", "stopped"]);

    bob.player.load(new THREE.Object3D(), [spinClip(), liftClip()]);
    assert.deepEqual(playback(bob), playback(alice));
    assert.equal(rounded(bob.player.time), 0.5);
  });
});
