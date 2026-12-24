// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  mergeSoundSettings,
  OggHeader,
  parseSoundSettings,
  readSoundSettings,
  SOUND_SETTINGS_DEFAULTS,
  SOUND_SETTINGS_TAG,
  variedPitch,
  writeSoundSettings
} from "../../../src/systems/audio/index.ts";

// CONSTANTS
const kOpusHead = Buffer.from("OpusHead\x01\x02");
const kVorbisHead = Buffer.from("\x01vorbis");
const kVorbisSetup = Buffer.from("\x05vorbis");
const kSettings = `${SOUND_SETTINGS_TAG}={"category":"music","loop":true}`;
const kTagged = { ...SOUND_SETTINGS_DEFAULTS, category: "music", loop: true };

function lengthPrefixed(
  text: string
): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32LE(Buffer.byteLength(text));

  return Buffer.concat([length, Buffer.from(text)]);
}

function commentPacket(
  magic: string,
  comments: readonly string[],
  vendor = "test"
): Buffer {
  const count = Buffer.alloc(4);
  count.writeUInt32LE(comments.length);

  return Buffer.concat([
    Buffer.from(magic),
    lengthPrefixed(vendor),
    count,
    ...comments.map(lengthPrefixed)
  ]);
}

function oggStream(
  ...packets: readonly Buffer[]
): Buffer {
  const pages = packets.flatMap((packet) => {
    const lacing = Buffer.alloc(Math.floor(packet.length / 255) + 1, 255);
    lacing[lacing.length - 1] = packet.length % 255;

    return Array.from({ length: Math.ceil(lacing.length / 255) }, (_, page) => {
      const segments = lacing.subarray(page * 255, (page + 1) * 255);
      const header = Buffer.alloc(27);
      header.write("OggS");
      header[26] = segments.length;

      return Buffer.concat([
        header,
        segments,
        packet.subarray(page * 255 * 255, (page + 1) * 255 * 255)
      ]);
    });
  });
  for (const [index, page] of pages.entries()) {
    page.writeUInt32LE(7, 14);
    page.writeUInt32LE(index, 18);
  }

  return Buffer.concat(pages);
}

function pageNumbers(
  stream: Uint8Array
): number[] {
  const bytes = Buffer.from(stream);
  const numbers: number[] = [];
  for (let at = bytes.indexOf("OggS"); at !== -1; at = bytes.indexOf("OggS", at + 4)) {
    assert.equal(bytes.readUInt32LE(at + 14), 7);
    numbers.push(bytes.readUInt32LE(at + 18));
  }

  return numbers;
}

describe("readSoundSettings", () => {
  test("reads the settings tag of an Opus or Vorbis file, whatever its case and size", () => {
    const lowerCase = kSettings.replace(SOUND_SETTINGS_TAG, "jollypixel_sound");
    const longVendor = "v".repeat(70_000);
    for (const stream of [
      oggStream(kOpusHead, commentPacket("OpusTags", ["TITLE=Theme", kSettings])),
      oggStream(kVorbisHead, commentPacket("\x03vorbis", [lowerCase]), kVorbisSetup),
      oggStream(kOpusHead, commentPacket("OpusTags", [kSettings], longVendor))
    ]) {
      assert.deepEqual(readSoundSettings(OggHeader.parse(stream)), kTagged);
    }
  });

  test("falls back to the defaults without a valid settings tag", () => {
    const tagged = commentPacket("OpusTags", [kSettings]);
    for (const [problem, stream] of Object.entries({
      "no tag": oggStream(kOpusHead, commentPacket("OpusTags", ["TITLE=Theme"])),
      "invalid JSON": oggStream(kOpusHead, commentPacket("OpusTags", [`${SOUND_SETTINGS_TAG}={`])),
      "not an object": oggStream(kOpusHead, commentPacket("OpusTags", [`${SOUND_SETTINGS_TAG}=[]`])),
      "not Ogg": Buffer.from("RIFF....WAVE"),
      "unknown codec": oggStream(Buffer.from("Speex"), tagged),
      "wrong comment packet": oggStream(kOpusHead, commentPacket("OpusTagz", [kSettings])),
      "truncated comments": oggStream(kOpusHead, tagged.subarray(0, -1)),
      "truncated vendor": oggStream(kOpusHead, tagged.subarray(0, 10)),
      "truncated page": oggStream(kOpusHead, tagged).subarray(0, -1)
    })) {
      assert.deepEqual(readSoundSettings(OggHeader.parse(stream)), SOUND_SETTINGS_DEFAULTS, problem);
    }
  });
});

describe("writeSoundSettings", () => {
  test("replaces the tag and renumbers the pages after it, leaving the audio alone", () => {
    const audio = Buffer.from("audio data");
    const stream = oggStream(
      kVorbisHead,
      commentPacket("\x03vorbis", ["TITLE=Theme", kSettings]),
      kVorbisSetup,
      audio
    );
    const header = OggHeader.parse(stream);
    assert.ok(header);
    const settings = { ...SOUND_SETTINGS_DEFAULTS, category: "ui".repeat(40_000), volume: 0.5 };
    const written = writeSoundSettings(header, settings);
    const reread = OggHeader.parse(written);
    assert.ok(reread);
    assert.deepEqual(readSoundSettings(reread), settings);
    assert.equal(reread.comment("title"), "Theme");
    assert.equal(reread.comments.length, 2);
    assert.deepEqual(pageNumbers(stream), [0, 1, 2, 3]);
    assert.deepEqual(pageNumbers(written), [0, 1, 2, 3]);
    assert.deepEqual(Buffer.from(written).subarray(-audio.length), audio);
    const shrunk = writeSoundSettings(reread, SOUND_SETTINGS_DEFAULTS);
    assert.deepEqual(pageNumbers(shrunk), [0, 1, 2]);
  });
});

describe("sound settings", () => {
  test("are clamped to what can be played, and keep the base for undefined fields", () => {
    const base = { ...SOUND_SETTINGS_DEFAULTS, category: "music", loopStart: 2 };
    assert.deepEqual(
      mergeSoundSettings(base, {
        category: "",
        volume: 2,
        loopStart: undefined,
        loopEnd: -1,
        pitch: 0,
        pitchVariation: 5,
        cooldown: -1,
        maxInstances: 2.7,
        spatial: { refDistance: -1, maxDistance: undefined, distanceModel: "linear" }
      }),
      {
        ...base,
        pitch: 0.01,
        pitchVariation: 0.9,
        maxInstances: 2,
        spatial: { ...base.spatial, refDistance: 0, distanceModel: "linear" }
      }
    );
  });

  test("ignore fields of another type", () => {
    const data = { volume: "loud", loop: 1, spatial: { distanceModel: "cubic", refDistance: 3 } };
    assert.deepEqual(parseSoundSettings(data), {
      ...SOUND_SETTINGS_DEFAULTS,
      spatial: { ...SOUND_SETTINGS_DEFAULTS.spatial, refDistance: 3 }
    });
  });

  test("vary the pitch by the rolled share of its variation", () => {
    const settings = { ...SOUND_SETTINGS_DEFAULTS, pitch: 2, pitchVariation: 0.5 };
    assert.deepEqual([-1, 0, 1].map((roll) => variedPitch(settings, roll)), [1, 2, 3]);
    const rolled = variedPitch(settings);
    assert.ok(rolled >= 1 && rolled <= 3);
  });
});
