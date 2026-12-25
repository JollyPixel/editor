// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AnimationPlaybackStore } from "#src/state/index.ts";
import {
  animationKeyAt,
  createAnimatedModel
} from "./fixtures.ts";

describe("AnimationSession", () => {
  function createSession() {
    const model = createAnimatedModel();
    const { set, clipId, animationSession: session } = model;
    set.changeClip(clipId, { length: 48000 });
    const events: string[] = [];
    session.on("clip", () => events.push("clip"));
    session.on("playhead", () => events.push("playhead"));
    session.on("active", (active) => events.push(`active ${active}`));
    session.on("shown", () => events.push(`shown ${session.shownKey}`));

    return { ...model, session, events };
  }

  test("toggling plays and pauses, and replays only a non-looping preview from its end", () => {
    const { session } = createSession();
    session.seek(48000);
    session.togglePlay();
    assert.equal(session.playback.tick, 48000);
    session.pause();
    session.toggleLoop();
    session.seek(0);

    session.togglePlay();
    assert.equal(session.playback.playing, true);
    session.togglePlay();
    assert.equal(session.playback.playing, false);

    session.seek(48000);
    session.togglePlay();
    assert.deepEqual(session.playback, { tick: 0, playing: true, loop: false });
  });

  test("stepping pauses on whole frames inside the clip; edges jump to its ends", () => {
    const { session } = createSession();
    session.seek(1400);
    session.togglePlay();

    session.stepFrames(1);
    assert.deepEqual(session.playback, { tick: 2000, playing: false, loop: true });
    for (const [move, tick] of [
      [() => session.stepFrames(-5), 0],
      [() => session.stepFrames(99), 48000],
      [() => session.seekEdge("start"), 0],
      [() => session.seekEdge("end"), 48000]
    ] as const) {
      move();
      assert.equal(session.playback.tick, tick);
    }
  });

  test("tells clip changes, playhead moves and Animate opening or closing apart, until disposed", () => {
    const { session, events, tab, set, clipId } = createSession();

    session.seek(6000);
    set.changeClip(clipId, { name: "Wave 2" });
    assert.equal(session.focused?.clip.name, "Wave 2");
    tab.activate("animate");
    session.seek(0);
    assert.deepEqual(
      events.splice(0),
      ["playhead", "clip", "active true", "shown clip:walk:wave", "playhead", "playhead"]
    );
    assert.equal(session.active, true);

    session.togglePlay();
    tab.activate("material");
    tab.activate("texture");
    assert.equal(session.active, false);
    assert.deepEqual(session.playback, { tick: 0, playing: false, loop: true });
    assert.deepEqual(events.splice(0), ["playhead", "active false", "shown null", "playhead"]);

    session.dispose();
    session.seek(6000);
    tab.activate("animate");
    assert.deepEqual(events, []);
  });

  test("switching clips rewinds and keeps playing; refocusing or reloading keeps the playhead", () => {
    const { session, set, animationFocus } = createSession();
    set.addClip({ id: "run", name: "Run", length: 24000 });
    session.seek(6000);
    session.togglePlay();

    animationFocus.focusClip("walk", "run");
    assert.deepEqual(session.playback, { tick: 0, playing: true, loop: true });

    session.seek(3000);
    animationFocus.focusClip("walk", "run");
    set.load(set.set.toJSON());
    assert.equal(session.playback.tick, 3000);
  });

  test("the preview loop never touches the clip or the history", () => {
    const { session, history, clipScope } = createSession();
    const clipLoop = session.focused?.clip.loop;
    const before = history.state(clipScope);

    session.toggleLoop();

    assert.deepEqual([session.playback.loop, session.focused?.clip.loop], [false, clipLoop]);
    assert.deepEqual(history.state(clipScope), before);
  });

  test("does nothing to play without a focused clip", () => {
    const { session, animationFocus } = createSession();
    animationFocus.focusSet("walk");

    session.togglePlay();
    session.stepFrames(3);
    session.seekEdge("end");

    assert.equal(session.focused, null);
    assert.deepEqual(session.playback, { tick: 0, playing: false, loop: true });
  });
});

