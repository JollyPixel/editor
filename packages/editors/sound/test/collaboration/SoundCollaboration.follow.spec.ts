// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeNetwork } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  clock,
  connect
} from "../helpers/listeners.ts";

describe("SoundCollaboration follow", () => {
  test("keeps playing, seeking and pausing with a followed peer who does not drive", async(t) => {
    const network = new FakeNetwork();
    const alice = await connect(network, "alice");
    const bob = await connect(network, "bob");
    const advance = clock(t, [alice, bob]);

    alice.player.play();
    advance(500);
    bob.follow.personId = "alice";

    assert.equal(bob.player.elapsed, 0.5);

    alice.player.retune(alice.player.mode.withLoop(true));
    alice.player.seek(0.25);

    assert.equal(bob.player.mode.loop, true);
    assert.equal(bob.player.elapsed, alice.player.elapsed);

    alice.player.pause();

    assert.equal(bob.player.playing, false);
  });

  test("starts with a followed peer who plays after being followed", async(t) => {
    const network = new FakeNetwork();
    const alice = await connect(network, "alice");
    const bob = await connect(network, "bob");
    const advance = clock(t, [alice, bob]);

    bob.follow.personId = "alice";
    alice.player.play();
    advance(300);

    assert.equal(bob.player.playing, true);
    assert.equal(bob.player.elapsed, 0.3);
  });

  test("pauses where the followed peer was once released, and stops mirroring them", async(t) => {
    const network = new FakeNetwork();
    const alice = await connect(network, "alice");
    const bob = await connect(network, "bob");
    const advance = clock(t, [alice, bob]);

    alice.player.play();
    bob.follow.personId = "alice";
    advance(500);
    bob.follow.personId = null;
    alice.player.seek(0.75);

    assert.equal(bob.player.playing, false);
    assert.equal(bob.player.position, 0.5);
  });

  test("reports its view as mirrored until disposed", async() => {
    const network = new FakeNetwork();
    const alice = await connect(network, "alice");
    const mirrored = alice.follow.mirrors;

    alice.collaboration.dispose();

    assert.deepEqual([mirrored, alice.follow.mirrors], [true, false]);
  });
});
