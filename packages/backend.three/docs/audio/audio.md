# Audio

`world.audio` plays sounds, with a volume per category, fades and positional
sound.

```ts
import { AssetReference } from "@jolly-pixel/asset";
import { SoundAssetType } from "@jolly-pixel/backend.three";

const jump = await world.assetCoordinator.load(
  new AssetReference("sfx/jump", SoundAssetType)
);

world.audio.play(jump);
world.audio.playAt(jump, { x: 4, y: 0, z: 2 });
world.audio.attach(jump, actor.node.object3D);
```

For music, see [AudioBackground](./audio-background.md). To place sounds in a
scene, see the [audio components](../components/audio.md).

## Autoplay

Browsers stay silent until the player clicks, touches the screen or presses a
key. Until then, looping sounds wait and the others are dropped. Pass
`queue: true` to make a sound wait too.

## Playing sounds

```ts
interface GlobalAudio {
  volume: number; // 1, in [0, 1]
  muted: boolean; // false
  readonly unlocked: boolean; // the page allows sound
  readonly mixer: AudioMixer;
  readonly listener: THREE.AudioListener;

  play(sound: Sound, options?: SoundPlayOptions): SoundInstance | null;
  playAt(sound: Sound, position: Vector3Like, options?: SoundPlayOptions): SoundInstance | null;
  attach(sound: Sound, object: THREE.Object3D, options?: SoundPlayOptions): SoundInstance | null;
  stopAll(options?: { category?: string; fade?: number; }): void;
  suspend(): Promise<void>;
  resume(): Promise<void>;
}
```

- `playAt` plays from a point, and `attach` follows an object. Both need a
  listener: set `addAudioListener` on the [camera](../components/camera.md#options)
  or add an [AudioListenerComponent](../components/audio.md#audiolistenercomponent).
- They return `null` when the sound does not play: dropped by autoplay, or
  still in its cooldown.
- At most 32 sounds play at once. A new one stops the oldest.

## Options

Each sound carries its own settings, saved in its file by the sound editor.
Options replace them for one play.

```ts
interface SoundPlayOptions {
  delay?: number; // 0, seconds
  fadeIn?: number; // 0, seconds
  gain?: number; // 1, multiplies the volume
  queue?: boolean; // the loop setting

  category?: string; // "sfx"
  volume?: number; // 1
  loop?: boolean; // false
  loopStart?: number; // 0, seconds
  loopEnd?: number; // 0, the end of the sound
  pitch?: number; // 1, in [0.01, 16]
  pitchVariation?: number; // 0, random share of the pitch, in [0, 0.9]
  cooldown?: number; // 0, seconds before the sound can play again
  maxInstances?: number; // 0, no limit
  spatial?: {
    refDistance?: number; // 1
    maxDistance?: number; // 100, "linear" only
    rolloffFactor?: number; // 1
    distanceModel?: "linear" | "inverse" | "exponential"; // "inverse"
  };
}
```

## SoundInstance

One sound being played. It emits `ended` when it finishes or stops.

```ts
interface SoundInstance {
  readonly state: "playing" | "paused" | "stopped";
  readonly playing: boolean;
  volume: number;
  pitch: number;

  pause(): void;
  resume(): void;
  fade(volume: number, seconds: number): void;
  stop(options?: { fade?: number; }): void;
}
```

## Volume settings

Each sound plays in a category: `music`, `sfx`, `ui`, `ambient`, `voice`, or
any name of yours.

```ts
const { mixer } = world.audio;

mixer.category("music").volume = 0.3;
mixer.category("sfx").muted = true;

localStorage.setItem("audio", JSON.stringify(mixer));
mixer.restore(JSON.parse(localStorage.getItem("audio") ?? "{}"));
```

The mixer emits `change` with the category that changed.
