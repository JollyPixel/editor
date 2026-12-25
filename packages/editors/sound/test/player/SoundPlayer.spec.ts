// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { Volume } from "#src/player/volume/Volume.ts";
import {
  FakeAudioContext,
  fakeBuffer
} from "../helpers/FakeAudioContext.ts";
import {
  followingPlayer,
  nextSound,
  OTHER_SOUND
} from "../helpers/listeners.ts";

function playerDecoding(
  channels: number[][],
  sampleRate?: number
) {
  const context = new FakeAudioContext();
  context.decoded = fakeBuffer(
    channels.map((samples) => new Float32Array(samples)),
    sampleRate
  );

  return followingPlayer(context);
}

describe("SoundPlayer", () => {
  for (const [direction, reversed, end, timecode, replayed] of [
    ["forward", false, 2, "0:02.0 / 0:02.0", 0.5],
    ["backward", true, 0, "0:00.0 / 0:02.0", 1.5]
  ] as const) {
    test(`holds the playhead at the end of a ${direction} pass, then replays from the start`, async() => {
      const { context, player } = await followingPlayer();
      player.retune(player.mode.withReversed(reversed));
      player.play();
      context.currentTime = 2.05;
      assert.equal(player.elapsed, end);
      assert.equal(player.timecode(), timecode);

      context.sources[0].end();
      assert.equal(player.playing, false);
      assert.equal(player.elapsed, null);
      assert.equal(player.position, end);

      player.play();
      context.currentTime = 2.55;
      assert.equal(player.elapsed, replayed);
    });
  }

  test("resumes from where it was paused", async() => {
    const { context, player } = await followingPlayer();
    player.play();
    context.currentTime = 0.5;
    player.pause();
    context.currentTime = 1;
    assert.equal(player.playing, false);
    assert.equal(player.position, 0.5);
    assert.equal(player.timecode(), "0:00.5 / 0:02.0");

    player.play();
    assert.equal(context.sources[1].offset, 0.5);
  });

  test("moves the cursor without playing when seeking while paused", async() => {
    const { context, player } = await followingPlayer();
    player.seek(0.25);
    assert.equal(player.playing, false);
    assert.equal(context.sources.length, 0);
    assert.equal(player.position, 0.5);

    player.play();
    assert.equal(context.sources[0].offset, 0.5);
  });

  test("keeps playing after a restart when the replaced playback reports its end", async() => {
    const { context, player } = await followingPlayer();
    player.play();
    player.play();
    context.sources[0].end();

    assert.equal(context.sources[0].stopped, true);
    assert.equal(player.playing, true);
  });

  test("loops the playing sound, and finishes the current pass once loop is off", async() => {
    const { context, player } = await followingPlayer();
    const [loop, once] = [player.mode.withLoop(true), player.mode];
    player.play();
    player.retune(loop);
    context.currentTime = 2.5;
    assert.equal(context.sources[0].loop, true);
    assert.equal(player.elapsed, 0.5);

    player.retune(once);
    context.currentTime = 3;
    assert.equal(context.sources[0].loop, false);
    assert.equal(player.elapsed, 1);
  });

  test("changes speed without restarting the sound that is playing", async() => {
    const { context, player } = await followingPlayer();
    player.play();
    context.currentTime = 0.5;
    player.retune(player.mode.withSpeed(2));
    context.currentTime = 0.75;

    assert.equal(context.sources.length, 1);
    assert.equal(context.sources[0].playbackRate.value, 2);
    assert.equal(player.elapsed, 1);
  });

  test("plays a reversed copy of the sound from its end", async() => {
    const { context, player } = await playerDecoding([[1, 2, 3, 4]], 2);
    player.retune(player.mode.withReversed(true));
    player.play();
    context.currentTime = 0.5;

    const [source] = context.sources;
    assert.deepEqual(source.buffer?.getChannelData(0), new Float32Array([4, 3, 2, 1]));
    assert.deepEqual(context.decoded.getChannelData(0), new Float32Array([1, 2, 3, 4]));
    assert.equal(source.offset, 0);
    assert.equal(player.elapsed, 1.5);
  });

  test("turns around at the playhead, and wraps a reversed loop back to its end", async() => {
    const { context, player } = await followingPlayer();
    player.play();
    context.currentTime = 0.5;
    player.retune(player.mode.withReversed(true));
    context.currentTime = 0.75;
    assert.equal(context.sources[0].stopped, true);
    assert.equal(context.sources[1].offset, 1.5);
    assert.equal(player.elapsed, 0.25);

    player.retune(player.mode.withLoop(true));
    context.currentTime = 1.25;
    assert.equal(player.elapsed, 1.75);
    const { loopStart, loopEnd } = context.sources[1];
    assert.deepEqual([loopStart, loopEnd], [0, 2]);
  });

  test("sets the output level to the square of the volume, within 0 and 1", async() => {
    const { context, player } = await followingPlayer();
    let changes = 0;
    player.subscribe("volume", () => changes++);
    player.volume = new Volume(0.25);
    player.volume = new Volume(0.25);
    assert.equal(changes, 1);
    assert.equal(context.output.gain.value, 0.0625);

    player.volume = new Volume(2);
    assert.equal(player.volume.level, 1);
    assert.equal(context.output.gain.value, 1);
  });

  test("rounds the time to tenths of a second and carries them into minutes", async() => {
    const { context, player } = await playerDecoding([Array.from({ length: 59_960 }, () => 0)], 1_000);
    player.play();
    context.currentTime = 30.04;

    assert.equal(player.timecode(), "0:30.0 / 1:00.0");
  });

  for (const [reason, status, decode, bytes] of [
    ["the document holds no bytes", "empty", () => Promise.reject(new Error("decoded")), null],
    ["the decoded sound holds no samples", "empty", async() => fakeBuffer([new Float32Array(0)])],
    ["the browser cannot decode it", "undecodable", () => Promise.reject(new Error("bad"))]
  ] as [string, string, () => Promise<AudioBuffer>, null?][]) {
    test(`reports an ${status} sound that cannot play when ${reason}`, async() => {
      const context = new FakeAudioContext();
      context.decodeAudioData = decode;
      const { player } = await followingPlayer(context, bytes);
      player.play();
      player.trigger();
      player.seek(0.5);

      assert.equal(player.playing, false);
      assert.equal(context.sources.length, 0);
      assert.equal(player.status, status);
      assert.equal(player.timecode(), "0:00.0 / 0:00.0");
      assert.equal(player.format(), null);
      assert.deepEqual(player.waveform(4, 2), []);
    });
  }

  test("stops, rewinds and reloads the sound when the document resets", async() => {
    const { context, document, player } = await followingPlayer();
    assert.deepEqual(player.format(), {
      sampleRate: "44.1 kHz",
      channels: "Mono"
    });
    player.play();
    context.currentTime = 0.5;
    context.decoded = fakeBuffer([new Float32Array(4), new Float32Array(4)], 48_000);
    const reloaded = nextSound(player);
    document.load(OTHER_SOUND);
    await reloaded;

    assert.equal(player.playing, false);
    assert.equal(player.position, 0);
    assert.deepEqual(player.format(), {
      sampleRate: "48 kHz",
      channels: "Stereo"
    });
  });

  test("plays nothing while a reset is decoding, and keeps only the newest sound", async() => {
    const { context, document, player } = await followingPlayer();
    const decodes: Array<(buffer: AudioBuffer) => void> = [];
    context.decodeAudioData = () => new Promise((resolve) => {
      decodes.push(resolve);
    });
    document.load(OTHER_SOUND);
    document.load(OTHER_SOUND.slice());
    player.play();
    assert.equal(player.status, "decoding");
    assert.equal(player.playing, false);
    assert.equal(player.duration, null);

    decodes[1](fakeBuffer([new Float32Array(4), new Float32Array(4)]));
    await setImmediate();
    decodes[0](fakeBuffer([new Float32Array(4)]));
    await setImmediate();
    assert.equal(player.status, "ready");
    assert.equal(player.format()?.channels, "Stereo");
  });

  test("draws each waveform column from the lowest to the highest sample of every channel", async() => {
    const long = Array.from({ length: 100_000 }, () => 0);
    for (const [title, channels, width, height, bars] of [
      ["two channels", [[0.5, -0.25, 0, 0.75], [-0.5, 0.25, -1, 0.5]], 2, 4, [[1, 2], [0.5, 3.5]]],
      ["a long sound", [long.with(3, 1), long.with(99_999, -1)], 2, 2, [[0, 1], [1, 1]]],
      ["more columns than samples", [[-0.5, 0.5]], 4, 2, [[1.5, 1], [1.5, 1], [0.5, 1], [0.5, 1]]]
    ] as [string, number[][], number, number, number[][]][]) {
      const { player } = await playerDecoding(channels);

      assert.deepEqual(
        player.waveform(width, height).map((bar) => [bar.top, bar.height]),
        bars,
        title
      );
    }
  });

  test("stops every sound and closes the audio when disposed", async() => {
    const { context, document, player } = await followingPlayer();
    player.play();
    player.trigger();
    player.dispose();
    document.load(OTHER_SOUND);

    assert.deepEqual(context.sources.map((source) => source.stopped), [true, true]);
    assert.deepEqual([context.output.outputs, context.panner.outputs], [[], []]);
    assert.equal(context.state, "closed");
    assert.equal(player.status, "ready");
  });
});
