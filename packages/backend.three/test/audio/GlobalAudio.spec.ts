// Import Node.js Dependencies
import {
  describe,
  test,
  beforeEach
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  GlobalAudio,
  type SoundPlayOptions
} from "../../src/audio/GlobalAudio.ts";
import { Sound } from "../../src/audio/Sound.ts";
import type { SoundInstance } from "../../src/audio/SoundInstance.ts";
import {
  audibleGain,
  fakeAudioBuffer,
  installFakeAudioContext,
  type FakeAudioContext,
  type FakeBufferSource,
  type FakeGainNode,
  type FakePannerNode
} from "../helpers/audio/FakeAudioContext.ts";

function playingSource(
  instance: SoundInstance
): FakeBufferSource {
  return instance.audio.source as unknown as FakeBufferSource;
}

function findFader(
  instance: SoundInstance
): FakeGainNode {
  const gain = instance.audio.gain as unknown as FakeGainNode;

  return [...gain.connections][0] as FakeGainNode;
}

describe("Audio.GlobalAudio", () => {
  let context: FakeAudioContext;
  let audio: GlobalAudio;

  beforeEach(() => {
    context = installFakeAudioContext();
    audio = new GlobalAudio();
  });

  function play(
    settings: ConstructorParameters<typeof Sound>[1] = {},
    options: SoundPlayOptions = {}
  ): SoundInstance {
    const instance = audio.play(new Sound(fakeAudioBuffer(), settings), options);
    assert.ok(instance);

    return instance;
  }

  test("should open no audio context before a sound plays", (t) => {
    const createGain = t.mock.method(context, "createGain");
    audio.volume = 0.5;
    audio.mixer.category("music").muted = true;

    assert.strictEqual(createGain.mock.callCount(), 0);
  });

  test("should route each sound through its category and the master volume", () => {
    const [effect, music] = [play(), play({ category: "music" })];
    function gains(): number[] {
      return [effect, music].map((instance) => audibleGain(instance.audio.gain));
    }
    audio.volume = 0.8;
    audio.mixer.category("sfx").volume = 0.5;
    assert.deepStrictEqual(gains(), [0.4, 0.8]);

    audio.mixer.category("sfx").muted = true;
    assert.deepStrictEqual(gains(), [0, 0.8]);
    audio.muted = true;
    assert.deepStrictEqual(gains(), [0, 0]);
    audio.stopAll({ category: "music" });
    assert.deepStrictEqual([effect.state, music.state], ["playing", "stopped"]);
  });

  test("should play with the sound settings unless the play overrides them", () => {
    const instance = play({
      category: "ambient",
      volume: 0.5,
      loop: true,
      loopStart: 0.25
    }, { volume: 0.25 });
    const { loop, loopStart } = playingSource(instance);

    assert.deepStrictEqual([loop, loopStart], [true, 0.25]);
    assert.strictEqual(instance.volume, 0.25);
    assert.strictEqual(instance.settings.category, "ambient");
  });

  test("should vary the pitch of each play within the sound variation", (t) => {
    const random = t.mock.method(Math, "random");
    for (const [roll, pitch] of [[1, 2.5], [0, 1.5]]) {
      random.mock.mockImplementation(() => roll);

      assert.strictEqual(play({ pitch: 2, pitchVariation: 0.25 }).pitch, pitch);
    }
  });

  test("should refuse a play during the sound cooldown", () => {
    const sound = new Sound(fakeAudioBuffer(), { cooldown: 1 });
    assert.ok(audio.play(sound));
    context.currentTime = 0.5;
    assert.strictEqual(audio.play(sound), null);
    context.currentTime = 1;
    assert.ok(audio.play(sound));
  });

  test("should stop the oldest play past the max instances or the voice limit", () => {
    const single = new Sound(fakeAudioBuffer(), { maxInstances: 2 });
    for (const [limited, sounds] of [
      [audio, [single, single, single]],
      [
        new GlobalAudio({ maxVoices: 2 }),
        [0, 1, 2].map(() => new Sound(fakeAudioBuffer()))
      ]
    ] as const) {
      const instances = sounds.map((sound) => limited.play(sound));

      assert.deepStrictEqual(
        instances.map((instance) => instance?.state),
        ["stopped", "playing", "playing"]
      );
      assert.deepStrictEqual([...limited.voices], instances.slice(1));
    }
  });

  test("should drop one-shots until the page allows sound but start loops and queued plays", async() => {
    context.state = "suspended";
    const oneShot = new Sound(fakeAudioBuffer());
    assert.strictEqual(audio.play(oneShot), null);
    play({ loop: true });
    assert.ok(audio.play(oneShot, { queue: true }));

    await audio.resume();
    assert.ok(audio.play(oneShot));
  });

  test("should resume the audio context on the first gesture of the page", (t) => {
    const page = document.createElement("div");
    for (const name of ["addEventListener", "removeEventListener"] as const) {
      const original = Object.getOwnPropertyDescriptor(globalThis, name);
      Object.defineProperty(globalThis, name, {
        configurable: true,
        value: page[name].bind(page)
      });
      t.after(() => {
        if (original === undefined) {
          Reflect.deleteProperty(globalThis, name);
        }
        else {
          Object.defineProperty(globalThis, name, original);
        }
      });
    }
    context.state = "suspended";
    const resume = t.mock.method(context, "resume");
    assert.strictEqual(audio.unlocked, false);
    page.dispatchEvent(new window.Event("pointerdown"));
    page.dispatchEvent(new window.Event("keydown"));

    assert.strictEqual(audio.unlocked, true);
    assert.strictEqual(resume.mock.callCount(), 1);
  });

  test("should pause, resume and bound the pitch of a sound until it stopped", () => {
    const instance = play();
    instance.pitch = -1;
    assert.strictEqual(instance.pitch, 0.01);
    instance.pause();
    assert.strictEqual(instance.state, "paused");
    instance.resume();
    assert.strictEqual(instance.state, "playing");

    instance.pause();
    instance.stop({ fade: 2 });
    instance.fade(1, 1);
    assert.deepStrictEqual([instance.state, audio.voices.size], ["stopped", 0]);
    assert.deepStrictEqual(findFader(play()).gain.ramps, []);
  });

  test("should fade a sound in", () => {
    assert.deepStrictEqual(
      findFader(play({}, { fadeIn: 2 })).gain.ramps,
      [{ value: 1, endTime: 2 }]
    );
  });

  test("should fade a sound out before it stops and end it once", () => {
    const instance = play();
    const source = playingSource(instance);
    const fader = findFader(instance);
    let ended = 0;
    instance.on("ended", () => ended++);
    context.currentTime = 1;
    instance.stop({ fade: 0.5 });
    assert.deepStrictEqual(fader.gain.ramps, [{ value: 0, endTime: 1.5 }]);
    assert.strictEqual(source.stoppedAt, 1.5);
    assert.strictEqual(ended, 0);

    source.end();
    instance.stop();
    assert.strictEqual(ended, 1);
    assert.strictEqual(audio.voices.size, 0);
    assert.strictEqual(audibleGain(fader), 0);
  });

  test("should place a positional sound at a point with its spatial settings", () => {
    const spatial = {
      refDistance: 2,
      maxDistance: 30,
      distanceModel: "linear"
    } as const;
    const instance = audio.playAt(
      new Sound(fakeAudioBuffer(), { spatial }),
      { x: 1, y: 2, z: 3 }
    );
    assert.ok(instance?.audio instanceof THREE.PositionalAudio);
    const panner = instance.audio.panner as unknown as FakePannerNode;

    assert.deepStrictEqual(
      [panner.positionX.value, panner.positionY.value, panner.positionZ.value],
      [1, 2, 3]
    );
    assert.partialDeepStrictEqual({ ...panner }, spatial);
  });

  test("should keep an attached sound on its object until it reaches its end", () => {
    const object = new THREE.Object3D();
    const instance = audio.attach(new Sound(fakeAudioBuffer()), object);
    assert.ok(instance);
    let ended = 0;
    instance.on("ended", () => ended++);
    assert.strictEqual(instance.audio.parent, object);
    playingSource(instance).end();

    assert.strictEqual(instance.audio.parent, null);
    assert.strictEqual(instance.state, "stopped");
    assert.strictEqual(ended, 1);
    assert.strictEqual(audio.voices.size, 0);
  });

  test("should keep the sound settings within their valid range", () => {
    const { settings } = new Sound(fakeAudioBuffer(), { category: "", volume: 4, maxInstances: 2.7 });

    assert.deepStrictEqual(settings, {
      ...Systems.SOUND_SETTINGS_DEFAULTS,
      volume: 1,
      maxInstances: 2
    });
  });
});
