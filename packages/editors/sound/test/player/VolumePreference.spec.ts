// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { SoundPlayer } from "#src/player/SoundPlayer.ts";
import { Volume } from "#src/player/volume/Volume.ts";
import { VolumePreference } from "#src/player/volume/VolumePreference.ts";
import { SOUND_PREFERENCES } from "#src/preferences.ts";
import { FakeAudioContext } from "../helpers/FakeAudioContext.ts";

describe("VolumePreference", () => {
  test("starts at half volume, then shares each change between players and settings until unfollowed", () => {
    const preference = new Preferences();
    const [first, second] = Array.from(
      { length: 2 },
      () => new SoundPlayer(new FakeAudioContext().asAudioContext())
    );
    const unfollow = new VolumePreference(preference).follow(first);
    assert.equal(first.volume.level, 0.5);

    first.volume = new Volume(0.3);
    new VolumePreference(preference).follow(second);
    assert.equal(second.volume.level, 0.3);

    preference.update(SOUND_PREFERENCES, { volume: 80 });
    assert.equal(first.volume.level, 0.8);

    unfollow();
    second.volume = new Volume(0.1);
    assert.equal(first.volume.level, 0.8);
    first.volume = new Volume(0.6);
    assert.equal(preference.values(SOUND_PREFERENCES).volume, 10);
  });
});