test("AnimationPlaybackStore rounds and clamps the playhead, and tells only real changes", () => {
  const playback = new AnimationPlaybackStore();
  const changes: Array<[number, boolean]> = [];
  playback.on("change", ({ tick, playing }) => changes.push([tick, playing]));

  playback.seek(-3.6);
  playback.seek(2.4);
  playback.play();
  playback.play();
  playback.toggleLoop();

  assert.deepEqual(playback.playback, { tick: 2, playing: true, loop: false });
  assert.deepEqual(changes, [[2, false], [2, true], [2, true]]);
});

describe("AnimationPoser", () => {
  test("poses bound blocks while Animate is open and puts the rest back when it closes", () => {
    const { animationSession, liveView, tab, calls, clipId, ids, armX, dispose } = createAnimatedModel();
    assert.deepEqual([liveView.key(), liveView.shownTransform(ids.arm)?.position.x], [null, 1]);

    tab.activate("animate");
    animationSession.seek(12000);
    assert.equal(armX(), 2);
    assert.deepEqual(
      [liveView.key(), liveView.shownTransform(ids.arm)?.position.x],
      [`clip:walk:${clipId}`, 2]
    );

    tab.activate("texture");
    assert.equal(armX(), 1);
    const { frames } = calls;
    assert.ok(frames > 0);
    animationSession.seek(0);
    assert.equal(calls.frames, frames, "a hidden clip asks for no frame");

    tab.activate("animate");
    animationSession.seek(24000);
    assert.equal(armX(), 3);
    dispose();
    assert.equal(armX(), 1);
  });

  test("follows key edits made while posing, and rebinds when the model changes", () => {
    const { set, clipId, document, tab, ids, armX } = createAnimatedModel();
    tab.activate("animate");

    set.writeKey(clipId, "Body/Arm", "position", animationKeyAt(0, 10, "step"));
    assert.equal(armX(), 11);

    document.rename(ids.arm, "Wing");
    assert.equal(armX(), 1);
  });
});

describe("AnimationPlayer", () => {
  function createPlayer(
    t: TestContext,
    clip: { length: number; loop?: boolean; }
  ) {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
    t.mock.method(performance, "now", () => Date.now());
    const { set, clipId, animationFocus, animationSession: session } = createAnimatedModel();
    set.changeClip(clipId, { loop: false, ...clip });

    return {
      session,
      animationFocus,
      advance(ms: number) {
        t.mock.timers.tick(ms);

        return [session.playback.tick, session.playback.playing];
      }
    };
  }

  test("moves the playhead with time and wraps while the preview loops, whatever the clip's loop", (t) => {
    const { session, advance } = createPlayer(t, { length: 24000 });
    session.togglePlay();

    assert.deepEqual(advance(500), [12000, true]);
    assert.deepEqual(advance(750), [6000, true]);
  });

  test("stops at the end when the preview does not loop, even for a looping clip", (t) => {
    const { session, advance } = createPlayer(t, { length: 24000, loop: true });
    session.toggleLoop();
    session.togglePlay();

    assert.deepEqual(advance(1500), [24000, false]);
  });

  test("turning the preview loop off while playing finishes the current pass", (t) => {
    const { session, advance } = createPlayer(t, { length: 24000 });
    session.togglePlay();
    advance(1250);
    session.toggleLoop();

    assert.deepEqual(advance(500), [18000, true]);
    assert.deepEqual(advance(500), [24000, false]);
  });

  test("carries on from a seek made while playing, and stops on pause or without a clip", (t) => {
    const { session, animationFocus, advance } = createPlayer(t, { length: 48000 });
    session.togglePlay();
    advance(100);
    session.seek(24000);
    assert.deepEqual(advance(500), [36000, true]);

    session.pause();
    assert.deepEqual(advance(500), [36000, false]);

    session.togglePlay();
    animationFocus.focusSet("walk");
    assert.deepEqual(advance(500), [36000, false]);
  });
});
