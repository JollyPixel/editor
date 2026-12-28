# AudioBackground

Plays background music from playlists, in the `music` category of
[`world.audio`](./audio.md).

```ts
import { AssetReference } from "@jolly-pixel/asset";
import { AudioBackground, SoundAssetType } from "@jolly-pixel/backend.three";

const music = new AudioBackground({
  audio: world.audio,
  assets: world.assetCoordinator,
  crossfade: 1.5,
  autoPlay: "ambient.forest",
  playlists: [
    {
      name: "ambient",
      onEnd: "loop",
      tracks: [
        { name: "forest", sound: new AssetReference("music/forest", SoundAssetType) },
        { name: "rain", sound: new AssetReference("music/rain", SoundAssetType) }
      ]
    },
    {
      name: "battle",
      onEnd: "play-next-playlist",
      nextPlaylistName: "ambient",
      tracks: [
        { name: "boss", sound: new AssetReference("music/boss", SoundAssetType) }
      ]
    }
  ]
});

await music.play("battle.boss");
```

## Options

```ts
interface AudioBackgroundOptions {
  audio: GlobalAudio;
  assets?: AssetCoordinator; // required for tracks given as references
  playlists: AudioBackgroundPlaylist[];
  autoPlay?: boolean | string; // false, true plays the first track
  crossfade?: number; // 0, seconds
  onError?: (error: Error) => void;
}

interface AudioBackgroundPlaylist {
  name: string;
  tracks: AudioBackgroundTrack[];
  onEnd?: "stop" | "loop" | "play-next-playlist"; // "stop"
  nextPlaylistName?: string;
}

interface AudioBackgroundTrack {
  name: string;
  sound: Sound | AssetReference<Sound>;
  volume?: number; // the sound's volume
}
```

## Properties

```ts
interface AudioBackground {
  readonly isPlaying: boolean;
  readonly isPaused: boolean;
  readonly track: AudioBackgroundTrack | null;
}
```

## Methods

### play(track?): Promise\<void\>

Plays `"playlist.track"`, or `[playlistIndex, trackIndex]`. Without a track,
resumes the paused one. Rejects for an unknown track.

### playNext(): Promise\<void\>

Moves to the next track, following `onEnd` after the last one.

### pause(): void

### resume(): void

### stop(): void
