// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { SoundState } from "#src/index.ts";
import {
  describeAudio,
  SINE_OGG
} from "../helpers/sound.ts";

// CONSTANTS
const kMusic = { ...Systems.SOUND_SETTINGS_DEFAULTS, category: "music", loop: true, volume: 0.5 };

function stateWith(
  content: Uint8Array,
  set: Partial<Systems.SoundSettings>
): SoundState {
  const state = new SoundState();
  state.load(content);
  state.applyCommand({ action: "sound-settings-changed", set });

  return state;
}

function assertValidPages(
  content: Uint8Array
): void {
  const view = Buffer.from(content);
  for (let offset = 0, sequence = 0; offset < view.length; sequence++) {
    const audio = offset + 27 + view[offset + 26];
    const end = view.subarray(offset + 27, audio).reduce((sum, size) => sum + size, audio);
    const page = view.subarray(offset, end);
    assert.equal(page.readUInt32LE(18), sequence);

    const stored = page.readUInt32LE(22);
    page.fill(0, 22, 26);
    let crc = 0;
    for (const byte of page) {
      crc ^= byte << 24;
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc << 1) ^ (crc < 0 ? 0x04c11db7 : 0);
      }
    }
    assert.equal(crc >>> 0, stored, `checksum of page ${sequence}`);
    offset = end;
  }
}

test("SoundState replaces the settings in the file, keeping its audio and valid Ogg pages", async() => {
  const tagged = stateWith(SINE_OGG, { category: "music", loop: true, volume: 0.5 });
  const retagged = stateWith(tagged.bytes, { volume: 0.7 });
  const extraPage = stateWith(SINE_OGG, { category: "c".repeat(70_000) });

  assert.deepEqual(tagged.settings, kMusic);
  assert.deepEqual(retagged.settings, { ...kMusic, volume: 0.7 });
  assert.equal(retagged.bytes.byteLength, tagged.bytes.byteLength);
  assert.equal(extraPage.settings.category.length, 70_000);
  for (const { bytes, settings } of [tagged, retagged, extraPage]) {
    assert.deepEqual(Systems.readSoundSettings(Systems.OggHeader.parse(bytes)), settings);
    assertValidPages(bytes);
    assert.deepEqual(await describeAudio(bytes), await describeAudio(SINE_OGG));
  }
});
