# Audio components

Components that play [sounds](../audio/audio.md) from the actors of a scene.

## AudioSourceComponent

Plays one sound from the position of its actor. A new `play()` stops the
previous one.

```ts
import { AudioSourceComponent } from "@jolly-pixel/backend.three";

const jukebox = actor.addComponentAndGet(AudioSourceComponent, {
  sound: music,
  playOnStart: true
});

jukebox.stop({ fade: 2 });
```

```ts
interface AudioSourceOptions {
  sound?: Sound | null; // null
  spatial?: boolean; // true, false plays it everywhere
  playOnStart?: boolean; // false
  volume?: number; // 1, multiplies the sound's volume
}

interface AudioSourceComponent {
  sound: Sound | null;
  readonly playing: boolean;

  configure(options: AudioSourceOptions): this; // all but sound
  play(options?: SoundPlayOptions): SoundInstance | null;
  stop(options?: { fade?: number }): void; // seconds
  pause(): void;
  resume(): void;
}
```

## AudioListenerComponent

Hears positional sounds from its actor, such as the player in a third-person
game. To hear from the camera, set its `addAudioListener` option instead.

## AudioZoneComponent

A box or sphere around the actor that reacts to the listener, or to the actor
named by `target`.

- `"ambient"` loops the sound inside the zone, and fades it out over `falloff`
  units outside.
- `"trigger"` plays the sound on entry.

```ts
import { AudioZoneComponent } from "@jolly-pixel/backend.three";

const cave = actor.addComponentAndGet(AudioZoneComponent, {
  sound: dripping,
  size: { x: 10, y: 4, z: 10 }
});

cave.entered.connect(() => console.log("In the cave"));
```

```ts
interface AudioZoneOptions {
  sound?: Sound | null; // null, the signals still fire
  mode?: "ambient" | "trigger"; // "ambient"
  shape?: "box" | "sphere"; // "box"
  size?: Vector3Like; // { x: 4, y: 4, z: 4 }, box
  radius?: number; // 2, sphere
  falloff?: number; // 2, ambient
  target?: string; // "" for the listener, or an actor name or path
  stopOnExit?: boolean; // true, trigger
  volume?: number; // 1, multiplies the sound's volume
}

interface AudioZoneComponent {
  readonly entered: SignalEvent<[target: Actor | null]>; // null for the listener
  readonly exited: SignalEvent<[target: Actor | null]>;
  readonly inside: boolean;
  sound: Sound | null;

  configure(options: AudioZoneOptions): this; // all but sound
}
```
