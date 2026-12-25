// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  gather,
  nextSound,
  OTHER_SOUND,
  type Listener
} from "../helpers/listeners.ts";

function followed(
  listener: Listener
): { driverId: string; listening: boolean; } | null {
  const { stance } = listener.collaboration.session;

  return stance.kind === "following" ?
    {
      driverId: stance.driver.clientId,
      listening: stance.joined
    } :
    null;
}

async function listenAlong(
  t: TestContext
) {
  const { advance, listeners: [alice, bob] } = await gather(t, "alice", "bob");
  alice.collaboration.session.drive();
  alice.player.play();
  bob.collaboration.session.join();

  return { advance, alice, bob };
}

describe("SoundCollaboration", () => {
  test("plays along with the driver from their position once listening", async(t) => {
    const { advance, join, listeners: [alice, bob] } = await gather(t, "alice", "bob");

    alice.collaboration.session.drive();
    alice.player.play();
    advance(500);
    bob.collaboration.session.join();
    const late = await join("carol");
    late.collaboration.session.join();
    assert.equal(bob.player.elapsed, 0.5);
    assert.equal(late.player.elapsed, 0.5);
    assert.deepEqual(followed(late), {
      driverId: "alice",
      listening: true
    });

    advance(250);
    alice.player.retune(alice.player.mode.withLoop(true));
    assert.equal(bob.player.mode.loop, true);
    assert.equal(bob.context.sources.length, 1);

    alice.collaboration.retune(alice.player.mode.withSpeed(2));
    alice.collaboration.retune(alice.player.mode.withReversed(true));
    assert.deepEqual(bob.player.mode.toJSON(), {
      ...alice.player.mode.toJSON(),
      loop: true,
      reversed: true,
      speed: 2
    });

    alice.collaboration.seek(0.25);
    assert.equal(bob.player.elapsed, 0.5);

    alice.player.pause();
    assert.equal(bob.player.playing, false);
    assert.equal(followed(bob)?.listening, true);
  });

  test("plays along at the random pitch the driver rolled", async(t) => {
    const { listeners: [alice, bob] } = await gather(t, "alice", "bob");
    const random = t.mock.method(Math, "random", () => 1);
    for (const { settings } of [alice, bob]) {
      settings.preview({ pitchVariation: 0.4 });
    }

    alice.collaboration.session.drive();
    alice.player.retune(alice.player.mode.withApplySettings(true));
    alice.player.play();
    random.mock.mockImplementation(() => 0);
    bob.collaboration.session.join();

    assert.equal(bob.context.sources[0].playbackRate.value, 1.4);
  });

  test("hears the sound from where the driver placed it", async(t) => {
    const { alice, bob } = await listenAlong(t);

    alice.player.retune(alice.player.mode
      .withPlacement(alice.player.mode.placement.movedTo({ x: 5, z: 1 }))
      .withSpatial(true));

    const { panner, spatialInput } = bob.context;
    assert.deepEqual(spatialInput.outputs, [panner]);
    assert.deepEqual([panner.positionX.value, panner.positionZ.value], [5, 1]);
  });

  test("catches up with the driver once its suspended audio starts", async(t) => {
    const { advance, listeners: [alice, bob] } = await gather(t, "alice", "bob");
    bob.context.state = "suspended";

    alice.collaboration.session.drive();
    alice.player.play();
    bob.collaboration.session.join();
    advance(300);
    bob.context.start();

    assert.equal(bob.player.elapsed, 0.3);
  });

  test("pulls a listener whose audio drifted back to the driver's position", async(t) => {
    const { advance, alice, bob } = await listenAlong(t);

    alice.player.retune(alice.player.mode.withLoop(true));
    advance(1_500);
    bob.context.currentTime -= 0.1;
    advance(500);

    assert.equal(bob.player.elapsed, alice.player.elapsed);
  });

  test("plays along with the driver once its own sound finishes loading", async(t) => {
    const { advance, bob } = await listenAlong(t);

    advance(500);
    const reloaded = nextSound(bob.player);
    bob.document.load(OTHER_SOUND);
    await reloaded;

    assert.equal(bob.player.elapsed, 0.5);
  });

  test("stops listening along once the listener uses a control", async(t) => {
    const { alice, bob } = await listenAlong(t);
    const { collaboration, player } = bob;

    for (const [control, use, applied] of [
      ["pause", () => collaboration.pause(), () => !player.playing],
      ["play", () => collaboration.play(), () => player.playing],
      ["loop", () => collaboration.retune(player.mode.withLoop(true)), () => player.mode.loop],
      ["direction", () => collaboration.retune(player.mode.withReversed(true)), () => player.mode.reversed],
      ["speed", () => collaboration.retune(player.mode.withSpeed(2)), () => player.mode.speed === 2],
      ["position", () => collaboration.seek(0.5), () => player.elapsed === 1]
    ] as const) {
      collaboration.session.join();
      assert.equal(followed(bob)?.listening, true, control);
      use();
      assert.equal(followed(bob)?.listening, false, control);
      assert.equal(applied(), true, control);
    }

    alice.player.pause();
    assert.equal(player.playing, true);
  });

  for (const [reason, end] of [
    ["lets go of the wheel", (driver: Listener) => driver.collaboration.session.release()],
    ["leaves the room", (driver: Listener) => driver.room.leave()]
  ] as const) {
    test(`stops listening but keeps playing when the driver ${reason}`, async(t) => {
      const { alice, bob } = await listenAlong(t);

      end(alice);

      assert.equal(followed(bob), null);
      assert.equal(bob.player.playing, true);
    });
  }

  test("plays once from a picked peer's position, and follows them only when they drive", async(t) => {
    const { advance, listeners: [alice, bob] } = await gather(t, "alice", "bob");

    alice.player.play();
    advance(500);
    bob.collaboration.listenTo("alice");
    alice.player.pause();
    assert.equal(bob.player.playing, true);
    assert.equal(bob.player.elapsed, 0.5);

    alice.collaboration.session.drive();
    bob.collaboration.listenTo("alice");
    assert.equal(followed(bob)?.listening, true);
    assert.equal(bob.player.playing, false);
  });

  test("ignores a malformed playback mark from a peer", async(t) => {
    const { alice, bob } = await listenAlong(t);
    const { playback } = alice.room.presence as { playback: { mode: object; }; };

    for (const patch of [
      { offset: -1 },
      { mode: { ...playback.mode, speed: 3 } },
      { mode: { ...playback.mode, pitchRoll: 2 } }
    ]) {
      alice.room.updatePresence({ playback: { ...playback, ...patch } });
      assert.equal(bob.player.mode.speed, 1);
      assert.deepEqual(
        bob.collaboration.playheads().map(({ clientId }) => clientId),
        ["bob"],
        JSON.stringify(patch)
      );
    }
  });

  test("withdraws its playback, wheel and mirrored view when disposed", async(t) => {
    const { alice, bob } = await listenAlong(t);
    bob.collaboration.session.leave();
    bob.player.pause();
    assert.equal(alice.follow.mirrors, true);

    alice.collaboration.dispose();

    assert.equal(alice.follow.mirrors, false);
    assert.equal(followed(bob), null);
    assert.deepEqual(bob.collaboration.playheads(), []);
  });

  test("plays, seeks and pauses with a followed peer who does not drive", async(t) => {
    const { advance, listeners: [alice, bob] } = await gather(t, "alice", "bob");

    bob.follow.personId = "alice";
    assert.equal(bob.player.playing, false);
    alice.player.play();
    advance(300);
    assert.equal(bob.player.elapsed, 0.3);

    alice.player.retune(alice.player.mode.withLoop(true));
    alice.player.seek(0.25);
    assert.equal(bob.player.mode.loop, true);
    assert.equal(bob.player.elapsed, 0.5);

    alice.player.pause();
    assert.equal(bob.player.playing, false);
  });

  test("joins a followed peer mid-sound, and pauses there once they are released", async(t) => {
    const { advance, listeners: [alice, bob] } = await gather(t, "alice", "bob");

    alice.player.play();
    advance(500);
    bob.follow.personId = "alice";
    assert.equal(bob.player.elapsed, 0.5);

    advance(250);
    bob.follow.personId = null;
    alice.player.seek(0.75);
    assert.equal(bob.player.playing, false);
    assert.equal(bob.player.position, 0.75);
  });
});
