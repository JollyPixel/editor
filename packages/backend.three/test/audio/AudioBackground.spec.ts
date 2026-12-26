// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { AssetReference } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { SoundAssetType } from "../../src/assets/loaders/SoundAssetLoader.ts";
import {
  AudioBackground,
  type AudioBackgroundOptions,
  type AudioBackgroundPlaylist,
  type AudioBackgroundTrack
} from "../../src/audio/AudioBackground.ts";
import { GlobalAudio } from "../../src/audio/GlobalAudio.ts";
import { Sound } from "../../src/audio/Sound.ts";
import {
  fakeAudioBuffer,
  installFakeAudioContext,
  type FakeBufferSource
} from "../helpers/audio/FakeAudioContext.ts";

function musicTrack(
  name: string,
  volume?: number
): AudioBackgroundTrack {
  return {
    name,
    sound: new AssetReference(name, SoundAssetType),
    volume
  };
}

// CONSTANTS
const kPlaylists: AudioBackgroundPlaylist[] = [
  {
    name: "main",
    tracks: [musicTrack("track1", 0.8), musicTrack("track2"), musicTrack("track3")],
    onEnd: "loop"
  },
  {
    name: "secondary",
    tracks: [musicTrack("ambient")],
    onEnd: "stop"
  },
  {
    name: "chained",
    tracks: [musicTrack("intro")],
    onEnd: "play-next-playlist",
    nextPlaylistName: "secondary"
  },
  {
    name: "broken",
    tracks: [musicTrack("outro")],
    onEnd: "play-next-playlist",
    nextPlaylistName: "nonexistent"
  }
];

function setup(
  options: Partial<AudioBackgroundOptions> = {}
) {
  const context = installFakeAudioContext();
  const audio = new GlobalAudio();
  const load = mock.fn(
    async(_reference: AssetReference<Sound>) => new Sound(fakeAudioBuffer())
  );
  const background = new AudioBackground({
    audio,
    assets: { load },
    playlists: kPlaylists,
    autoPlay: false,
    ...options
  });

  return {
    context,
    audio,
    load,
    background,
    loadedTracks: () => load.mock.calls.map((call) => call.arguments[0].id.value),
    async endTrack(
      instance = background.instance
    ): Promise<void> {
      assert.ok(instance);
      (instance.audio.source as unknown as FakeBufferSource).end();
      await setImmediate();
    }
  };
}

describe("Audio.AudioBackground", () => {
  test("should play a track on the music category with its volume", async() => {
    const { background, loadedTracks } = setup();
    assert.deepStrictEqual([background.instance, background.track], [null, null]);
    await background.play([0, 0]);

    assert.strictEqual(background.track?.name, "track1");
    assert.strictEqual(background.instance?.settings.category, "music");
    assert.strictEqual(background.instance.volume, 0.8);
    assert.deepStrictEqual(loadedTracks(), ["track1"]);
  });

  test("should play a track given as a sound without loading it", async() => {
    const sound = new Sound(fakeAudioBuffer());
    const { background } = setup({
      assets: undefined,
      playlists: [{ name: "inline", tracks: [{ name: "theme", sound }] }]
    });
    await background.play("inline.theme");

    assert.strictEqual(background.instance?.sound, sound);
  });

  test("should refuse to load a track without the assets option", async() => {
    const { background } = setup({ assets: undefined });

    await assert.rejects(background.play([0, 0]), /"track1" needs the assets option/);
  });

  test("should start music asked for before the page allows sound", async() => {
    const { context, background } = setup();
    context.state = "suspended";
    await background.play([0, 0]);

    assert.strictEqual(background.isPlaying, true);
  });

  test("should auto-play the first track or the given one", async() => {
    for (const [autoPlay, expected] of [
      [true, "track1"],
      ["secondary.ambient", "ambient"],
      [[0, 1], "track2"]
    ] as [AudioBackgroundOptions["autoPlay"], string][]) {
      const { background, loadedTracks } = setup({ autoPlay });
      await setImmediate();

      assert.strictEqual(background.track?.name, expected);
      assert.deepStrictEqual(loadedTracks(), [expected]);
    }
  });

  test("should reject a track that does not exist", async() => {
    const { background } = setup();
    await assert.rejects(
      () => background.play("invalid.track"),
      /Track not found: invalid\.track/
    );
    await assert.rejects(() => background.play([10, 0]), /Track not found:/);
  });

  test("should report a track that fails to load while advancing", async() => {
    const errors: unknown[] = [];
    const { background, load, endTrack } = setup({
      onError: (error) => errors.push(error)
    });
    await background.play([0, 0]);
    const failure = new Error("network");
    load.mock.mockImplementation(() => Promise.reject(failure));
    await endTrack();

    assert.deepStrictEqual(errors, [failure]);
  });

  test("should pause and resume the current track", async() => {
    const { background, loadedTracks } = setup();
    await background.play([0, 0]);
    background.pause();
    assert.strictEqual(background.isPaused, true);
    await background.play();
    assert.strictEqual(background.isPlaying, true);
    assert.strictEqual(loadedTracks().length, 1);
  });

  test("should crossfade into a newly played track", async() => {
    const { audio, background, endTrack } = setup({ crossfade: 2 });
    await background.play([0, 0]);
    const first = background.instance;
    await background.play([0, 1]);
    assert.strictEqual(first?.state, "stopped");
    assert.strictEqual(background.track?.name, "track2");
    assert.deepStrictEqual([...audio.voices], [first, background.instance]);

    await endTrack(first);
    assert.deepStrictEqual([...audio.voices], [background.instance]);
  });

  test("should discard a track that finishes loading after a newer request", async() => {
    const { audio, background, load } = setup();
    const slow = Promise.withResolvers<Sound>();
    load.mock.mockImplementationOnce(() => slow.promise);
    const stale = background.play([0, 0]);
    await background.play([0, 1]);
    const { instance } = background;
    slow.resolve(new Sound(fakeAudioBuffer()));
    await stale;

    assert.ok(instance);
    assert.strictEqual(background.track?.name, "track2");
    assert.deepStrictEqual([...audio.voices], [instance]);
  });

  test("should advance through a playlist, then follow its onEnd", async() => {
    for (const [start, ...expected] of [
      ["main.track1", "track2", "track3", "track1"],
      ["secondary.ambient", null],
      ["chained.intro", "ambient", null],
      ["broken.outro", null]
    ] as const) {
      const { background, endTrack } = setup();
      await background.play(start);
      for (const name of expected) {
        await endTrack();
        assert.strictEqual(background.track?.name ?? null, name, start);
        assert.strictEqual(background.instance === null, name === null, start);
      }
    }
  });
});
