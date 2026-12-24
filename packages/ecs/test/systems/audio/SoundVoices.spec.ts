// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SignalEvent } from "../../../src/index.ts";
import {
  SOUND_SETTINGS_DEFAULTS,
  SoundVoices
} from "../../../src/systems/audio/index.ts";

class FakeVoice {
  readonly name: string;
  readonly ended = new SignalEvent();
  fade: number | null = null;

  constructor(
    name: string
  ) {
    this.name = name;
  }

  once(
    _event: "ended",
    listener: () => void
  ) {
    this.ended.connect(listener, { once: true });
  }

  stop(
    options: { fade: number; }
  ) {
    this.fade = options.fade;
  }
}

test("SoundVoices refuses a sound cooling down and stops the oldest voice past a limit", () => {
  const voices = new SoundVoices<FakeVoice>(3);
  const settings = { ...SOUND_SETTINGS_DEFAULTS, cooldown: 1, maxInstances: 2 };
  const step = {};
  function names() {
    return Array.from(voices, ({ name }) => name);
  }
  function start(
    name: string,
    now: number,
    sound = step
  ) {
    return voices.start(sound, settings, now, () => new FakeVoice(name));
  }
  const first = start("first", 0);
  assert.equal(start("early", 0.5), null);
  assert.equal(voices.start(step, settings, 1, () => null), null);
  const second = start("second", 1);
  start("third", 2);
  assert.deepEqual(names(), ["second", "third"]);
  assert.equal(first?.fade, 0.03);
  start("music", 2, {});
  start("wind", 2, {});
  assert.deepEqual(names(), ["third", "music", "wind"]);
  assert.equal(second?.fade, 0.03);
  const [third] = voices;
  third.ended.emit();
  assert.equal(voices.size, 2);
  assert.equal(third.fade, null);
  voices.stopAll();
  assert.equal(voices.size, 0);
  assert.equal(new SoundVoices(0).limit, 1);
});
