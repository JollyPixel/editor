// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { roomBinding } from "@jolly-pixel/asset-server/testing";

// Import Internal Dependencies
import {
  ASSET_KINDS,
  pcm16WaveFile,
  SOUND_KIND,
  soundAssetKind
} from "#src/index.ts";
import {
  describeAudio,
  sineWaveFile
} from "../helpers/sound.ts";

// CONSTANTS
const kHandler = soundAssetKind();
const kRefLimit = 256 * 1024;

async function convert(
  extension: string,
  audio: Uint8Array
): Promise<Uint8Array> {
  const conversion = kHandler.conversions?.[extension];
  assert.ok(conversion !== undefined, extension);

  return (await conversion(audio)).content;
}

describe("soundAssetKind", () => {
  test("stores .ogg files, converting the other audio formats", () => {
    assert.deepEqual(ASSET_KINDS.handlers().map(({ kind }) => kind), [SOUND_KIND]);
    assert.deepEqual(ASSET_KINDS.descriptors.map(({ kind }) => kind), [SOUND_KIND]);
    assert.deepEqual(kHandler.extensions, { ".ogg": "audio/ogg" });
    assert.deepEqual(Object.keys(kHandler.conversions ?? {}), [".wav", ".mp3", ".flac", ".m4a", ".aac"]);
  });

  test("converts a .wav file into Ogg Opus that it loads, serializes back and clears", async() => {
    const content = await convert(".wav", sineWaveFile(44_100, 2));
    const { duration, ...track } = await describeAudio(content);
    assert.deepEqual(track, { codec: "opus", channels: 2 });
    assert.equal(Math.round(duration), 1);

    const state = kHandler.create("sound-1");
    kHandler.load(state, content);
    assert.deepEqual(await kHandler.serialize(state), content);
    kHandler.clear(state);
    assert.deepEqual(await kHandler.serialize(state), new Uint8Array());
  });

  test("refuses files without audio it can decode, and to load anything but Ogg", async() => {
    const wave = sineWaveFile(8_000, 1);
    const name = "InvalidAssetFileError";

    for (const [content, message] of [
      [Buffer.from("not a sound"), /not a supported audio file/],
      [Buffer.from("fLaC"), /not a supported audio file/],
      [wave.with(20, 0x99), /not a supported audio file/],
      [Buffer.from("OggS but not a page"), /no audio track/],
      [wave.slice(0, 44), /no audio samples/]
    ] as const) {
      await assert.rejects(convert(".mp3", content), { name, message });
    }
    assert.throws(
      () => kHandler.load(kHandler.create("sound-1"), wave),
      { name, message: /not an Ogg file/ }
    );
  });

  test("sends a sound above 256 KiB as a content reference when the server has them", async() => {
    const state = kHandler.create("sound-1");
    const binding = roomBinding({ kind: SOUND_KIND, state });
    const ref = { type: "ref", hash: "0".repeat(64), size: 1, ticket: "t" } as const;
    const withRefs = roomBinding({
      kind: SOUND_KIND,
      state,
      contentRef: () => Promise.resolve(ref)
    });

    for (const [size, room, expected] of [
      [kRefLimit, withRefs, null],
      [kRefLimit + 1, withRefs, ref],
      [kRefLimit + 1, binding, null]
    ] as const) {
      state.load(new Uint8Array(size));
      assert.deepEqual(await kHandler.commands?.live?.(room).encodeSnapshot?.(), expected);
    }
  });
});

test("pcm16WaveFile describes its audio, interleaves the channels and clamps their samples", async() => {
  const wave = pcm16WaveFile({
    sampleRate: 8_000,
    channels: 2,
    frames: 2,
    sample: (frame, channel) => [2, -2, 0.5, 0][frame * 2 + channel]
  });

  assert.deepEqual(await describeAudio(wave), { codec: "pcm-s16", channels: 2, duration: 2 / 8_000 });
  assert.equal(new DataView(wave.buffer).getUint32(28, true), 32_000, "bytes per second");
  assert.deepEqual([...new Int16Array(wave.buffer, 44)], [32_767, -32_767, 16_384, 0]);
});
